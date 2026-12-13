import {useMemo, useRef, useState} from 'react';
import type {Catalog} from '@a2ui/web_core';
import type {ReactCatalogComponent} from '@a2ui/react';
import {basicCatalog, createProcessor} from '../a2ui/processor';
import {SurfaceHost} from '../a2ui/SurfaceHost';
import {kicchiriCatalog} from '../catalogs/kicchiri';
import {yawarakaCatalog} from '../catalogs/yawaraka';
import {akiyaCatalog} from '../catalogs/akiya';

// 段階3: 相談文 → サーバー（Gemini か Jev）→ A2UI メッセージ → 描画。
// Gemini … フォームそのものを書く ／ Jev … 型つきの質問に答えるだけで、フォームはサーバーのテンプレートが組み立てる
// フォームを送信すると、そのアクションをまたサーバーに送り、次の画面をもらう。

// 部品セット: AI にどのカタログで組み立てさせるか（サーバーに送る）
//   akiya … 空き家相談の専用部品あり（所在地・相続人・状態カード・方針比較・お知らせ）
//   basic … 汎用部品のみ（段階1〜2と同じ標準カタログ）
type Kit = 'akiya' | 'basic';
type Engine = 'gemini' | 'jev';
const ENGINES: Record<Engine, string> = {gemini: 'Gemini', jev: 'Jev'};
const KITS: Record<Kit, string> = {akiya: '専用部品あり', basic: '汎用部品のみ'};

// 汎用部品のみのときは、段階2の見た目違いカタログでも描画できる
const LOOKS: Record<string, Catalog<ReactCatalogComponent>> = {
  標準: basicCatalog,
  きっちり: kicchiriCatalog,
  やわらか: yawarakaCatalog,
};

type Turn = {
  engine: Engine; // どの AI で作ったか
  elapsedMs: number; // サーバーでかかった時間
  kit: Kit; // このターンをどの部品セットで作らせたか
  text: string; // AI の地の文
  messages: unknown[]; // A2UI 1.0 のメッセージ（サーバーで変換・検証済み）
  raw: string; // AI が実際に書いたもの（A2UI Express）
};

const EXAMPLE = '親から相続した実家が空き家になっています。雨漏りもしていて、できれば売りたいと思っています。私は東京に住んでいて、物件は長野県上田市です。';

export function Stage3Agent() {
  const [consultation, setConsultation] = useState(EXAMPLE);
  const [engine, setEngine] = useState<Engine>('gemini');
  const [kit, setKit] = useState<Kit>('akiya');
  const [catalogName, setCatalogName] = useState('標準');
  const [turn, setTurn] = useState<Turn | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Gemini 側の会話 ID。2ターン目以降はこれを送って会話を続ける
  const interactionId = useRef<string | undefined>(undefined);
  // 送信ボタン（processor のコールバック）からも最新の部品セットを読めるように ref にも持つ
  const kitRef = useRef<Kit>(kit);
  kitRef.current = kit;
  const engineRef = useRef<Engine>(engine);
  engineRef.current = engine;

  async function send(body: {consultation?: string; action?: unknown}) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/turn', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({...body, interactionId: interactionId.current, catalog: engineRef.current === 'jev' ? 'akiya' : kitRef.current, engine: engineRef.current}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? res.statusText);
      interactionId.current = data.interactionId;
      setTurn({engine: data.engine, elapsedMs: data.elapsedMs, kit: engineRef.current === 'jev' ? 'akiya' : kitRef.current, text: data.text, messages: data.messages, raw: data.raw});
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  function start() {
    interactionId.current = undefined; // 新しい相談は会話をリセット
    void send({consultation});
  }

  // AI の返答が来るたび（またはカタログを切り替えるたび）に processor を作り直して描画する。
  // ボタンのアクションは onAction でサーバーへ送り返す。
  const processor = useMemo(() => {
    if (!turn) return null;
    const catalog = turn.kit === 'akiya' ? akiyaCatalog : LOOKS[catalogName];
    const p = createProcessor(catalog, turn.kit === 'akiya' ? 'akiya' : catalogName, action => void send({action}));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    p.processMessages(structuredClone(turn.messages) as any);
    return p;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, catalogName]);

  return (
    <div className="stage3">
      <section className="ask">
        <label className="ask-label" htmlFor="consultation">相談文</label>
        <textarea
          id="consultation"
          rows={4}
          value={consultation}
          onChange={e => setConsultation(e.target.value)}
        />
        <div className="ask-row">
          <button onClick={start} disabled={loading || !consultation.trim()}>
            {loading ? 'AIが画面を組み立て中…' : '相談する'}
          </button>
          <span className="catalog-switch">
            AI:
            {(Object.keys(ENGINES) as Engine[]).map(k => (
              <label key={k}>
                <input type="radio" name="engine" checked={engine === k} onChange={() => setEngine(k)} />
                {ENGINES[k]}
              </label>
            ))}
          </span>
          {engine === 'gemini' && (
          <span className="catalog-switch">
            部品セット:
            {(Object.keys(KITS) as Kit[]).map(k => (
              <label key={k}>
                <input type="radio" name="kit" checked={kit === k} onChange={() => setKit(k)} />
                {KITS[k]}
              </label>
            ))}
          </span>
          )}
          {engine === 'gemini' && kit === 'basic' && (
          <span className="catalog-switch">
            見た目:
            {Object.keys(LOOKS).map(name => (
              <label key={name}>
                <input
                  type="radio"
                  name="catalog"
                  checked={catalogName === name}
                  onChange={() => setCatalogName(name)}
                />
                {name}
              </label>
            ))}
          </span>
          )}
        </div>
      </section>

      {error && <p className="error">エラー: {error}</p>}

      {turn && (
        <section className="answer">
          <p className="turn-meta">{ENGINES[turn.engine]} で生成・{(turn.elapsedMs / 1000).toFixed(2)} 秒</p>
          {turn.text && <p className="ai-text">🤖 {turn.text}</p>}
          {/* key を変えると SurfaceHost が作り直される */}
          {processor && <SurfaceHost key={`${turn.kit}-${catalogName}-${turn.raw.length}`} processor={processor} />}
          <details className="debug">
            <summary>{turn.engine === 'jev' ? 'Jev の答えと、組み立てた A2UI Express' : 'AI が書いたもの（A2UI Express）'}</summary>
            <pre>{turn.raw}</pre>
          </details>
          <details className="debug">
            <summary>変換後の A2UI 1.0 メッセージ（JSON）</summary>
            <pre>{JSON.stringify(turn.messages, null, 2)}</pre>
          </details>
        </section>
      )}
    </div>
  );
}
