// 送信された相談を、担当者の画面（#staff）に渡すための置き場所。
//
// フォームの項目は相談ごとに違うので、送信された値（例: registry: ["deceased"]）だけでは何の答えか分からない。
// そこで、そのとき画面に出していたフォームの A2UI メッセージと突き合わせて「質問のラベル」と「答えの表示名」に直す。
// Gemini 版でも Jev 版でも、フォームは同じ A2UI の形なので、読み方は1つで済む。
//
// 検証用なのでメモリに持つだけ。サーバーを再起動すると消える。

type Json = Record<string, unknown>;

/** 質問1つと、その答え */
export type Answer = {
  /** データモデル上の置き場所（例: /form/email）。聞き直しの回答を同じ質問としてまとめるのに使う */
  path: string;
  label: string;
  /** 表示用の答え。未回答なら空 */
  values: string[];
  /** フォームを出した時点で入っていた値から変わっていない（相談者が自分で入れたとは限らない） */
  unchanged: boolean;
};

export type Submission = {
  id: string;
  engine: string;
  receivedAt: string;
  consultation: string;
  answers: Answer[];
};

/** ブラウザがアクションと一緒に送ってくるもの */
export type SubmissionInput = {id: string; consultation: string; formMessages: unknown[]};

const MAX = 50;
// rounds: 送信1回分ずつの回答。Gemini 版は追加の質問を返すことがあり、そのときは2回目以降が増える
type Stored = Omit<Submission, 'answers'> & {forms: string[]; rounds: Answer[][]};
const submissions = new Map<string, Stored>();

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const isEmpty = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0);
const pathOf = (v: unknown) => (isObject(v) && typeof v['@path'] === 'string' ? v['@path'] : undefined);

/** "/form/address" のようなパスで値を引く */
function getPath(model: unknown, path: string): unknown {
  return path
    .split('/')
    .filter(Boolean)
    .reduce<unknown>((v, key) => (isObject(v) ? v[key] : undefined), model);
}

/** 値を、担当者が読む文字列に直す */
function display(value: unknown, options: Json[]): string[] {
  if (isEmpty(value)) return [];
  if (Array.isArray(value)) return value.flatMap(v => display(v, options));
  // 相続人・共有者の1人分（{relation, note}）
  if (isObject(value)) {
    const [head, ...rest] = Object.values(value).filter(v => !isEmpty(v)).map(String);
    return head ? [rest.length ? `${head}（${rest.join('、')}）` : head] : [];
  }
  if (typeof value === 'boolean') return [value ? 'はい' : 'いいえ'];
  const option = options.find(o => o.value === value);
  return [String(option?.label ?? option?.title ?? value)];
}

/** フォームの A2UI メッセージと送信された値から、質問と答えの一覧を作る */
export function readAnswers(formMessages: unknown[], action: unknown): Answer[] {
  const submitted = isObject(action) ? action.context : undefined; // {form: {...}}
  const answers: Answer[] = [];
  for (const message of formMessages) {
    const surface = isObject(message) ? message.createSurface : undefined;
    if (!isObject(surface) || !Array.isArray(surface.components)) continue;
    for (const c of surface.components as Json[]) {
      // データモデルにひも付いた入力欄だけを見る。所在地は3つの欄で1つの質問
      const paths = (c.component === 'AddressInput' ? [c.prefecture, c.city, c.detail] : [c.value])
        .map(pathOf)
        .filter(p => p !== undefined);
      if (paths.length === 0) continue;
      const options = Array.isArray(c.options) ? (c.options as Json[]) : [];
      const values = paths.map(p => getPath(submitted, p));
      const initial = paths.map(p => getPath(surface.dataModel, p));
      const shown = values.flatMap(v => display(v, options));
      answers.push({
        path: paths[0]!,
        label: typeof c.label === 'string' ? c.label : String(c.id),
        values: c.component === 'AddressInput' && shown.length ? [shown.join(' ')] : shown,
        unchanged: shown.length > 0 && JSON.stringify(values) === JSON.stringify(initial),
      });
    }
  }
  return answers;
}

export function recordSubmission(input: SubmissionInput, action: unknown, engine: string) {
  const answers = readAnswers(input.formMessages, action);
  if (answers.length === 0) return; // 入力欄のない画面のボタンは相談の送信ではない
  const form = JSON.stringify(input.formMessages);
  const s: Stored = submissions.get(input.id) ?? {
    id: input.id,
    engine,
    receivedAt: new Date().toISOString(),
    consultation: input.consultation,
    rounds: [],
    forms: [],
  };
  // 同じフォームの送り直し（エラー後の再送など）は、増やさずに置き換える
  const at = s.forms.indexOf(form);
  const i = at >= 0 ? at : s.forms.length;
  s.forms[i] = form;
  s.rounds[i] = answers;
  submissions.set(s.id, s);
  if (submissions.size > MAX) submissions.delete(submissions.keys().next().value!);
}

/** 何回かに分かれた回答を1つにまとめる。同じ項目を聞き直していたら新しい回答にする（空なら前の回答を残す） */
function mergeRounds(rounds: Answer[][]): Answer[] {
  const merged = new Map<string, Answer>();
  for (const a of rounds.flat()) if (a.values.length > 0 || !merged.has(a.path)) merged.set(a.path, a);
  return [...merged.values()];
}

/** 新しい順 */
export function listSubmissions(): Submission[] {
  return [...submissions.values()].reverse().map(({forms: _forms, rounds, ...s}) => ({...s, answers: mergeRounds(rounds)}));
}
