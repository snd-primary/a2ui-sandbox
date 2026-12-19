// サービス画面のまわり（ヘッダー・紹介・流れ・よくある質問・フッター）。中身は固定の文言。
// 「あきや相談室」は検証用の架空のサービス名。実績や連絡先のような、本物に見える情報は載せない。

function LogoMark() {
  // 四角の中に家の輪郭だけ。色はアクセント1色
  return (
    <svg className="svc-logo-mark" width="30" height="30" viewBox="0 0 30 30" aria-hidden>
      <rect width="30" height="30" rx="7" fill="currentColor" />
      <path d="M8 15.5 15 9l7 6.5V22H8z" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
      <path d="M13 22v-4h4v4" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

function Logo({sub = true}: {sub?: boolean}) {
  return (
    <a className="svc-logo" href="#">
      <LogoMark />
      <span className="svc-logo-text">
        あきや相談室
        {sub && <small>空き家の相談窓口</small>}
      </span>
    </a>
  );
}

// 架空のページであることを、いちばん上に常に出しておく
export function DemoBanner() {
  return (
    <div className="svc-demo-banner" role="note">
      <strong>デモ</strong>
      このページは A2UI と Jev の素振り（技術検証）のために作った架空のサービスです。実在の会社・窓口ではありません。相談文は検証用の AI（Gemini / Jev）に送られるので、個人情報は入力しないでください。
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="svc-header">
      <div className="svc-container svc-header-inner">
        <Logo />
        <nav className="svc-nav">
          <a href="#topics">ご相談の内容</a>
          <a href="#flow">ご相談の流れ</a>
          <a href="#faq">よくある質問</a>
          <a className="svc-nav-cta" href="#consult">
            無料で相談する
          </a>
        </nav>
      </div>
    </header>
  );
}

// ヒーローの左下に置く、受付の条件
export function HeroFacts() {
  return (
    <dl className="svc-facts">
      <div>
        <dt>相談料</dt>
        <dd>無料</dd>
      </div>
      <div>
        <dt>入力の目安</dt>
        <dd>3分ほど</dd>
      </div>
      <div>
        <dt>ご連絡</dt>
        <dd>メールで</dd>
      </div>
    </dl>
  );
}

const TOPICS = [
  {title: '売りたい', text: '仲介・買取の違いから、査定の前に整えておくことまで。'},
  {title: '貸したい', text: '転勤中だけ、リフォームしてから、など条件に合わせて。'},
  {title: '管理を頼みたい', text: '見回り・換気・草刈り・雪下ろしなど、遠方からの管理。'},
  {title: '相続・名義', text: '名義が亡くなった方のまま、相続人が複数いる場合も。'},
  {title: '片付け・残置物', text: '家財が残ったままでも、そのまま状況を教えてください。'},
  {title: '近所・行政から', text: '苦情や、市区町村から管理の通知が届いたときに。'},
];

const FLOW = [
  {title: '状況を書く', text: '決まった項目はありません。いまの状況を、思いつくまま書いてください。'},
  {title: '質問に答える', text: '書いた内容に合わせて、担当者が確認したいことだけが表示されます。'},
  {title: '担当者から連絡', text: '内容を確認した担当者から、進め方の案をメールでお送りします。'},
  {title: '進め方を決める', text: '売る・貸す・管理する。急がず、ご家族と相談しながら決められます。'},
];

const FAQ = [
  {q: '相談だけでも大丈夫ですか？', a: 'はい。売るかどうか決まっていなくても、状況の整理からお手伝いします。'},
  {q: '費用はかかりますか？', a: 'ご相談は無料です。査定や手続きに費用がかかる場合は、事前にご案内します。'},
  {q: '遠方に住んでいて、現地に行けません。', a: '鍵の郵送や、近くにお住まいのご親族の立ち会いなど、現地に行かずに進める方法もご案内します。'},
  {q: '入力した内容はどう使われますか？', a: 'このページは技術検証用のデモです。入力した相談文は、質問のフォームを作るために検証用の AI（Gemini / Jev）に送られます。実在の担当者に届くことはないので、個人情報は書かないでください。'},
];

function SectionHead({no, title, lead}: {no: string; title: string; lead?: string}) {
  return (
    <div className="svc-section-head">
      <span className="svc-section-no">{no}</span>
      <h2 className="svc-h2">{title}</h2>
      {lead && <p className="svc-section-lead">{lead}</p>}
    </div>
  );
}

export function SiteInfo() {
  return (
    <>
      <section className="svc-section" id="topics">
        <div className="svc-container">
          <SectionHead no="01" title="ご相談の多い内容" lead="どれに当てはまるか分からなくても大丈夫です。状況を書いていただければ、こちらで整理します。" />
          <ul className="svc-topics">
            {TOPICS.map(t => (
              <li key={t.title}>
                <h3>{t.title}</h3>
                <p>{t.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="svc-section svc-section-alt" id="flow">
        <div className="svc-container">
          <SectionHead no="02" title="ご相談の流れ" />
          <ol className="svc-flowlist">
            {FLOW.map((f, i) => (
              <li key={f.title}>
                <span className="svc-flow-no">{String(i + 1).padStart(2, '0')}</span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="svc-section" id="faq">
        <div className="svc-container svc-faq-grid">
          <SectionHead no="03" title="よくある質問" />
          <div>
            {FAQ.map(f => (
              <details key={f.q} className="svc-faq">
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="svc-cta">
        <div className="svc-container svc-cta-inner">
          <div>
            <h2>まずは、いまの状況を書くところから。</h2>
            <p>決まっていないことは、決まっていないと書いてください。</p>
          </div>
          <a className="svc-cta-btn" href="#consult">
            無料で相談する
          </a>
        </div>
      </section>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="svc-footer">
      <div className="svc-container">
        <div className="svc-footer-top">
          <Logo />
          <nav className="svc-footer-nav">
            <a href="#topics">ご相談の内容</a>
            <a href="#flow">ご相談の流れ</a>
            <a href="#faq">よくある質問</a>
            <a href="#consult">相談する</a>
          </nav>
        </div>
        <p className="svc-footer-note">
          「あきや相談室」は A2UI と Jev の素振りのために作った架空のサービスです。実在の会社・窓口ではなく、ご相談を受け付けることもありません。
        </p>
      </div>
    </footer>
  );
}
