// テストケースを流して、生成されたフォームを自動チェックする。
//
//   pnpm eval                 全ケースを1回ずつ
//   pnpm eval main short      指定したケースだけ
//   REPEAT=3 pnpm eval        各ケースを3回（生成はぶれるので、何回か流して傾向を見る）
//   CATALOG=basic pnpm eval   汎用部品だけのカタログで生成させる（省略時は専用部品ありの akiya）
//   ENGINE=jev pnpm eval      Gemini のかわりに Jev（型つきの判断＋テンプレート）で組み立てる。カタログは akiya 固定
//
// 結果は eval/results/<日時>/ に保存する:
//   summary.md     … ケースごとの合否の一覧
//   <id>-<n>.json  … AI が書いたもの（raw）、変換後のメッセージ、抜き出した項目、チェック結果
import {mkdir, writeFile} from 'node:fs/promises';
import {MODEL, runTurn, type CatalogKind} from '../agent.ts';
import {JEV_MODEL, runJevTurn} from '../jevAgent.ts';
import {cases} from './cases.ts';
import {runChecks} from './checks.ts';

const only = process.argv.slice(2);
const repeat = Number(process.env.REPEAT ?? 1);
const engine = process.env.ENGINE === 'jev' ? 'jev' : 'gemini';
const catalog = (engine === 'jev' ? 'akiya' : (process.env.CATALOG ?? 'akiya')) as CatalogKind;
const targets = only.length ? cases.filter(c => only.includes(c.id)) : cases;
if (targets.length === 0) {
  console.error(`ケースが見つかりません: ${only.join(', ')}（あるもの: ${cases.map(c => c.id).join(', ')}）`);
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = new URL(`./results/${stamp}-${engine === 'jev' ? 'jev' : catalog}/`, import.meta.url);
await mkdir(outDir, {recursive: true});

const lines: string[] = [`# 評価結果 ${stamp}`, '', `エンジン: ${engine} / モデル: ${engine === 'jev' ? JEV_MODEL : MODEL} / カタログ: ${catalog} / 各ケース ${repeat} 回`, ''];
let totalOk = 0;
let total = 0;
const times: number[] = [];

for (const c of targets) {
  lines.push(`## ${c.id}: ${c.title}`, '', `> ${c.consultation}`, '');
  for (let n = 1; n <= repeat; n++) {
    process.stdout.write(`${c.id} #${n} … `);
    try {
      const started = performance.now();
      const turn = engine === 'jev' ? await runJevTurn({consultation: c.consultation}) : await runTurn({consultation: c.consultation, catalog});
      const elapsedMs = Math.round(performance.now() - started);
      times.push(elapsedMs);
      const {fields, results} = runChecks(c, turn.messages);
      const used = [...new Set(fields.map(f => f.component))].join(', ');
      const ok = results.filter(r => r.ok).length;
      totalOk += ok;
      total += results.length;
      console.log(`${ok}/${results.length}  ${elapsedMs}ms`);

      lines.push(`### #${n}（${ok}/${results.length}、${elapsedMs}ms）`, '', `使われた入力部品: ${used}`, '', '| | チェック | 詳細 |', '|---|---|---|');
      for (const r of results) lines.push(`| ${r.ok ? '✅' : '❌'} | ${r.name} | ${r.detail.replace(/\|/g, '／')} |`);
      lines.push('', '<details><summary>生成された項目</summary>', '');
      for (const f of fields) lines.push(`- ${f.component}: ${f.text}`);
      lines.push('', '</details>', '');

      await writeFile(
        new URL(`${c.id}-${n}.json`, outDir),
        JSON.stringify({case: c, engine, catalog, elapsedMs, text: turn.text, raw: turn.raw, messages: turn.messages, fields, results}, null, 2),
      );
    } catch (e) {
      console.log('エラー');
      console.error(e);
      lines.push(`### #${n}（エラー）`, '', '```', String(e instanceof Error ? e.message : e), '```', '');
    }
  }
}

const avg = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;
const median = times.length ? [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)] : 0;
lines.splice(3, 0, `合計: ${totalOk}/${total} チェック通過 / 応答時間 平均 ${avg}ms・中央値 ${median}ms（${times.length} 回）`, '');
await writeFile(new URL('summary.md', outDir), lines.join('\n'));
console.log(`\n合計: ${totalOk}/${total}  応答時間 平均 ${avg}ms・中央値 ${median}ms\n結果: ${outDir.pathname}summary.md`);
