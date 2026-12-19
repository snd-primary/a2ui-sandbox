// 「空き家相談」専用カタログ。
// 段階2のカタログは「同じ部品の見た目違い」だったが、こちらは「情報の種類に合った専用部品」を足したもの。
// AI はカタログの説明（catalog/akiya/catalog.json）を読んで、「所在地なら AddressInput」のように部品を選ぶ。
//
// 部品の仕様は2か所にある:
//   - catalog/akiya/catalog.json … AI に渡す仕様（JSON Schema）。サーバーが読む
//   - このファイルの XxxApi       … 描画側の仕様（Zod）。中身は同じものを書いている
import {z} from 'zod';
import {Catalog} from '@a2ui/web_core';
import {CommonSchemas} from '@a2ui/web_core/v1_0';
import {createComponentImplementation, type ReactCatalogComponent} from '@a2ui/react';
import {basicFunctions, withBasicFallback} from '../shared';
import './akiya.css';

export const AKIYA_CATALOG_ID = 'https://a2ui-sandbox.local/catalogs/akiya/v1/catalog.json';

const checkable = CommonSchemas.Checkable.shape;

// --- 所在地 -----------------------------------------------------------------
const AddressInputApi = {
  name: 'AddressInput',
  schema: z.object({
    label: CommonSchemas.DynamicString,
    prefecture: CommonSchemas.DynamicString,
    city: CommonSchemas.DynamicString,
    detail: CommonSchemas.DynamicString.optional(),
    ...checkable,
  }),
};

const AddressInput = createComponentImplementation(AddressInputApi, ({props}) => {
  const full = [props.prefecture, props.city, props.detail].filter(Boolean).join('');
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(full)}`;
  return (
    <fieldset className="ak-block">
      <legend className="ak-label">
        <span className="ak-emoji">📍</span>
        {props.label}
      </legend>
      <div className="ak-address">
        <input
          className="ak-input ak-pref"
          placeholder="都道府県"
          value={props.prefecture ?? ''}
          onChange={e => props.setPrefecture(e.target.value)}
        />
        <input
          className="ak-input ak-city"
          placeholder="市区町村"
          value={props.city ?? ''}
          onChange={e => props.setCity(e.target.value)}
        />
        <input
          className="ak-input ak-detail"
          placeholder="町名・番地（わかる範囲で）"
          value={props.detail ?? ''}
          onChange={e => props.setDetail?.(e.target.value)}
        />
      </div>
      {props.city && (
        <a className="ak-maplink" href={mapUrl} target="_blank" rel="noreferrer">
          🗺️ 「{full}」を地図で確認する
        </a>
      )}
    </fieldset>
  );
});

// --- 相続人・共有者 ----------------------------------------------------------
type Person = {relation: string; note: string};

const HeirsInputApi = {
  name: 'HeirsInput',
  schema: z.object({
    label: CommonSchemas.DynamicString,
    description: CommonSchemas.DynamicString.optional(),
    // 配列（[{relation, note}, ...]）をそのままデータモデルにひも付ける
    value: CommonSchemas.DynamicValue,
    relationOptions: z.array(z.string()).optional(),
    ...checkable,
  }),
};

const HeirsInput = createComponentImplementation(HeirsInputApi, ({props}) => {
  const people: Person[] = Array.isArray(props.value) ? (props.value as Person[]) : [];
  const relations = props.relationOptions?.length
    ? props.relationOptions
    : ['ご本人', '配偶者', '兄弟姉妹', '子', '親', 'その他'];
  const update = (next: Person[]) => props.setValue(next);
  return (
    <fieldset className="ak-block">
      <legend className="ak-label">
        <span className="ak-emoji">👪</span>
        {props.label}
      </legend>
      {props.description && <p className="ak-help">{props.description}</p>}
      <ul className="ak-people">
        {people.map((p, i) => (
          <li key={i} className="ak-person">
            <select
              className="ak-input"
              value={p.relation}
              onChange={e => update(people.map((q, j) => (j === i ? {...q, relation: e.target.value} : q)))}
            >
              {[...new Set([p.relation, ...relations])].filter(Boolean).map(r => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <input
              className="ak-input"
              placeholder="メモ（例: 大阪在住、売却に賛成）"
              value={p.note}
              onChange={e => update(people.map((q, j) => (j === i ? {...q, note: e.target.value} : q)))}
            />
            <button type="button" className="ak-icon-btn" onClick={() => update(people.filter((_, j) => j !== i))}>
              ✕
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="ak-add"
        onClick={() => update([...people, {relation: relations[0], note: ''}])}
      >
        ＋ 人を追加
      </button>
    </fieldset>
  );
});

// --- 状態カード ---------------------------------------------------------------
const ConditionCardsApi = {
  name: 'ConditionCards',
  schema: z.object({
    label: CommonSchemas.DynamicString,
    options: z.array(
      z.object({
        value: z.string(),
        label: z.string(),
        icon: z.string().optional(),
        description: z.string().optional(),
      }),
    ),
    value: CommonSchemas.DynamicStringList,
    ...checkable,
  }),
};

const ConditionCards = createComponentImplementation(ConditionCardsApi, ({props}) => {
  const selected: string[] = props.value ?? [];
  const toggle = (v: string) =>
    props.setValue(selected.includes(v) ? selected.filter(s => s !== v) : [...selected, v]);
  return (
    <fieldset className="ak-block">
      <legend className="ak-label">
        <span className="ak-emoji">🏚️</span>
        {props.label}
      </legend>
      <div className="ak-cards">
        {props.options.map(o => {
          const on = selected.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              className={on ? 'ak-card ak-on' : 'ak-card'}
              onClick={() => toggle(o.value)}
            >
              <span className="ak-card-icon">{o.icon ?? '•'}</span>
              <span className="ak-card-title">{o.label}</span>
              {o.description && <span className="ak-card-desc">{o.description}</span>}
              {on && <span className="ak-check">✓</span>}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
});

// --- 方針の比較 ---------------------------------------------------------------
const PlanCompareApi = {
  name: 'PlanCompare',
  schema: z.object({
    label: CommonSchemas.DynamicString,
    options: z.array(
      z.object({
        value: z.string(),
        title: z.string(),
        summary: z.string().optional(),
        pros: z.array(z.string()).optional(),
        cons: z.array(z.string()).optional(),
      }),
    ),
    value: CommonSchemas.DynamicStringList,
    ...checkable,
  }),
};

const PlanCompare = createComponentImplementation(PlanCompareApi, ({props}) => {
  const selected = (props.value ?? [])[0];
  return (
    <fieldset className="ak-block">
      <legend className="ak-label">
        <span className="ak-emoji">⚖️</span>
        {props.label}
      </legend>
      <div className="ak-plans">
        {props.options.map(o => (
          <button
            key={o.value}
            type="button"
            aria-pressed={selected === o.value}
            className={selected === o.value ? 'ak-plan ak-on' : 'ak-plan'}
            onClick={() => props.setValue([o.value])}
          >
            <span className="ak-plan-title">{o.title}</span>
            {o.summary && <span className="ak-plan-summary">{o.summary}</span>}
            {o.pros?.map(p => (
              <span key={p} className="ak-pro">＋ {p}</span>
            ))}
            {o.cons?.map(c => (
              <span key={c} className="ak-con">− {c}</span>
            ))}
          </button>
        ))}
      </div>
    </fieldset>
  );
});

// --- お知らせ -------------------------------------------------------------------
const NoticeApi = {
  name: 'Notice',
  schema: z.object({
    tone: z.enum(['info', 'warning', 'urgent']).optional(),
    title: CommonSchemas.DynamicString,
    text: CommonSchemas.DynamicString,
  }),
};

const NOTICE_ICON = {info: 'ℹ️', warning: '⚠️', urgent: '🚨'} as const;

const Notice = createComponentImplementation(NoticeApi, ({props}) => {
  const tone = props.tone ?? 'info';
  return (
    <div className={`ak-notice ak-${tone}`} role={tone === 'info' ? 'note' : 'alert'}>
      <strong>
        <span className="ak-emoji">{NOTICE_ICON[tone]}</span> {props.title}
      </strong>
      <p>{props.text}</p>
    </div>
  );
});

// 専用部品 ＋ 標準カタログの部品（TextField や Button など）を1つのカタログにまとめる
export const akiyaCatalog = new Catalog<ReactCatalogComponent>(
  AKIYA_CATALOG_ID,
  '1.0',
  withBasicFallback<ReactCatalogComponent>([AddressInput, HeirsInput, ConditionCards, PlanCompare, Notice]),
  basicFunctions,
);
