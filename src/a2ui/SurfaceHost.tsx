import {useEffect, useState} from 'react';
import type {MessageProcessor} from '@a2ui/web_core';
import type {ReactCatalogComponent} from '@a2ui/react';
import {A2uiSurface} from '@a2ui/react';

type Props = {processor: MessageProcessor<ReactCatalogComponent>};

// processor が持っている surface をすべて描画する入れ物。
// surface が作られたり消されたりしたら、一覧を取り直して再描画する。
export function SurfaceHost({processor}: Props) {
  const getSurfaces = () => Array.from(processor.model.surfacesMap.values());
  const [surfaces, setSurfaces] = useState(getSurfaces);

  useEffect(() => {
    const sync = () => setSurfaces(getSurfaces());
    const created = processor.onSurfaceCreated(sync);
    const deleted = processor.onSurfaceDeleted(sync);
    sync();
    return () => {
      created.unsubscribe();
      deleted.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [processor]);

  if (surfaces.length === 0) {
    return <p className="empty">まだ surface がありません（src/messages/ にメッセージを書いてください）</p>;
  }
  return (
    <>
      {surfaces.map(surface => (
        <A2uiSurface key={surface.id} surface={surface} />
      ))}
    </>
  );
}
