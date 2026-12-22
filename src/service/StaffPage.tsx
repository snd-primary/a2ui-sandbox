import {useEffect, useState} from 'react';
import {DemoBanner} from './Site';
import './service.css';
import './staff.css';

// 担当者に届く画面。送信された相談を、元の文章と回答を並べて読む。
// 相談者のフォームと違って、担当者が見たい並びはいつも同じなので、ここは A2UI を使わない普通の React の画面。

// サーバーが返す形（server/submissions.ts の Submission と同じ）
type Answer = {label: string; values: string[]; unchanged: boolean};
type Submission = {id: string; engine: string; receivedAt: string; consultation: string; answers: Answer[]};

// docs/scenario.md の「4. 担当者が抱えている課題」の3つを軸に、回答を振り分ける。
// 項目はフォームごとに違うので、質問のラベルの言葉で粗く分ける。上から順に最初に当たったところに入る。
const GROUPS: {title: string; pattern: RegExp; core?: boolean}[] = [
  {title: '連絡先', pattern: /メール|電話|連絡|お名前|氏名/},
  {title: '権利関係', pattern: /名義|登記|相続|共有|所有者|関係|意向|ローン/, core: true},
  {title: '進め方・ご都合', pattern: /鍵|立ち会|立会|現地|時期|いつ|頻度|進め方|方針|希望|家賃|条件|お住まい/, core: true},
  {title: '物件の状態', pattern: /所在地|住所|物件|建物|状態|傷み|雨漏|家財|荷物|残置|庭|近隣|近所|苦情|築|間取/, core: true},
];
const ORDER = ['権利関係', '物件の状態', '進め方・ご都合', 'その他', '連絡先'];

function groupAnswers(answers: Answer[]) {
  const titleOf = (a: Answer) => GROUPS.find(g => g.pattern.test(a.label))?.title ?? 'その他';
  return ORDER.map(title => ({
    title,
    core: GROUPS.some(g => g.title === title && g.core),
    answers: answers.filter(a => titleOf(a) === title),
  })).filter(g => g.core || g.answers.length > 0);
}

const time = (iso: string) =>
  new Date(iso).toLocaleString('ja-JP', {month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'});

export function StaffPage() {
  const [list, setList] = useState<Submission[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const res = await fetch('/api/submissions');
      if (!res.ok) throw new Error(res.statusText);
      setList(await res.json());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  // 開いたときと、別のタブで送信して戻ってきたときに読み直す
  useEffect(() => {
    void load();
    const onFocus = () => void load();
    addEventListener('focus', onFocus);
    return () => removeEventListener('focus', onFocus);
  }, []);

  const selected = list?.find(s => s.id === selectedId) ?? list?.[0];

  return (
    <div className="svc staff">
      <DemoBanner />
      <header className="staff-header">
        <h1>届いた相談</h1>
        <button type="button" onClick={() => void load()}>
          再読み込み
        </button>
        <a href="#">相談者の画面へ</a>
      </header>
      {error && <p className="svc-error">相談を読み込めませんでした。サーバーが動いているか確認してください。（{error}）</p>}
      {list?.length === 0 && (
        <p className="staff-empty">まだ相談は届いていません。相談者の画面でフォームを送信すると、ここに表示されます。</p>
      )}
      {list && selected && (
        <div className="staff-body">
          <nav className="staff-list" aria-label="相談の一覧">
            {list.map(s => (
              <button key={s.id} type="button" aria-current={s === selected} onClick={() => setSelectedId(s.id)}>
                <span className="staff-list-time">{time(s.receivedAt)}</span>
                <span className="staff-list-text">{s.consultation}</span>
              </button>
            ))}
          </nav>
          <Detail key={selected.id} submission={selected} />
        </div>
      )}
    </div>
  );
}

function Detail({submission}: {submission: Submission}) {
  const {answers} = submission;
  // 任意の自由記入は、空でも聞き直す必要はないので外す
  const missing = answers.filter(a => a.values.length === 0 && !a.label.includes('任意'));
  return (
    <main className="staff-detail">
      <section>
        <h2>相談文</h2>
        <p className="staff-consultation">{submission.consultation}</p>
      </section>

      {groupAnswers(answers).map(g => (
        <section key={g.title}>
          <h2>{g.title}</h2>
          {g.answers.length === 0 ? (
            <p className="staff-none">このフォームには、当てはまる質問がありませんでした。</p>
          ) : (
            <dl>
              {g.answers.map((a, i) => (
                <div key={i} className={a.values.length ? undefined : 'staff-missing'}>
                  <dt>{a.label}</dt>
                  <dd>
                    {a.values.length ? a.values.join('、') : '未回答'}
                    {a.unchanged && <span className="staff-unchanged">最初から入っていた内容のまま</span>}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      ))}

      <section>
        <h2>次の連絡で確認すること</h2>
        {missing.length === 0 ? (
          <p className="staff-none">聞き直しが必要な未回答の項目はありません。</p>
        ) : (
          <ul>
            {missing.map((a, i) => (
              <li key={i}>{a.label}</li>
            ))}
          </ul>
        )}
      </section>
      <p className="staff-meta">
        {time(submission.receivedAt)} 受付 ・ フォームの生成: {submission.engine === 'jev' ? 'Jev' : 'Gemini'}
      </p>
    </main>
  );
}
