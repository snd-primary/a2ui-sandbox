// カタログA「きっちり」: 役所の申請書のような、罫線と四角いボタンの見た目。
// 部品の仕様（どんなプロパティを持つか）は標準カタログの XxxApi を借り、見た目の実装だけを書く。
import {Catalog} from '@a2ui/web_core';
import {
  ButtonApi,
  CardApi,
  ChoicePickerApi,
  ColumnApi,
  DateTimeInputApi,
  TextApi,
  TextFieldApi,
} from '@a2ui/web_core/catalogs/basic/v1';
import {createComponentImplementation, type ReactCatalogComponent} from '@a2ui/react';
import {CATALOG_ID, basicFunctions, parseHeading, renderChildren, withBasicFallback} from '../shared';
import './kicchiri.css';

const Card = createComponentImplementation(CardApi, ({props, buildChild}) => (
  <section className="kc-card">{props.child ? buildChild(props.child) : null}</section>
));

const Column = createComponentImplementation(ColumnApi, ({props, buildChild}) => (
  <div className="kc-column">{renderChildren(props.children, buildChild)}</div>
));

const Text = createComponentImplementation(TextApi, ({props}) => {
  const text = props.text ?? '';
  const heading = parseHeading(text);
  if (heading) return <h2 className="kc-title">{heading.body}</h2>;
  return <p className={props.variant === 'caption' ? 'kc-caption' : 'kc-body'}>{text}</p>;
});

// props.value は解決済みの値、props.setValue はデータモデルへの書き戻し（自動で生える）
const TextField = createComponentImplementation(TextFieldApi, ({props, accessibilityRef}) => (
  <div className="kc-row">
    <label className="kc-label">{props.label}</label>
    <div className="kc-field">
      <input
        ref={accessibilityRef}
        className="kc-input"
        type={props.variant === 'number' ? 'number' : props.variant === 'obscured' ? 'password' : 'text'}
        placeholder={props.placeholder ?? ''}
        value={props.value ?? ''}
        onChange={e => props.setValue(e.target.value)}
      />
      {props.validationErrors?.map(err => (
        <div key={err} className="kc-error">※ {err}</div>
      ))}
    </div>
  </div>
));

// value は選ばれた値の配列。単一選択なら [選んだ値] に置き換え、複数選択なら足し引きする
const ChoicePicker = createComponentImplementation(ChoicePickerApi, ({props}) => {
  const selected: string[] = props.value ?? [];
  const multiple = props.variant === 'multipleSelection';
  const toggle = (v: string) => {
    if (!multiple) return props.setValue([v]);
    props.setValue(selected.includes(v) ? selected.filter(s => s !== v) : [...selected, v]);
  };
  return (
    <div className="kc-row">
      <span className="kc-label">{props.label}</span>
      <div className="kc-field kc-options">
        {props.options.map(opt => (
          <label key={opt.value} className="kc-option">
            <input
              type={multiple ? 'checkbox' : 'radio'}
              checked={selected.includes(opt.value)}
              onChange={() => toggle(opt.value)}
            />
            {opt.label}
          </label>
        ))}
      </div>
    </div>
  );
});

const DateTimeInput = createComponentImplementation(DateTimeInputApi, ({props}) => (
  <div className="kc-row">
    <label className="kc-label">{props.label}</label>
    <div className="kc-field">
      <input
        className="kc-input"
        type={props.enableDate && props.enableTime ? 'datetime-local' : props.enableTime ? 'time' : 'date'}
        value={props.value ?? ''}
        onChange={e => props.setValue(e.target.value)}
      />
    </div>
  </div>
));

// action は「押したらエージェントにイベントを送る関数」として届く。
// @checks が通らない間は isValid が false になる
const Button = createComponentImplementation(ButtonApi, ({props, buildChild}) => (
  <div className="kc-actions">
    <button
      className={props.variant === 'primary' ? 'kc-button kc-primary' : 'kc-button'}
      disabled={props.isValid === false}
      onClick={() => props.action()}
    >
      {buildChild(props.child)}
    </button>
    {props.isValid === false && props.validationErrors?.map(err => (
      <div key={err} className="kc-error">※ {err}</div>
    ))}
  </div>
));

export const kicchiriCatalog = new Catalog<ReactCatalogComponent>(
  CATALOG_ID,
  '1.0',
  withBasicFallback<ReactCatalogComponent>([Card, Column, Text, TextField, ChoicePicker, DateTimeInput, Button]),
  basicFunctions,
);
