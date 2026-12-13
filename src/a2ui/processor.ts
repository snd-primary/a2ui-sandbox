import {MessageProcessor, type Catalog} from '@a2ui/web_core';
import type {ReactCatalogComponent} from '@a2ui/react';
import {basicCatalog, injectBasicCatalogStyles, setMarkdownRenderer} from '@a2ui/web_core/catalogs/basic/v1';
import {renderMarkdown} from '@a2ui/markdown-it';

// 標準カタログ（Basic catalog）のスタイルを document に注入する。1回だけでよい。
injectBasicCatalogStyles();
// Text コンポーネントで Markdown を描画できるようにする。
setMarkdownRenderer(renderMarkdown);

export {basicCatalog};

// エージェントからのメッセージを受け取り、surface の状態を管理する本体。
// 段階2では、渡すカタログを変えた processor を複数作って、同じメッセージを流し込む。
// onAction を渡すと、ボタンなどのアクションをそこに流す（段階3でサーバーへ送るのに使う）。
// 渡さなければ console に出すだけ。
export function createProcessor(
  catalog: Catalog<ReactCatalogComponent> = basicCatalog,
  label = 'basic',
  onAction?: (action: unknown) => void,
) {
  return new MessageProcessor<ReactCatalogComponent>([catalog], action => {
    console.log(`[A2UI action / ${label}]`, action);
    onAction?.(action);
  });
}
