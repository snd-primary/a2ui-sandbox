// カタログB「やわらか」: 角丸で、選択肢が大きなタイルになる見た目。
// 仕様は「きっちり」と同じ XxxApi。違うのは見た目の実装だけ。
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
import './yawaraka.css';

const Card = createComponentImplementation(CardApi, ({props, buildChild}) => (
  <section className="yw-card">{props.child ? buildChild(props.child) : null}</section>
));

const Column = createComponentImplementation(ColumnApi, ({props, buildChild}) => (
  <div className="yw-column">{renderChildren(props.children, buildChild)}</div>
));

const Text = createComponentImplementation(TextApi, ({props}) => {
  const text = props.text ?? '';
  const heading = parseHeading(text);
  if (heading) return <h2 className="yw-title">🏡 {heading.body}</h2>;
  return <p className={props.variant === 'caption' ? 'yw-caption' : 'yw-body'}>{text}</p>;
});

const TextField = createComponentImplementation(TextFieldApi, ({props, accessibilityRef}) => (
  <label className="yw-block">
    <span className="yw-label">{props.label}</span>
    <input
      ref={accessibilityRef}
      className={props.validationErrors?.length ? 'yw-input yw-invalid' : 'yw-input'}
      type={props.variant === 'number' ? 'number' : props.variant === 'obscured' ? 'password' : 'text'}
      placeholder={props.placeholder ?? ''}
      value={props.value ?? ''}
      onChange={e => props.setValue(e.target.value)}
    />
    {props.validationErrors?.map(err => (
      <span key={err} className="yw-error">{err}</span>
    ))}
  </label>
));

// 同じ ChoicePicker でも、こちらはラジオボタンではなく大きなタイルを並べる
const ChoicePicker = createComponentImplementation(ChoicePickerApi, ({props}) => {
  const selected: string[] = props.value ?? [];
  const multiple = props.variant === 'multipleSelection';
  const toggle = (v: string) => {
    if (!multiple) return props.setValue([v]);
    props.setValue(selected.includes(v) ? selected.filter(s => s !== v) : [...selected, v]);
  };
  return (
    <div className="yw-block">
      <span className="yw-label">
        {props.label}
        {multiple && <span className="yw-hint">いくつでも</span>}
      </span>
      <div className="yw-tiles">
        {props.options.map(opt => {
          const on = selected.includes(opt.value);
          return (
            <button
              key={opt.value}
              type="button"
              className={on ? 'yw-tile yw-on' : 'yw-tile'}
              aria-pressed={on}
              onClick={() => toggle(opt.value)}
            >
              {on && '✓ '}
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
});

const DateTimeInput = createComponentImplementation(DateTimeInputApi, ({props}) => (
  <label className="yw-block">
    <span className="yw-label">{props.label}</span>
    <input
      className="yw-input"
      type={props.enableDate && props.enableTime ? 'datetime-local' : props.enableTime ? 'time' : 'date'}
      value={props.value ?? ''}
      onChange={e => props.setValue(e.target.value)}
    />
  </label>
));

const Button = createComponentImplementation(ButtonApi, ({props, buildChild}) => (
  <div className="yw-actions">
    <button
      className={props.variant === 'primary' ? 'yw-button yw-primary' : 'yw-button'}
      disabled={props.isValid === false}
      onClick={() => props.action()}
    >
      {buildChild(props.child)}
    </button>
    {props.isValid === false && props.validationErrors?.map(err => (
      <span key={err} className="yw-error">{err}</span>
    ))}
  </div>
));

export const yawarakaCatalog = new Catalog<ReactCatalogComponent>(
  CATALOG_ID,
  '1.0',
  withBasicFallback<ReactCatalogComponent>([Card, Column, Text, TextField, ChoicePicker, DateTimeInput, Button]),
  basicFunctions,
);
