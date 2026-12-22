// Jev 版の AI 呼び出し。Gemini 版（agent.ts）とは別の道として並べてある。
//
// Gemini 版との違い:
//   Gemini … 相談文を読んで、フォーム（A2UI）そのものを文章として書く
//   Jev    … 相談文について「はい/いいえ」「どれか1つ」「何段階か」の型つきの質問にだけ答える。
//            フォームは、その答えをもとにこのファイルのテンプレートが組み立てる。
//
// 流れ:
//   相談文 ── 決まった質問のセット ──▶ Jev（TypeSafe AI）
//   Jev ── 型つきの答え（例: inherited: 0.93, intent: "sell"）──▶ ここ
//   ここ ── テンプレートで A2UI Express を組み立て、@a2ui/agent で検証して JSON に ──▶ 呼び出し元
//
// Jev は自由な文章を返さないので、「上田市」のような地名の抜き出しや、相談ごとの言い回しはできない。
// そのかわり、聞く項目の選び方（どの部品を出すか）は毎回同じ型で返ってくる。
// 市区町村だけは、Jev が答えた都道府県と全国の一覧を使って、コードの側で相談文から拾う（findCity.ts）。
import {TypeSafeClient, choice, noul, score} from '@typesafe-ai/sdk';
import {A2uiGenerator, CatalogConfig, InMemoryCatalogProvider} from '@a2ui/agent';
import akiyaCatalog from '../catalog/akiya/catalog.json' with {type: 'json'};
import type {TurnRequest} from './agent.ts';
import {findCity} from './findCity.ts';

export const JEV_MODEL = process.env.TYPESAFE_DEFAULT_MODEL ?? 'jev-latest';
export const JEV_MOCK = process.env.MOCK_LLM === '1';

// Jev 版は専用部品のある akiya カタログだけで組み立てる
const AKIYA_ID = 'https://a2ui-sandbox.local/catalogs/akiya/v1/catalog.json';
const a2ui = new A2uiGenerator([
  new CatalogConfig(new InMemoryCatalogProvider(akiyaCatalog).load()),
]).createProcessor({supportedCatalogIds: [AKIYA_ID]});

// --- 1. Jev に聞く質問 -----------------------------------------------------------------
// 都道府県の選択肢（相談文に出てこなければ unknown）
const PREFS = [
  '北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県', '茨城県', '栃木県', '群馬県',
  '埼玉県', '千葉県', '東京都', '神奈川県', '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県',
  '岐阜県', '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県',
  '鳥取県', '島根県', '岡山県', '広島県', '山口県', '徳島県', '香川県', '愛媛県', '高知県', '福岡県',
  '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県',
] as const;
const prefCriteria = Object.fromEntries([...PREFS.map(p => [p, null]), ['unknown', 'The text does not tell where the property is']]) as Record<
  (typeof PREFS)[number] | 'unknown',
  string | null
>;

const QUESTIONS = {
  intent: choice('What does the person want to do with the vacant house?', {
    sell: 'Sell it',
    rent: 'Rent it out',
    manage: 'Have someone maintain or manage it',
    undecided: 'Has not decided / wants advice on what to do',
  }),
  prefecture: choice('Which Japanese prefecture is the property in? A city name implies its prefecture (e.g. 上田市 → 長野県).', prefCriteria),
  inherited: noul('Was the property inherited, or is the owner deceased?'),
  ownershipSettled: noul(
    'Does the text say the inheritance registration (相続登記) is already done and the person is the sole registered owner?',
  ),
  damage: noul('Does the text mention damage to the building, such as a roof leak (雨漏り) or deterioration?'),
  noDamage: noul('Does the text explicitly say the building has no particular damage?'),
  belongings: choice('What does the text say about furniture and belongings left in the house?', {
    left: 'Belongings are still left in the house',
    cleared: 'Belongings have already been cleared out',
    unknown: 'Not mentioned',
  }),
  neighbors: noul('Does the text mention complaints from neighbours or problems with the garden, trees or weeds?'),
  distance: choice('Where does the person live relative to the property?', {
    far: 'Lives far away (e.g. in another prefecture)',
    near: 'Lives nearby and can visit easily',
    unknown: 'Not mentioned',
  }),
  proxy: noul('Is the person writing on behalf of the owner (e.g. a child consulting for an elderly parent who is still alive)?'),
  timingMentioned: noul('Does the text say by when they want to act?'),
  urgency: score('How urgent does the situation sound?', ['Not urgent', 'Somewhat urgent', 'Urgent, e.g. complaints or ongoing damage']),
};

type Answers = {
  intent: 'sell' | 'rent' | 'manage' | 'undecided';
  prefecture: (typeof PREFS)[number] | 'unknown';
  inherited: number;
  ownershipSettled: number;
  damage: number;
  noDamage: number;
  belongings: 'left' | 'cleared' | 'unknown';
  neighbors: number;
  distance: 'far' | 'near' | 'unknown';
  proxy: number;
  timingMentioned: number;
  urgency: number;
};

// キーなしで配線だけ試すときの固定の答え（メインペルソナの相談文を想定）
const MOCK_ANSWERS: Answers = {
  intent: 'sell', prefecture: '長野県', inherited: 0.95, ownershipSettled: 0.05, damage: 0.9, noDamage: 0.02,
  belongings: 'unknown', neighbors: 0.9, distance: 'far', proxy: 0.05, timingMentioned: 0.1, urgency: 1.6,
};

let client: TypeSafeClient | undefined;
async function askJev(consultation: string): Promise<{answers: Answers; usage: unknown}> {
  if (JEV_MOCK) return {answers: MOCK_ANSWERS, usage: null};
  client ??= new TypeSafeClient(); // TYPESAFE_API_KEY を環境変数から読む
  const res = await client.systemOne({state: consultation, questions: QUESTIONS, model: JEV_MODEL});
  const a = res.answers;
  return {
    answers: {
      intent: a.intent.choice,
      prefecture: a.prefecture.choice,
      inherited: a.inherited.noul,
      ownershipSettled: a.ownershipSettled.noul,
      damage: a.damage.noul,
      noDamage: a.noDamage.noul,
      belongings: a.belongings.choice,
      neighbors: a.neighbors.noul,
      distance: a.distance.choice,
      proxy: a.proxy.noul,
      timingMentioned: a.timingMentioned.noul,
      urgency: a.urgency.score,
    },
    usage: res.usage,
  };
}

// --- 2. 答えからフォームを組み立てる（テンプレート） ---------------------------------------
const yes = (p: number) => p >= 0.5;

const TITLES: Record<Answers['intent'], string> = {
  sell: '## ご実家（空き家）の売却のご相談',
  rent: '## 空き家を貸すご相談',
  manage: '## 空き家の管理のご相談',
  undecided: '## 空き家をどうするかのご相談',
};

function buildExpress(a: Answers, consultation: string): string {
  const lines: string[] = ['surface("main")'];
  const children: string[] = ['title', 'lead'];
  const add = (id: string, expr: string) => {
    children.push(id);
    lines.push(`${id} = ${expr}`);
  };
  const form: Record<string, string> = {
    pref: a.prefecture === 'unknown' ? '""' : `"${a.prefecture}"`,
    city: `"${findCity(consultation, a.prefecture)}"`,
    detail: '""',
    email: '""',
  };

  lines.push(`title = Text("${TITLES[a.intent]}")`);
  lines.push('lead = Text("いただいた内容をもとに、担当者が次のご連絡までに確認したい点をまとめました。分かる範囲で教えてください。")');

  const inherited = yes(a.inherited);
  const settled = yes(a.ownershipSettled);
  if (inherited && !settled)
    add('noticeReg', 'Notice("warning", "相続登記は義務になっています", "相続を知ってから3年以内に登記の申請が必要です。まだの場合もこのままご相談ください。")');
  if (yes(a.neighbors) && a.urgency >= 1)
    add('noticeNb', 'Notice("urgent", "近所からの苦情は早めの対応がおすすめです", "庭木の越境や建物の破損は、所有者の責任になることがあります。応急の対応もご相談いただけます。")');

  add('addr', 'AddressInput("物件の所在地", $/form/pref, $/form/city, $/form/detail)');

  if (yes(a.proxy)) {
    form.relation = '[]';
    form.consent = '[]';
    add('relation', 'ChoicePicker("ご相談者と所有者のご関係", "mutuallyExclusive", [{label: "所有者ご本人", value: "self"}, {label: "お子さま（代理でのご相談）", value: "child"}, {label: "配偶者", value: "spouse"}, {label: "その他", value: "other"}], $/form/relation, "chips")');
    add('consent', 'ChoicePicker("所有者ご本人のご意向", "mutuallyExclusive", [{label: "本人も売却に同意している", value: "agreed"}, {label: "本人の判断が難しい（後見の利用を検討）", value: "guardian"}, {label: "まだ話していない", value: "notYet"}], $/form/consent, "chips")');
  }

  if (!settled) {
    form.registry = '[]';
    add('registry', 'ChoicePicker("建物と土地の名義（登記）", "mutuallyExclusive", [{label: "亡くなった方の名義のまま", value: "deceased"}, {label: "相続登記が済んでいる", value: "done"}, {label: "所有者ご本人の名義", value: "owner"}, {label: "わからない", value: "unknown"}], $/form/registry, "chips")');
  }
  if (inherited && !settled) {
    form.heirs = '[{relation: "ご本人", note: ""}]';
    add('heirs', 'HeirsInput("相続人・共有者", "ほかに相続した方がいれば追加してください", $/form/heirs, ["ご本人", "兄弟姉妹", "配偶者", "子", "その他"])');
  }

  // 状態カード: 相談文で分かっているものは最初から選んでおき（確認）、分かっているものは出さない
  const cards: string[] = [];
  const preselected: string[] = [];
  if (!yes(a.noDamage)) {
    cards.push('{value: "leak", label: "雨漏り", icon: "🌧️", description: "天井のしみ・カビ"}');
    cards.push('{value: "worn", label: "傷み・劣化", icon: "🏚️", description: "床や壁、設備の傷み"}');
    if (yes(a.damage)) preselected.push('"leak"');
  }
  if (a.belongings !== 'cleared') {
    cards.push('{value: "stuff", label: "家財が残っている", icon: "📦"}');
    if (a.belongings === 'left') preselected.push('"stuff"');
  }
  cards.push('{value: "garden", label: "庭木・雑草", icon: "🌳", description: "道や隣家にはみ出している"}');
  cards.push('{value: "complaint", label: "近所からの苦情", icon: "🗣️"}');
  if (yes(a.neighbors)) preselected.push('"complaint"');
  form.cond = `[${preselected.join(', ')}]`;
  add('cond', `ConditionCards("建物とまわりの状態（当てはまるものをすべて）", [${cards.join(', ')}], $/form/cond)`);

  if (a.distance === 'far') {
    form.access = '[]';
    add('access', 'ChoicePicker("現地の確認（鍵・立ち会い）", "mutuallyExclusive", [{label: "鍵を郵送できる", value: "mail"}, {label: "日程を合わせて立ち会える", value: "attend"}, {label: "近くの親族・知人に頼める", value: "relative"}, {label: "まだ決めていない", value: "undecided"}], $/form/access, "chips")');
  }

  if (a.intent === 'sell' || a.intent === 'undecided') {
    form.plan = '[]';
    const opts =
      a.intent === 'sell'
        ? '[{value: "agent", title: "仲介で売る", summary: "不動産会社が買い手を探す", pros: ["高く売れる可能性"], cons: ["時間がかかる"]}, {value: "buyout", title: "買取", summary: "業者がそのまま買い取る", pros: ["早い", "家財ごと引き渡せる"], cons: ["価格は低め"]}, {value: "undecided", title: "まだ決めていない", summary: "まず査定してから"}]'
        : '[{value: "sell", title: "売る", summary: "手放して管理の手間をなくす", pros: ["管理費・税金がかからなくなる"], cons: ["思い出の家を手放す"]}, {value: "rent", title: "貸す", summary: "賃貸に出して収入にする", pros: ["家賃収入"], cons: ["修繕が必要なことが多い"]}, {value: "manage", title: "管理して残す", summary: "定期的な見回りを頼む", pros: ["将来の選択肢を残せる"], cons: ["費用がかかり続ける"]}]';
    add('plan', `PlanCompare("進め方の希望", ${opts}, $/form/plan)`);
  } else if (a.intent === 'rent') {
    form.rent = '""';
    add('rent', 'TextField("希望の家賃・入居の条件", $/form/rent, "例: 月5万円くらい、ペット可でもよい")');
  } else {
    form.freq = '[]';
    add('freq', 'ChoicePicker("見回りの頻度の希望", "mutuallyExclusive", [{label: "月1回", value: "monthly"}, {label: "2〜3か月に1回", value: "quarterly"}, {label: "台風・大雪のあとだけ", value: "storm"}], $/form/freq, "chips")');
  }

  if (!yes(a.timingMentioned)) {
    form.timing = '[]';
    add('timing', 'ChoicePicker("ご希望の時期", "mutuallyExclusive", [{label: "できるだけ早く", value: "asap"}, {label: "半年以内", value: "6m"}, {label: "1年以内", value: "1y"}, {label: "時期は決めていない", value: "none"}], $/form/timing, "chips")');
  }

  add('email', 'TextField("連絡先のメールアドレス", $/form/email, ?email("メールアドレスの形式で入力してください"))');
  add('submit', 'Button(Text("この内容で相談する"), "primary", action=Event("submit", {form: $/form}))');

  const formLine = `$/form = {${Object.entries(form).map(([k, v]) => `${k}: ${v}`).join(', ')}}`;
  return [lines[0], formLine, 'root = Card(col)', `col = Column([${children.join(', ')}])`, ...lines.slice(1)].join('\n');
}

// 送信を受け取ったとき: Jev は文章を書けないので、入力値を並べた確認カードをテンプレートで返す
const LABELS: Record<string, string> = {
  relation: 'ご関係', consent: 'ご本人のご意向', registry: '名義（登記）', heirs: '相続人・共有者', cond: '建物とまわりの状態',
  access: '現地の確認', plan: '進め方の希望', rent: '家賃・入居の条件', freq: '見回りの頻度', timing: 'ご希望の時期', email: 'メールアドレス',
};
// 選択肢の value → 表示名（テンプレートで使っているもの）
const VALUE_LABELS: Record<string, string> = {
  self: '所有者ご本人', child: 'お子さま', spouse: '配偶者', other: 'その他', agreed: '本人も同意', guardian: '後見を検討', notYet: 'まだ話していない',
  deceased: '亡くなった方の名義のまま', done: '相続登記済み', owner: '所有者ご本人の名義', unknown: 'わからない',
  leak: '雨漏り', worn: '傷み・劣化', stuff: '家財が残っている', garden: '庭木・雑草', complaint: '近所からの苦情',
  mail: '鍵を郵送', attend: '立ち会い', relative: '親族・知人に依頼', undecided: '未定',
  agent: '仲介で売る', buyout: '買取', sell: '売る', rent: '貸す', manage: '管理して残す',
  monthly: '月1回', quarterly: '2〜3か月に1回', storm: '台風・大雪のあと', asap: 'できるだけ早く', '6m': '半年以内', '1y': '1年以内', none: '決めていない',
};
function show(key: string, v: unknown): string {
  if (key === 'heirs' && Array.isArray(v))
    return v.map(h => [h?.relation, h?.note].filter(Boolean).join('（') + (h?.note ? '）' : '')).filter(Boolean).join('、');
  if (Array.isArray(v)) return v.map(x => VALUE_LABELS[String(x)] ?? String(x)).join('、');
  return String(v);
}
function buildConfirmation(action: unknown): string {
  const form = ((action as {context?: {form?: Record<string, unknown>}})?.context?.form ?? {}) as Record<string, unknown>;
  const address = [form.pref, form.city, form.detail].filter(Boolean).join(' ');
  const rows = [
    ...(address ? [`物件の所在地: ${address}`] : []),
    ...Object.entries(form)
      .filter(([k, v]) => k in LABELS && v !== '' && !(Array.isArray(v) && v.length === 0))
      .map(([k, v]) => `${LABELS[k]}: ${show(k, v)}`),
  ].map(r => r.replace(/["\\]/g, ''));
  const ids = rows.map((_, i) => `r${i}`);
  return [
    'surface("main")',
    'root = Card(col)',
    `col = Column([title, ${ids.join(', ')}${ids.length ? ', ' : ''}next])`,
    'title = Text("## 受付内容の確認")',
    ...rows.map((r, i) => `r${i} = Text("・${r}")`),
    'next = Text("担当者が内容を確認し、2営業日以内にメールでご連絡します。")',
  ].join('\n');
}

// --- 3. 1ターン分の処理（Gemini 版の runTurn と同じ形で返す） ----------------------------
export async function runJevTurn(req: TurnRequest) {
  if (req.action) {
    const express = buildConfirmation(req.action);
    const parts = a2ui.parseResponse(`<a2ui>\n${express}\n</a2ui>`);
    return {
      interactionId: 'jev',
      text: 'ご相談を受け付けました。',
      messages: parts.flatMap(p => (p.type === 'a2ui' ? p.a2ui : [])),
      raw: '（送信ターンは Jev を呼ばず、テンプレートで確認画面を作っています）\n' + express,
    };
  }
  const consultation = req.consultation ?? '';
  const {answers, usage} = await askJev(consultation);
  const express = buildExpress(answers, consultation);
  const parts = a2ui.parseResponse(`<a2ui>\n${express}\n</a2ui>`);
  return {
    interactionId: 'jev',
    text: 'ご相談ありがとうございます。いくつか教えてください。',
    messages: parts.flatMap(p => (p.type === 'a2ui' ? p.a2ui : [])),
    // 学習用: Jev の答え（型つき）と、それをもとに組み立てた Express
    raw: `// Jev の答え${JEV_MOCK ? '（モック）' : ''}\n${JSON.stringify({answers, usage}, null, 2)}\n\n// 組み立てた A2UI Express\n${express}`,
  };
}
