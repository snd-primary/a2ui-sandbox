import {useState} from 'react';
import type {Catalog} from '@a2ui/web_core';
import type {ReactCatalogComponent} from '@a2ui/react';
import {basicCatalog, createProcessor} from '../a2ui/processor';
import {SurfaceHost} from '../a2ui/SurfaceHost';
import {kicchiriCatalog} from '../catalogs/kicchiri';
import {yawarakaCatalog} from '../catalogs/yawaraka';
import {messages} from '../messages';

// 段階2: 同じ messages を、カタログだけ変えて3回描画する。
// processor は列ごとに別なので、入力値（データモデル）もそれぞれ独立している。
function Pane({title, catalog, label}: {title: string; catalog: Catalog<ReactCatalogComponent>; label: string}) {
  const [processor] = useState(() => {
    const p = createProcessor(catalog, label);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    p.processMessages(structuredClone(messages) as any);
    return p;
  });
  return (
    <section className="pane">
      <h2 className="pane-title">{title}</h2>
      <SurfaceHost processor={processor} />
    </section>
  );
}

export function Stage2Compare() {
  return (
    <>
      <p className="note">3列とも同じ JSON（src/messages/index.ts）です。違うのはアプリ側のカタログだけ。</p>
      <div className="panes">
        <Pane title="標準カタログ" catalog={basicCatalog} label="basic" />
        <Pane title="A: きっちり" catalog={kicchiriCatalog} label="kicchiri" />
        <Pane title="B: やわらか" catalog={yawarakaCatalog} label="yawaraka" />
      </div>
    </>
  );
}
