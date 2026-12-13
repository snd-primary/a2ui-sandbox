import {useState} from 'react';
import {Stage2Compare} from './stages/Stage2Compare';
import {Stage3Agent} from './stages/Stage3Agent';
import {EvalViewer} from './stages/EvalViewer';

export default function App() {
  const [stage, setStage] = useState<2 | 3 | 'eval'>(3);
  return (
    <main className="page">
      <h1>空き家の相談受付（A2UI 素振り）</h1>
      <nav className="tabs">
        <button className={stage === 2 ? 'active' : ''} onClick={() => setStage(2)}>
          段階1〜2: 手書きJSONを見比べる
        </button>
        <button className={stage === 3 ? 'active' : ''} onClick={() => setStage(3)}>
          段階3: AIにつなぐ
        </button>
        <button className={stage === 'eval' ? 'active' : ''} onClick={() => setStage('eval')}>
          評価結果を見る
        </button>
      </nav>
      {stage === 2 && <Stage2Compare />}
      {stage === 3 && <Stage3Agent />}
      {stage === 'eval' && <EvalViewer />}
    </main>
  );
}
