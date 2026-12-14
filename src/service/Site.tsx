// サービス画面のまわり（ヘッダー・紹介・よくある質問・フッター）。中身は固定の文言。
// 「あきや相談室」は検証用の架空のサービス名。

function Logo() {
  return (
    <a className="svc-logo" href="#">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden>
        <path d="M4 13 14 4l10 9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M7 12v11h14V12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
        <rect x="12" y="16" width="4" height="7" rx="1" fill="currentColor" />
      </svg>
      あきや相談室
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
          <a href="#features">できること</a>
          <a href="#faq">よくある質問</a>
          <a className="svc-nav-cta" href="#consult">
            無料で相談する
          </a>
        </nav>
      </div>
    </header>
  );
}

const FEATURES = [
  {
    icon: '📝',
    title: '書くのは状況だけ',
    text: '決まった項目を全部埋める必要はありません。書いていただいた内容に合わせて、必要な質問だけを表示します。',
  },
  {
    icon: '⚖️',
    title: '相続・登記もまとめて',
    text: '名義が亡くなった方のまま、相続人が複数いる、といった状況も、そのままご相談ください。',
  },
  {
    icon: '🚃',
    title: '遠方からでも',
    text: '鍵の郵送や、近くのご親族による立ち会いなど、現地に行けない方の進め方もご案内します。',
  },
];

const FAQ = [
  {q: '相談だけでも大丈夫ですか？', a: 'はい。売るかどうか決まっていなくても、状況の整理からお手伝いします。'},
  {q: '費用はかかりますか？', a: 'ご相談は無料です。査定や手続きに費用がかかる場合は、事前にご案内します。'},
  {q: '入力した内容はどう使われますか？', a: '担当者がご連絡の準備に使います。ご本人の同意なく第三者に渡すことはありません。'},
];

export function SiteInfo() {
  return (
    <>
      <section className="svc-section" id="features">
        <div className="svc-container">
          <h2 className="svc-h2">あきや相談室でできること</h2>
          <div className="svc-features">
            {FEATURES.map(f => (
              <div key={f.title} className="svc-feature">
                <span className="svc-feature-icon" aria-hidden>
                  {f.icon}
                </span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="svc-section svc-section-alt" id="faq">
        <div className="svc-container svc-narrow">
          <h2 className="svc-h2">よくある質問</h2>
          {FAQ.map(f => (
            <details key={f.q} className="svc-faq">
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="svc-footer">
      <div className="svc-container svc-footer-inner">
        <Logo />
        <p>
          「あきや相談室」は A2UI と Jev の素振りのために作った架空のサービスです。実在の会社・窓口ではなく、ご相談を受け付けることもありません。
        </p>
      </div>
    </footer>
  );
}
