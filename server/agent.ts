// AI 呼び出しの本体。HTTP サーバー（index.ts）と評価スクリプト（eval/run.ts）の両方から使う。
//
// 流れ:
//   相談文 or ボタンのアクション
//   ── システムプロンプト（カタログの仕様つき）＋入力 ──▶ Gemini
//   Gemini ── 文章 ＋ <a2ui>…</a2ui>（A2UI Express という短い書式）──▶ ここ
//   ここ ── @a2ui/agent で検証して A2UI 1.0 の JSON に変換 ──▶ 呼び出し元
import {GoogleGenAI, type Interactions} from '@google/genai';
import {A2uiError, A2uiGenerator, CatalogConfig, InMemoryCatalogProvider} from '@a2ui/agent';
// Workers にはファイルがないので、カタログはパスから読まず import でコードに含める
import basicCatalog from './node_modules/@a2ui/web_core/src/v1_0/schemas/catalogs/basic/catalog.json' with {type: 'json'};
import akiyaCatalog from '../catalog/akiya/catalog.json' with {type: 'json'};

export const MODEL = process.env.GEMINI_MODEL ?? 'gemini-3.8-flash';
// 思考の深さ。モデル既定の medium だとフォーム本体の約3倍のトークンを思考に使って遅いので、low を既定にしている
const THINKING_LEVEL = (process.env.GEMINI_THINKING_LEVEL || 'low') as Interactions.ThinkingLevel;

// --- 1. カタログを読み込み、プロンプト用の説明を作る -------------------------------
// 2種類のカタログを用意して、リクエストごとにどちらを使うか選べるようにしている。
//   basic … 標準カタログ（汎用部品だけ）。ブラウザ側の標準／きっちり／やわらかはこれと同じ ID・同じ仕様
//   akiya … 空き家相談の専用部品（所在地・相続人・状態カード・方針比較・お知らせ）を足したカタログ
// AI に渡す「使える部品の一覧と書き方」は、カタログの JSON から自動生成される。
export type CatalogKind = 'basic' | 'akiya';

const CATALOGS: Record<CatalogKind, {id: string; document: Record<string, unknown>}> = {
  basic: {
    id: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json',
    document: basicCatalog,
  },
  akiya: {
    id: 'https://a2ui-sandbox.local/catalogs/akiya/v1/catalog.json',
    document: akiyaCatalog,
  },
};

// --- 2. システムプロンプト -----------------------------------------------------------
// 前半: このアシスタントの役割（ここを書き換えると出てくるフォームが変わる）
// 後半: promptSnippet（カタログから自動生成される「部品の一覧と書き方」）
const ROLE_PROMPT = `あなたは「空き家の相談窓口」の受付アシスタントです。
相談者が自由に書いた相談文を読み、担当者が次の連絡で困らないように「次に聞くべきこと」をフォームにして返します。

## 方針
- 相談の種類（売りたい／貸したい／管理を頼みたい／迷っている など）を読み取り、それに合った項目だけを聞く。
- 相談文にすでに書かれていることは聞き直さない。逆に、相談文から読み取れる事情（相続、雨漏り、遠方在住 など）があれば、それに関する項目を足す。
- 項目は多くても8つ程度。部品はカタログの説明に従い、情報の種類にいちばん合ったものを選ぶ。
- 連絡先のメールアドレスは必ず聞き、メール形式のチェックを付ける。送信ボタンは必須項目がそろうまで押せないようにする。
- 送信ボタンのアクションは Event("submit", {form: $/form}) のように、入力値をまとめて送る。入力値は $/form/... に置く。
- フォームの先頭に、相談内容を一言で受け止める見出し（Text の "## ..."）と短い説明を置く。
- 文章はすべて日本語。
- 1回の返答で作る surface は1つ。surface 名は "main" にする。

## 送信を受け取ったとき
入力 "【送信】" に続けてフォームの入力値が届きます。その内容を読んで、
- 足りない情報があれば、それを聞く短いフォームを返す
- 十分なら、受付内容の確認（Card の中に要点を Text で並べる）と、今後の流れを短く返す
`;

function setup(kind: CatalogKind) {
  const {id, document} = CATALOGS[kind];
  const generator = new A2uiGenerator([new CatalogConfig(new InMemoryCatalogProvider(document).load())]);
  // ブラウザ（レンダラー）が「このカタログなら描けます」と申告する内容。
  // 本来はリクエストに載せて送ってもらうが、素振りなので固定にしている。
  const processor = generator.createProcessor({supportedCatalogIds: [id]});
  return {processor, systemPrompt: `${ROLE_PROMPT}\n${processor.promptSnippet}`};
}
const AGENTS: Record<CatalogKind, ReturnType<typeof setup>> = {basic: setup('basic'), akiya: setup('akiya')};

// 認証は環境変数（.env）で切り替わる:
//   - APIキー:            GEMINI_API_KEY
//   - デフォルト認証(ADC): GOOGLE_GENAI_USE_ENTERPRISE=true ＋ GOOGLE_CLOUD_PROJECT ＋ GOOGLE_CLOUD_LOCATION
//     （gcloud auth application-default login 済みの認証情報で Gemini platform（旧 Vertex AI）を呼ぶ）
// Workers では環境変数が自動で読まれないので、APIキーは明示して渡す。
// キーがないと作る時点でエラーになるので、最初に呼ぶときに作る（デプロイ直後の、キー登録前でも起動できるように）
let client: GoogleGenAI | undefined;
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
const MOCK_REPLY_AKIYA = `ご相談ありがとうございます。売却に向けて、いくつか教えてください。
<a2ui>
surface("main")
$/form = {pref: "長野県", city: "上田市", detail: "", heirs: [{relation: "ご本人", note: ""}], cond: [], plan: [], email: ""}
root = Card(col)
col = Column([title, notice, addr, heirs, cond, plan, email, submit])
title = Text("## （モック）ご実家の売却のご相談")
notice = Notice("warning", "相続登記は義務になっています", "相続を知ってから3年以内に登記の申請が必要です。まだの場合はご相談ください。")
addr = AddressInput("物件の所在地", $/form/pref, $/form/city, $/form/detail)
heirs = HeirsInput("相続人・共有者", "ほかに相続した方がいれば追加してください", $/form/heirs, ["ご本人", "兄弟姉妹", "配偶者", "その他"])
cond = ConditionCards("建物とまわりの状態", [{value: "leak", label: "雨漏り", icon: "🌧️", description: "天井のしみ・カビ"}, {value: "stuff", label: "家財が残っている", icon: "📦"}, {value: "garden", label: "庭木・雑草", icon: "🌳", description: "道や隣家にはみ出している"}, {value: "complaint", label: "近所からの苦情", icon: "🗣️"}], $/form/cond)
plan = PlanCompare("進め方の希望", [{value: "agent", title: "仲介で売る", summary: "買い手を探す", pros: ["高く売れる可能性"], cons: ["時間がかかる"]}, {value: "buyout", title: "買取", summary: "業者がそのまま買う", pros: ["早い", "家財ごと可"], cons: ["価格は低め"]}, {value: "undecided", title: "まだ決めていない", summary: "まず査定してから"}], $/form/plan)
email = TextField("メールアドレス", $/form/email, ?email("メールアドレスの形式で入力してください"))
submit = Button(Text("この内容で相談する"), "primary", action=Event("submit", {form: $/form}))
</a2ui>`;
async function callModel(systemPrompt: string, input: string, previousId?: string, kind: CatalogKind = 'akiya') {
  if (MOCK) return {id: 'mock', output_text: kind === 'akiya' ? MOCK_REPLY_AKIYA : MOCK_REPLY};
  client ??= new GoogleGenAI({apiKey: process.env.GEMINI_API_KEY});
  return client.interactions.create({
    model: MODEL,
    system_instruction: systemPrompt,
    input,
    previous_interaction_id: previousId,
    generation_config: {thinking_level: THINKING_LEVEL},
  });
}

export type TurnRequest = {
  // 最初の相談文（1ターン目）
  consultation?: string;
  // ボタンが押されたときのアクション（2ターン目以降）
  action?: unknown;
  // 前のターンの Gemini の会話 ID。これを渡すと会話の続きになる
  interactionId?: string;
  // どのカタログで組み立てさせるか（省略時 akiya）
  catalog?: CatalogKind;
};

export async function runTurn(req: TurnRequest) {
  const input = req.action
    ? `【送信】\n${JSON.stringify(req.action, null, 2)}`
    : `【相談文】\n${req.consultation ?? ''}`;

  const kind = req.catalog ?? 'akiya';
  const {processor: a2ui, systemPrompt} = AGENTS[kind];
  let interaction = await callModel(systemPrompt, input, req.interactionId, kind);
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
        systemPrompt,
        `直前の出力は A2UI として不正でした。エラー: ${e.message}\n修正した完全な出力をもう一度返してください。`,
        interaction.id,
        kind,
      );
      raw = interaction.output_text ?? '';
    }
  }
}

