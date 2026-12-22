import {useEffect, useMemo, useState} from 'react';
import type {Catalog} from '@a2ui/web_core';
import type {ReactCatalogComponent} from '@a2ui/react';
import {basicCatalog, createProcessor} from '../a2ui/processor';
import {SurfaceHost} from '../a2ui/SurfaceHost';
import {kicchiriCatalog} from '../catalogs/kicchiri';
import {yawarakaCatalog} from '../catalogs/yawaraka';
import {akiyaCatalog} from '../catalogs/akiya';

// `pnpm eval` が保存した結果（server/eval/results/<日時>/<ケース>-<回>.json）を読み込み、
// 生成されたフォームをそのまま描画して、チェック結果と並べて見る。
// 新しく eval を流したら、ページをリロードすると一覧に出る。

type EvalResult = {
  catalog?: 'akiya' | 'basic'; // どの部品セットで生成させたか（古い結果には無い＝basic）
  engine?: 'gemini' | 'jev'; // どの AI で生成したか（古い結果には無い＝gemini）
  elapsedMs?: number; // 生成にかかった時間
  case: {id: string; title: string; consultation: string};
  text: string;
  raw: string;
  messages: unknown[];
  results: {name: string; ok: boolean; detail: string}[];
};

// Vite の機能で、結果フォルダの JSON をまとめて読み込めるようにする（中身は選んだときに読む）
// 結果は手元だけのものなので、公開用のビルドには含めない
const files = import.meta.env.DEV ? import.meta.glob<EvalResult>('../../server/eval/results/*/*.json', {import: 'default'}) : {};

// パスから「実行日時」と「ケース-回」を取り出す
function parse(path: string) {
  const m = /results\/([^/]+)\/([^/]+)\.json$/.exec(path)!;
  return {run: m[1], name: m[2]};
}

const CATALOGS: Record<string, Catalog<ReactCatalogComponent>> = {
  標準: basicCatalog,
  きっちり: kicchiriCatalog,
  やわらか: yawarakaCatalog,
};

export function EvalViewer() {
  const runs = useMemo(() => {
    const byRun = new Map<string, {name: string; path: string}[]>();
    for (const path of Object.keys(files)) {
      const {run, name} = parse(path);
      byRun.set(run, [...(byRun.get(run) ?? []), {name, path}]);
    }
    return [...byRun.entries()].sort(([a], [b]) => b.localeCompare(a)); // 新しい順
  }, []);

  const [run, setRun] = useState(runs[0]?.[0] ?? '');
  const [path, setPath] = useState<string>('');
  const [catalogName, setCatalogName] = useState('標準');
  const [result, setResult] = useState<EvalResult | null>(null);

  const items = runs.find(([r]) => r === run)?.[1] ?? [];

  // 実行を切り替えたら、その実行の最初のケースを選ぶ
  useEffect(() => {
    setPath(items[0]?.path ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  useEffect(() => {
    if (!path) return setResult(null);
    void files[path]().then(setResult);
  }, [path]);

  const processor = useMemo(() => {
    if (!result) return null;
    // 専用部品ありで生成した結果は空き家カタログで描く。汎用部品のみの結果は見た目を切り替えられる
    const isAkiya = result.catalog === 'akiya';
    const p = createProcessor(isAkiya ? akiyaCatalog : CATALOGS[catalogName], isAkiya ? 'eval/akiya' : `eval/${catalogName}`);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      p.processMessages(structuredClone(result.messages) as any);
    } catch (e) {
      console.error(e);
    }
    return p;
  }, [result, catalogName]);

  if (runs.length === 0) {
    return <p className="note">まだ評価結果がありません。`pnpm eval` を実行してからリロードしてください。</p>;
  }

  return (
    <div className="eval">
      <div className="eval-controls">
        <label>
          実行:
          <select value={run} onChange={e => setRun(e.target.value)}>
            {runs.map(([r]) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </label>
        <span className="eval-cases">
          {items.map(it => (
            <button key={it.path} className={it.path === path ? 'active' : ''} onClick={() => setPath(it.path)}>
              {it.name}
            </button>
          ))}
        </span>
        {result?.catalog !== 'akiya' && (
        <span className="catalog-switch">
          見た目:
          {Object.keys(CATALOGS).map(name => (
            <label key={name}>
              <input type="radio" name="eval-catalog" checked={catalogName === name} onChange={() => setCatalogName(name)} />
              {name}
            </label>
          ))}
        </span>
        )}
      </div>

      {result && (
        <div className="eval-body">
          <section>
            <h2 className="pane-title">
              {result.case.title}（{result.engine === 'jev' ? 'Jev' : 'Gemini'}・{result.catalog === 'akiya' ? '専用部品あり' : '汎用部品のみ'}{result.elapsedMs != null ? `・${(result.elapsedMs / 1000).toFixed(2)} 秒` : ''}）
            </h2>
            <blockquote className="eval-consultation">{result.case.consultation}</blockquote>
            {result.text && <p className="ai-text">🤖 {result.text}</p>}
            {processor && <SurfaceHost key={`${path}-${catalogName}`} processor={processor} />}
          </section>
          <section>
            <h2 className="pane-title">
              チェック結果（{result.results.filter(r => r.ok).length}/{result.results.length}）
            </h2>
            <table className="eval-table">
              <tbody>
                {result.results.map(r => (
                  <tr key={r.name} className={r.ok ? '' : 'ng'}>
                    <td>{r.ok ? '✅' : '❌'}</td>
                    <td>{r.name}</td>
                    <td>{r.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <details className="debug">
              <summary>AI が書いたもの（A2UI Express）</summary>
              <pre>{result.raw}</pre>
            </details>
          </section>
        </div>
      )}
    </div>
  );
}
