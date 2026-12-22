import {useEffect, useState} from 'react';
import {Stage2Compare} from './stages/Stage2Compare';
import {EvalViewer} from './stages/EvalViewer';
import {ServicePage} from './service/ServicePage';
import {StaffPage} from './service/StaffPage';
import {DemoBanner, SiteFooter, SiteHeader, SiteInfo} from './service/Site';

// 画面は3つ。URL の # で切り替える。
//   （なし）… 相談者が見るサービス画面（AI がフォームを組み立てる）
//   #staff … 担当者が見る画面（送信された相談を読む）
//   #dev    … 開発用: 段階1〜2 の手書き JSON の見比べと、評価結果のビューア
function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return hash;
}

export default function App() {
  const hash = useHash();
  if (hash === '#dev') return <DevPage />;
  if (hash === '#staff') return <StaffPage />;
  return (
    <div className="svc">
      <DemoBanner />
      <SiteHeader />
      <main>
        <ServicePage />
        <SiteInfo />
      </main>
      <SiteFooter />
    </div>
  );
}

function DevPage() {
  const [tab, setTab] = useState<'stage2' | 'eval'>('stage2');
  return (
    <main className="page">
      <p>
        <a href="#">← サービス画面に戻る</a>
      </p>
      <h1>開発用（A2UI 素振り）</h1>
      <nav className="tabs">
        <button className={tab === 'stage2' ? 'active' : ''} onClick={() => setTab('stage2')}>
          段階1〜2: 手書きJSONを見比べる
        </button>
        {/* 評価結果は手元にしかないので、公開したページでは出さない */}
        {import.meta.env.DEV && (
          <button className={tab === 'eval' ? 'active' : ''} onClick={() => setTab('eval')}>
            評価結果を見る
          </button>
        )}
      </nav>
      {tab === 'stage2' && <Stage2Compare />}
      {tab === 'eval' && <EvalViewer />}
    </main>
  );
}
