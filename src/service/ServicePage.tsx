import {useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import type {Catalog} from '@a2ui/web_core';
import type {ReactCatalogComponent} from '@a2ui/react';
import {basicCatalog, createProcessor} from '../a2ui/processor';
import {SurfaceHost} from '../a2ui/SurfaceHost';
import {kicchiriCatalog} from '../catalogs/kicchiri';
import {yawarakaCatalog} from '../catalogs/yawaraka';
import {akiyaCatalog} from '../catalogs/akiya';
import {recordSubmission} from './submissions';
import './service.css';
import './form-themes.css';

// 「本物のサービス」っぽく見せた相談ページ（旧・段階3）。
// 相談文 → サーバー（Gemini か Jev）→ A2UI メッセージ → 描画。送信するとアクションをまたサーバーへ送る。
// 検証用の切り替え（AI・部品セット・見た目）は相談欄の上、生成時間と生の出力は生成フォームの上に出している。

type Engine = 'gemini' | 'jev';
const ENGINES: Record<Engine, string> = {gemini: 'Gemini', jev: 'Jev'};
// 部品セット: akiya … 空き家相談の専用部品あり ／ basic … 汎用部品のみ（段階1〜2と同じ標準カタログ）
type Kit = 'akiya' | 'basic';
const KITS: Record<Kit, string> = {akiya: '専用部品あり', basic: '汎用部品のみ'};
// 生成フォームの見た目の案（form-themes.css）。JSON は同じで CSS だけ違う
type FormTheme = 'current' | 'paper' | 'quiet' | 'public';
const FORM_THEMES: Record<FormTheme, string> = {quiet: 'B 静か（採用）', paper: 'A 書類', public: 'C 公共', current: '旧デザイン'};
// 検証用の帯に出す説明（いま選んでいるものの意味）
const ENGINE_HELP: Record<Engine, string> = {
  gemini: 'Gemini … 相談文を読んで、フォーム（A2UI の JSON）そのものを AI が書きます。',
  jev: 'Jev … 「相続した物件か」「売る/貸す/管理のどれか」など決まった質問に AI が型つきで答えるだけで、フォームはアプリのテンプレートが組み立てます（専用部品あり固定）。',
};
const KIT_HELP: Record<Kit, string> = {
  akiya: '専用部品あり … 標準部品に、空き家相談のための部品（所在地・相続人・建物の状態カード・方針の比較・お知らせ）を足したカタログ。AI は情報の種類を見て、ドメインに合った部品を選びます。',
  basic: '汎用部品のみ … A2UI 標準のカタログ。文字入力・選択肢・日付・ボタンなど、どんなフォームにも使える基本の UI 部品だけで AI が組み立てます。見た目（標準/きっちり/やわらか）を切り替えられるのはこちらだけ。',
};
// 汎用部品のみのときは、段階2の見た目違いカタログでも描画できる
const LOOKS: Record<string, Catalog<ReactCatalogComponent>> = {
  標準: basicCatalog,
  きっちり: kicchiriCatalog,
  やわらか: yawarakaCatalog,
};

type Turn = {
  engine: Engine;
  model?: string; // Gemini のときに使ったモデル名（サーバーの GEMINI_MODEL）
  elapsedMs: number;
  kit: Kit;
  text: string; // AI の地の文
  messages: unknown[]; // A2UI 1.0 のメッセージ（サーバーで変換・検証済み）
  raw: string; // AI が実際に書いたもの（Jev のときは答えと組み立てた Express）
  afterSubmit: boolean; // フォーム送信への返答か
};

// サーバーから理由が返ってこなかったときの文
const GENERIC_ERROR = 'うまく受け付けられませんでした。時間をおいてもう一度お試しください。';

// 相談文の書き出し例（押すと入力欄に入る）
const EXAMPLES = [
  {
    label: '相続した実家を売りたい',
    text: '父が亡くなって実家が空き家になっています。長野県上田市です。雨漏りもしていて、近所からも苦情が来ています。売りたいのですが、何から手をつければいいのか分かりません。私は東京に住んでいます。',
  },
  {
    label: '親の代わりに相談したい',
    text: '80代の父が施設に入ることになり、父が住んでいた上田市の家を売りたいと考えています。父はパソコンが使えないので、娘の私が代わりに相談しています。',
  },
  {label: 'まだ何も決めていない', text: '実家が空き家になっていて、どうしたらいいか迷っています。'},
  {
    label: '転勤のあいだだけ貸したい',
    text: '転勤で3年ほど福岡に行くことになり、埼玉の持ち家が空きます。戻ってくるつもりなので、その間だけ誰かに貸せないかと考えています。築15年の一戸建てで、住宅ローンはまだ残っています。',
  },
  {
    label: '兄弟で相続、まず管理だけ',
    text: '母が亡くなって3年、新潟の実家をそのままにしています。兄弟3人で相続しましたが話がまとまらず、売るかどうかも決まっていません。冬の雪下ろしや夏の草刈りが大変なので、とりあえず管理だけでもお願いできないでしょうか。私は横浜に住んでいます。',
  },
  {
    label: '市役所から通知が届いた',
    text: '市役所から「空家等の適正な管理について」という通知が届きました。祖母が住んでいた家で、10年以上誰も住んでいません。近所の方の話では屋根瓦が落ちかけているそうです。名義が誰になっているのかもよく分からず、どうすればいいか困っています。',
  },
];


export function ServicePage() {
  const [consultation, setConsultation] = useState('');
  const [engine, setEngine] = useState<Engine>('gemini');
  const [kit, setKit] = useState<Kit>('akiya');
  const [catalogName, setCatalogName] = useState('標準');
  const [formTheme, setFormTheme] = useState<FormTheme>('quiet');
  const [turn, setTurn] = useState<Turn | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // タイマー: 送信した瞬間からブラウザに返答が届くまで（通信を含む体感の時間）
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [lastMs, setLastMs] = useState<number | null>(null);
  // AI ごとの直近のフォーム生成時間（相談文からの1ターン目だけ）。Gemini と Jev を見比べる用
  const [lastByEngine, setLastByEngine] = useState<Partial<Record<Engine, number>>>({});
  // サーバーが使う Gemini のモデル名（server/.env の GEMINI_MODEL）。設定欄に出す
  const [geminiModel, setGeminiModel] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/info')
      .then(res => (res.ok ? res.json() : null))
      .then(data => setGeminiModel(data?.geminiModel ?? null))
      .catch(() => {});
  }, []);
  const resultRef = useRef<HTMLElement>(null);
  // Gemini 側の会話 ID。2ターン目以降はこれを送って会話を続ける
  const interactionId = useRef<string | undefined>(undefined);
  // いまの相談の番号と、送った時点の相談文。フォームの送信のときに控えて、担当者の画面で元の文章と一緒に読めるようにする
  const current = useRef({id: '', consultation: ''});
  // 送信ボタン（processor のコールバック）からも最新の設定を読めるように ref にも持つ
  const settings = useRef({engine, kit});
  settings.current = {engine, kit};

  async function send(body: {consultation?: string; action?: unknown}) {
    const t0 = performance.now();
    setStartedAt(t0);
    setLoading(true);
    setError(null);
    requestAnimationFrame(() => resultRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'}));
    const {engine, kit} = settings.current;
    const usedKit: Kit = engine === 'jev' ? 'akiya' : kit;
    try {
      const res = await fetch('/api/turn', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({...body, interactionId: interactionId.current, catalog: usedKit, engine}),
      });
      const data = await res.json();
      if (!res.ok) {
        // 何が起きたか・どうすればいいかはサーバーの文が伝えるので、そのまま出す
        setError(data.error ?? GENERIC_ERROR);
        return;
      }
      interactionId.current = data.interactionId;
      setTurn({
        engine: data.engine ?? engine,
        model: data.model,
        elapsedMs: data.elapsedMs ?? 0,
        kit: usedKit,
        text: data.text,
        messages: data.messages,
        raw: data.raw,
        afterSubmit: Boolean(body.action),
      });
      const ms = performance.now() - t0;
      setLastMs(ms);
      if (!body.action) setLastByEngine(prev => ({...prev, [engine]: ms}));
    } catch (e) {
      // サーバーに届かなかった・返答が JSON でなかったなど。原因は英語なので画面には出さない
      console.error(e);
      setError(GENERIC_ERROR);
    } finally {
      setLoading(false);
      setStartedAt(null);
    }
  }

  function start() {
    interactionId.current = undefined; // 新しい相談は会話をリセット
    current.current = {id: crypto.randomUUID(), consultation};
    setTurn(null);
    void send({consultation});
  }

  // AI の返答が来るたび（または見た目を切り替えるたび）に processor を作り直して描画する
  const processor = useMemo(() => {
    if (!turn) return null;
    const catalog = turn.kit === 'akiya' ? akiyaCatalog : LOOKS[catalogName];
    const p = createProcessor(catalog, turn.kit === 'akiya' ? 'akiya' : catalogName, action => {
      // AI の返答に失敗しても相談が失われないよう、先に控える
      recordSubmission({...current.current, formMessages: turn.messages}, action, turn.engine);
      void send({action});
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    p.processMessages(structuredClone(turn.messages) as any);
    return p;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, catalogName]);

  const timer = <Timer startedAt={startedAt} lastMs={lastMs} lastByEngine={lastByEngine} />;

  return (
    <>
      <section className="svc-hero">
        <div className="svc-container svc-hero-inner">
          <p className="svc-eyebrow">空き家の無料相談</p>
          <h1>
            空き家のこと、<wbr />
            まずは状況を書くだけ。
          </h1>
          <p className="svc-lead">売る・貸す・管理する。まだ何も決まっていなくても大丈夫です。書いた内容から、担当者が確認したいことだけをその場でお聞きします。</p>

          {/* チャットの入力欄のように、画面の中央に大きく置く */}
          <div className="svc-composer" id="consult">
            <label className="svc-visually-hidden" htmlFor="consultation">
              いまの状況を教えてください
            </label>
            <textarea
              id="consultation"
              rows={2}
              value={consultation}
              placeholder="いまの状況を、思いつくまま書いてください。例: 親から相続した実家が空き家になっています。雨漏りもしていて、できれば売りたいと思っています。"
              onChange={e => setConsultation(e.target.value)}
              onKeyDown={e => {
                // ⌘/Ctrl + Enter で送信
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !loading && consultation.trim()) start();
              }}
            />
            <div className="svc-composer-bar">
              <span className="svc-composer-hint">⌘ + Enter で送信</span>
              <button className="svc-send" onClick={start} disabled={loading || !consultation.trim()}>
                {loading && !turn ? '準備しています…' : '相談をはじめる'}
              </button>
            </div>
          </div>
          <div className="svc-examples">
            {EXAMPLES.map(ex => (
              <button key={ex.label} type="button" onClick={() => setConsultation(ex.text)}>
                {ex.label}
              </button>
            ))}
          </div>
          <p className="svc-fineprint">これは技術検証用の架空のページです。実在の人物や住所などの個人情報は書かないでください。</p>

          {/* 検証用の設定（入力欄の下） */}
          <div className="svc-hero-dev">
            <DevBar
              name="settings"
              label="検証用の設定"
              timer={timer}
              head={<>
                <a className="devbar-link" href="#dev">
                  {import.meta.env.DEV ? '段階1〜2・評価結果 →' : '手書き JSON の見比べ →'}
                </a>
                <a className="devbar-link" href="#staff" target="_blank" rel="noreferrer">
                  担当者の画面 →
                </a>
              </>}
            >
              {/* 生成中に設定を変えると、画面の表示と実際に生成に使った設定がずれるので、まとめて操作できなくする */}
              <fieldset className="devbar-rows" disabled={loading}>
                <div className="devbar-row">
                  <span className="devbar-key">AI</span>
                  <span className="devbar-group">
                    {(Object.keys(ENGINES) as Engine[]).map(k => (
                      <label key={k}>
                        <input type="radio" name="engine" checked={engine === k} onChange={() => setEngine(k)} />
                        {ENGINES[k]}
                        {k === 'gemini' && geminiModel && <span className="devbar-model">（{geminiModel}）</span>}
                      </label>
                    ))}
                  </span>
                </div>
                <div className="devbar-row">
                  <span className="devbar-key">部品セット</span>
                  <span className="devbar-group">
                    {(Object.keys(KITS) as Kit[]).map(k => {
                      // Jev はテンプレートを専用部品で書いているので、汎用部品のみは選べない
                      const locked = engine === 'jev' && k === 'basic';
                      return (
                        <label key={k} className={locked ? 'disabled' : ''} title={locked ? 'Jev 版は専用部品ありのみ' : undefined}>
                          <input
                            type="radio"
                            name="kit"
                            checked={engine === 'jev' ? k === 'akiya' : kit === k}
                            disabled={locked}
                            onChange={() => setKit(k)}
                          />
                          {KITS[k]}
                        </label>
                      );
                    })}
                    {engine === 'jev' && <span className="devbar-note">Jev は専用部品ありのみ</span>}
                  </span>
                </div>
                {engine === 'gemini' && kit === 'basic' && (
                  <div className="devbar-row">
                    <span className="devbar-key">見た目</span>
                    <span className="devbar-group">
                      {Object.keys(LOOKS).map(name => (
                        <label key={name}>
                          <input type="radio" name="catalog" checked={catalogName === name} onChange={() => setCatalogName(name)} />
                          {name}
                        </label>
                      ))}
                    </span>
                  </div>
                )}
                <div className="devbar-row">
                  <span className="devbar-key">フォーム案</span>
                  <span className="devbar-group">
                    {(Object.keys(FORM_THEMES) as FormTheme[]).map(t => (
                      <label key={t}>
                        <input type="radio" name="formTheme" checked={formTheme === t} onChange={() => setFormTheme(t)} />
                        {FORM_THEMES[t]}
                      </label>
                    ))}
                  </span>
                </div>
              </fieldset>
              <ul className="devbar-help">
                <li>{ENGINE_HELP[engine]}</li>
                <li>{KIT_HELP[engine === 'jev' ? 'akiya' : kit]}</li>
              </ul>
            </DevBar>
          </div>

        </div>
      </section>

      <section className="svc-flow" ref={resultRef}>
        <div className="svc-container">

          {error && <p className="svc-error">{error}</p>}

          {(loading || turn) && (
            <DevBar
              name="result"
              label="検証用の出力"
              className="devbar-result"
              timer={timer}
              head={
                <span className="devbar-status">
                  {loading || !turn
                    ? `${ENGINES[settings.current.engine]} で生成中…`
                    : `${ENGINES[turn.engine]}${turn.model ? `（${turn.model}）` : ''}・${KITS[turn.kit]}で生成（サーバー内の処理 ${(turn.elapsedMs / 1000).toFixed(2)} 秒）`}
                </span>
              }
            >
              {/* 同じタブで移ると入力途中のフォームが消えるので、別のタブで開く */}
              {!loading && turn && (
                <div className="devbar-staff">
                  <a className="devbar-button" href="#staff" target="_blank" rel="noreferrer">
                    担当者の画面を開く →
                  </a>
                  <span className="devbar-note">
                    {turn.afterSubmit ? '送信した相談が届いています（別のタブで開きます）' : 'この相談は、下のフォームを送信すると届きます（別のタブで開きます）'}
                  </span>
                </div>
              )}
              {!loading && turn && (
                <div className="devbar-outputs">
                  <details>
                    <summary>{turn.engine === 'jev' ? 'Jev の答えと組み立てた Express' : 'AI が書いたもの（A2UI Express）'}</summary>
                    <pre>{turn.raw}</pre>
                  </details>
                  <details>
                    <summary>A2UI 1.0 メッセージ（JSON）</summary>
                    <pre>{JSON.stringify(turn.messages, null, 2)}</pre>
                  </details>
                </div>
              )}
            </DevBar>
          )}

          {loading && (
            <div className="svc-loading" aria-live="polite">
              <div className="svc-spinner" />
              <p>{turn ? '送信内容を確認しています…' : 'ご相談の内容を読んで、お聞きしたいことをまとめています…'}</p>
              <div className="svc-skeleton" />
              <div className="svc-skeleton short" />
              <div className="svc-skeleton" />
            </div>
          )}

          {turn && !loading && (
            <div className="svc-answer">
              {turn.text && (
                <div className="svc-message">
                  <span className="svc-avatar" aria-hidden>
                    担
                  </span>
                  <p>{turn.text}</p>
                </div>
              )}
              <div className="svc-form" data-theme={formTheme === 'current' ? undefined : formTheme}>
                <div className="svc-form-head">
                  <span className="svc-form-kind">{turn.afterSubmit ? '受付内容' : 'ご相談フォーム'}</span>
                  <span className="svc-form-note">{turn.afterSubmit ? '送信が完了しました' : '分かる範囲でご入力ください'}</span>
                </div>
                {/* 内側の余白はこの枠が持つ。AI が Card で包まないフォームを返しても余白が消えないように */}
                <div className="svc-form-body">
                  {processor && <SurfaceHost key={`${turn.kit}-${catalogName}-${turn.raw.length}`} processor={processor} />}
                </div>
              </div>
            </div>
          )}

          {!turn && !loading && !error && (
            <p className="svc-placeholder">上の欄に状況を書いて「相談をはじめる」を押すと、ここにあなた向けの質問が表示されます。</p>
          )}
        </div>
      </section>

    </>
  );
}

// 検証用の黒い帯。閉じると見出しの行（タイマーつき）だけになる。
// 開閉はブラウザに覚えておき、再読み込みしても同じ状態で出す。
function DevBar({name, label, className = '', head, timer, children}: {name: string; label: string; className?: string; head: ReactNode; timer: ReactNode; children: ReactNode}) {
  const key = `devbar-closed:${name}`;
  const [open, setOpen] = useState(() => localStorage.getItem(key) !== '1');
  function toggle() {
    localStorage.setItem(key, open ? '1' : '0');
    setOpen(!open);
  }
  return (
    <div className={`devbar ${className}`} role="group" aria-label={label}>
      <div className="devbar-head">
        <button type="button" className="devbar-toggle" aria-expanded={open} onClick={toggle}>
          {open ? '▼ 閉じる' : '▶ 開く'}
        </button>
        <span className="devbar-tag">検証用</span>
        {head}
        {timer}
      </div>
      {open && children}
    </div>
  );
}

// 検証用の帯の右上に出すタイマー。生成中は秒数が進み、終わると止まる。
// 下の行は AI ごとの直近のフォーム生成時間（相談文を送ってから画面に返答が届くまで）
function Timer({startedAt, lastMs, lastByEngine}: {startedAt: number | null; lastMs: number | null; lastByEngine: Partial<Record<Engine, number>>}) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (startedAt == null) return;
    const id = setInterval(() => setNow(performance.now()), 50);
    return () => clearInterval(id);
  }, [startedAt]);
  const running = startedAt != null;
  const ms = running ? Math.max(0, now - startedAt) : lastMs;
  return (
    <div className={`devbar-timer${running ? ' running' : ''}`} aria-live="off">
      <div className="devbar-timer-main">⏱ {ms == null ? '--.--' : (ms / 1000).toFixed(2)} 秒</div>
      <div className="devbar-timer-sub">
        {(Object.keys(ENGINES) as Engine[]).map(e => (
          <span key={e}>
            {ENGINES[e]} {lastByEngine[e] == null ? '—' : `${(lastByEngine[e]! / 1000).toFixed(2)}秒`}
          </span>
        ))}
      </div>
    </div>
  );
}
