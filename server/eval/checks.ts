// 生成された A2UI メッセージから「フォームの項目」を取り出し、ケースの期待と突き合わせる。
import type {EvalCase, Topic} from './cases.ts';

type Json = Record<string, unknown>;

/** フォームの入力項目1つ分 */
export type Field = {
  id: string;
  component: string;
  /** ラベル・placeholder・選択肢をつなげた文字列（キーワード判定に使う） */
  text: string;
  /** データモデル上の初期値（空かどうかで「聞き直し」か「確認」かを見分ける） */
  initialValue: unknown;
  hasEmailCheck: boolean;
};

export type CheckResult = {name: string; ok: boolean; detail: string};

// 入力項目として数える部品。後ろの4つは空き家カタログ（catalog/akiya）の専用部品
const INPUT_COMPONENTS = new Set([
  'TextField',
  'ChoicePicker',
  'DateTimeInput',
  'CheckBox',
  'Slider',
  'AddressInput',
  'HeirsInput',
  'ConditionCards',
  'PlanCompare',
]);

/** createSurface / updateComponents からコンポーネントとデータモデルを集める */
function collect(messages: unknown[]) {
  const components: Json[] = [];
  let dataModel: Json = {};
  for (const m of messages as Json[]) {
    const create = m.createSurface as Json | undefined;
    const update = m.updateComponents as Json | undefined;
    const data = m.updateDataModel as Json | undefined;
    if (create?.components) components.push(...(create.components as Json[]));
    if (create?.dataModel) dataModel = create.dataModel as Json;
    if (update?.components) components.push(...(update.components as Json[]));
    if (data && (data.path ?? '/') === '/') dataModel = data.value as Json;
  }
  return {components, dataModel};
}

/** "/form/address" のようなパスでデータモデルの値を引く */
function getPath(model: Json, path: string): unknown {
  return path
    .split('/')
    .filter(Boolean)
    .reduce<unknown>((v, key) => (v && typeof v === 'object' ? (v as Json)[key] : undefined), model);
}

/** 文字列か、{'@path': ...} などの動的な値から、表示に使われそうな文字列を取り出す */
function str(v: unknown): string {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object' && 'value' in (v as Json)) return str((v as Json).value);
  return '';
}

export function extractFields(messages: unknown[]): {fields: Field[]; components: Json[]} {
  const {components, dataModel} = collect(messages);
  const fields = components
    .filter(c => INPUT_COMPONENTS.has(String(c.component)))
    .map(c => {
      // 選択肢の文言（標準の label に加えて、専用部品の title / summary / description も拾う）
      const options = Array.isArray(c.options)
        ? (c.options as Json[]).flatMap(o => [str(o.label), str(o.title), str(o.summary), str(o.description)])
        : [];
      // AddressInput は value を持たないので、市区町村の欄を初期値の判定に使う
      const valueRef = (c.component === 'AddressInput' ? c.city : c.value) as Json | undefined;
      const path = valueRef && typeof valueRef === 'object' ? (valueRef['@path'] as string | undefined) : undefined;
      const checks = JSON.stringify(c['@checks'] ?? []);
      return {
        id: String(c.id),
        component: String(c.component),
        text: [c.component === 'AddressInput' ? '所在地' : '', str(c.label), str(c.description), str(c.placeholder), ...options]
          .filter(Boolean)
          .join(' / '),
        initialValue: path ? getPath(dataModel, path) : c.value,
        hasEmailCheck: /"@call":"email"/.test(checks),
      };
    });
  return {fields, components};
}

const isEmpty = (v: unknown) =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

const hits = (fields: Field[], t: Topic) => fields.filter(f => t.pattern.test(f.text));

export function runChecks(c: EvalCase, messages: unknown[]): {fields: Field[]; results: CheckResult[]} {
  const {fields, components} = extractFields(messages);
  const results: CheckResult[] = [];
  const max = c.expect.maxFields ?? 10;

  // 観点7: 連絡手段が確実（メール欄＋形式チェック）
  // 形式チェック付きの欄を優先して探す。なければ「メール」を含む TextField
  // （「メールでのやり取りを希望」のような選択肢を誤ってメール欄と見なさないため）
  const email =
    fields.find(f => f.hasEmailCheck) ?? fields.find(f => f.component === 'TextField' && /メール/.test(f.text));
  results.push({
    name: 'メール欄（形式チェック付き）',
    ok: !!email?.hasEmailCheck,
    detail: email ? (email.hasEmailCheck ? email.text : `${email.text}（形式チェックなし）`) : 'メール欄なし',
  });

  // 送信できること
  const submit = components.find(x => x.component === 'Button' && x.action);
  results.push({name: '送信ボタン', ok: !!submit, detail: submit ? String(submit.id) : 'アクション付きのボタンなし'});

  // 観点6: 量が適切
  results.push({name: `項目数 ≤ ${max}`, ok: fields.length <= max, detail: `${fields.length} 項目`});

  // 観点1・2: 聞くべき話題
  for (const t of c.expect.mustAsk) {
    const h = hits(fields, t);
    results.push({name: `聞く: ${t.name}`, ok: h.length > 0, detail: h.map(f => f.text).join(' | ') || '該当なし'});
  }
  // 観点4: 聞かない話題
  for (const t of c.expect.mustNotAsk) {
    const h = hits(fields, t);
    results.push({name: `聞かない: ${t.name}`, ok: h.length === 0, detail: h.map(f => f.text).join(' | ') || '—'});
  }
  // 観点3: 書いてあることを空欄で聞き直さない
  for (const t of c.expect.alreadyKnown) {
    const reask = hits(fields, t).filter(f => isEmpty(f.initialValue));
    results.push({
      name: `聞き直さない: ${t.name}`,
      ok: reask.length === 0,
      detail: reask.map(f => f.text).join(' | ') || '—',
    });
  }
  return {fields, results};
}
