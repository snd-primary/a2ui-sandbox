import type {ReactNode} from 'react';
import {basicCatalog} from '@a2ui/web_core/catalogs/basic/v1';

// JSON の catalogId と同じ ID を使う。
// こうすると messages を1文字も変えずに、描画するカタログだけ差し替えられる。
export const CATALOG_ID = basicCatalog.id;

// 必須チェックやメール形式チェックなどの「関数」は、見た目と関係ないので標準カタログのものを流用する。
export const basicFunctions = Array.from(basicCatalog.functions.values());

// 今回の JSON で使っていない部品（Image や Slider など）は、標準カタログの実装をそのまま入れておく。
// 自前で実装した部品だけ上書きする。
export function withBasicFallback<T extends {name: string}>(own: T[]) {
  const ownNames = new Set(own.map(c => c.name));
  const rest = Array.from(basicCatalog.components.values()).filter(c => !ownNames.has(c.name));
  return [...own, ...rest];
}

// Column の children は「id の文字列」か「{id, basePath}」の配列で届く。
// どちらでも buildChild に渡せば子部品が描画される。
type ChildRef = string | {id: string; basePath: string};
export function renderChildren(
  children: ChildRef[] | undefined,
  buildChild: (id: string, basePath?: string) => ReactNode,
) {
  return (children ?? []).map(child =>
    typeof child === 'string' ? (
      <div key={child}>{buildChild(child)}</div>
    ) : (
      <div key={`${child.id}:${child.basePath}`}>{buildChild(child.id, child.basePath)}</div>
    ),
  );
}

// Text の中の Markdown 見出し（"## 〜"）だけは自前で拾う。素振りなので最小限。
export function parseHeading(text: string): {level: number; body: string} | null {
  const m = /^(#{1,6})\s+(.*)$/.exec(text.trim());
  return m ? {level: m[1].length, body: m[2]} : null;
}
