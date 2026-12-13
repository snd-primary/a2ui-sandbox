// AI 呼び出しの本体。HTTP サーバー（index.ts）と評価スクリプト（eval/run.ts）の両方から使う。
//
// 流れ:
//   相談文 or ボタンのアクション
//   ── システムプロンプト（カタログの仕様つき）＋入力 ──▶ Gemini
//   Gemini ── 文章 ＋ <a2ui>…</a2ui>（A2UI Express という短い書式）──▶ ここ
//   ここ ── @a2ui/agent で検証して A2UI 1.0 の JSON に変換 ──▶ 呼び出し元
import {GoogleGenAI} from '@google/genai';
import {A2uiError, A2uiGenerator, CatalogConfig} from '@a2ui/agent';

export const MODEL = process.env.GEMINI_MODEL ?? 'gemini-3.8-flash';

// --- 1. カタログを読み込み、プロンプト用の説明を作る -------------------------------
// ブラウザ側のカタログ（標準／きっちり／やわらか）は、どれもこの標準カタログと同じ ID・同じ仕様。
// なので AI に渡す「使える部品の一覧」はこの1つで足りる。
const BASIC_CATALOG_ID = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json';
const catalogPath = new URL(
  './node_modules/@a2ui/web_core/src/v1_0/schemas/catalogs/basic/catalog.json',
  import.meta.url,
).pathname;
const generator = new A2uiGenerator([CatalogConfig.fromPath(catalogPath)]);
// ブラウザ（レンダラー）が「このカタログなら描けます」と申告する内容。
// 本来はリクエストに載せて送ってもらうが、素振りなので固定にしている。
const a2ui = generator.createProcessor({supportedCatalogIds: [BASIC_CATALOG_ID]});

// --- 2. システムプロンプト -----------------------------------------------------------
// 前半: このアシスタントの役割（ここを書き換えると出てくるフォームが変わる）
// 後半: a2ui.promptSnippet（カタログから自動生成される「部品の一覧と書き方」）
const SYSTEM_PROMPT = `あなたは「空き家の相談窓口」の受付アシスタントです。
相談者が自由に書いた相談文を読み、担当者が次の連絡で困らないように「次に聞くべきこと」をフォームにして返します。

## 方針
- 相談の種類（売りたい／貸したい／管理を頼みたい／迷っている など）を読み取り、それに合った項目だけを聞く。
- 相談文にすでに書かれていることは聞き直さない。逆に、相談文から読み取れる事情（相続、雨漏り、遠方在住 など）があれば、それに関する項目を足す。
- 項目は多くても8つ程度。選べるものは ChoicePicker、自由記述は TextField、日付は DateTimeInput を使う。
- 連絡先のメールアドレスは必ず聞き、メール形式のチェックを付ける。送信ボタンは必須項目がそろうまで押せないようにする。
- 送信ボタンのアクションは Event("submit", {form: $/form}) のように、入力値をまとめて送る。入力値は $/form/... に置く。
- フォームの先頭に、相談内容を一言で受け止める見出し（Text の "## ..."）と短い説明を置く。
- 文章はすべて日本語。
- 1回の返答で作る surface は1つ。surface 名は "main" にする。

## 送信を受け取ったとき
入力 "【送信】" に続けてフォームの入力値が届きます。その内容を読んで、
- 足りない情報があれば、それを聞く短いフォームを返す
- 十分なら、受付内容の確認（Card の中に要点を Text で並べる）と、今後の流れを短く返す

${a2ui.promptSnippet}`;

// 認証は環境変数（.env）で切り替わる:
//   - APIキー:            GEMINI_API_KEY
//   - デフォルト認証(ADC): GOOGLE_GENAI_USE_ENTERPRISE=true ＋ GOOGLE_CLOUD_PROJECT ＋ GOOGLE_CLOUD_LOCATION
//     （gcloud auth application-default login 済みの認証情報で Gemini platform（旧 Vertex AI）を呼ぶ）
const ai = new GoogleGenAI({});
export const USE_ADC = process.env.GOOGLE_GENAI_USE_ENTERPRISE === 'true' || process.env.GOOGLE_GENAI_USE_VERTEXAI === 'true';

// MOCK_LLM=1 のときは Gemini を呼ばず、決まった返答を返す（キーなしで配線だけ試す用）
export const MOCK = process.env.MOCK_LLM === '1';
const MOCK_REPLY = `ご相談ありがとうございます。いくつか教えてください。
<a2ui>
surface("main")
$/form = {address: "", email: ""}
root = Card(col)
col = Column([title, address, email, submit])
title = Text("## （モック）空き家のご相談")
address = TextField("物件の所在地", $/form/address)
email = TextField("メールアドレス", $/form/email)
submit = Button(Text("送信"), "primary", action=Event("submit", {form: $/form}))
</a2ui>`;
async function callModel(input: string, previousId?: string) {
  if (MOCK) return {id: 'mock', output_text: MOCK_REPLY};
  return ai.interactions.create({
    model: MODEL,
    system_instruction: SYSTEM_PROMPT,
    input,
    previous_interaction_id: previousId,
  });
}

export type TurnRequest = {
  // 最初の相談文（1ターン目）
  consultation?: string;
  // ボタンが押されたときのアクション（2ターン目以降）
  action?: unknown;
  // 前のターンの Gemini の会話 ID。これを渡すと会話の続きになる
  interactionId?: string;
};

export async function runTurn(req: TurnRequest) {
  const input = req.action
    ? `【送信】\n${JSON.stringify(req.action, null, 2)}`
    : `【相談文】\n${req.consultation ?? ''}`;

  let interaction = await callModel(input, req.interactionId);
  let raw = interaction.output_text ?? '';

  // AI の出力を検証して A2UI 1.0 の JSON に変換する。
  // カタログにない部品や壊れた参照があると A2uiError になるので、エラー内容を伝えて1回だけ直させる。
  for (let attempt = 0; ; attempt++) {
    try {
      const parts = a2ui.parseResponse(raw);
      return {
        interactionId: interaction.id,
        text: parts.flatMap(p => (p.type === 'text' ? [p.text] : [])).join('\n').trim(),
        messages: parts.flatMap(p => (p.type === 'a2ui' ? p.a2ui : [])),
        raw, // 学習用: AI が実際に書いたもの
      };
    } catch (e) {
      if (!(e instanceof A2uiError) || attempt >= 1) throw e;
      console.warn('[a2ui] 検証エラーのため再生成:', e.message);
      interaction = await callModel(
        `直前の出力は A2UI として不正でした。エラー: ${e.message}\n修正した完全な出力をもう一度返してください。`,
        interaction.id,
      );
      raw = interaction.output_text ?? '';
    }
  }
}

