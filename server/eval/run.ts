// テストケースを流して、生成されたフォームを自動チェックする。
//
//   pnpm eval                 全ケースを1回ずつ
//   pnpm eval main short      指定したケースだけ
//   REPEAT=3 pnpm eval        各ケースを3回（生成はぶれるので、何回か流して傾向を見る）
//   CATALOG=basic pnpm eval   汎用部品だけのカタログで生成させる（省略時は専用部品ありの akiya）
//
// 結果は eval/results/<日時>/ に保存する:
//   summary.md     … ケースごとの合否の一覧
//   <id>-<n>.json  … AI が書いたもの（raw）、変換後のメッセージ、抜き出した項目、チェック結果
import {mkdir, writeFile} from 'node:fs/promises';
import {MODEL, runTurn, type CatalogKind} from '../agent.ts';
import {cases} from './cases.ts';
import {runChecks} from './checks.ts';

const only = process.argv.slice(2);
const repeat = Number(process.env.REPEAT ?? 1);
const catalog = (process.env.CATALOG ?? 'akiya') as CatalogKind;
const targets = only.length ? cases.filter(c => only.includes(c.id)) : cases;
if (targets.length === 0) {
  console.error(`ケースが見つかりません: ${only.join(', ')}（あるもの: ${cases.map(c => c.id).join(', ')}）`);
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = new URL(`./results/${stamp}-${catalog}/`, import.meta.url);
await mkdir(outDir, {recursive: true});

const lines: string[] = [`# 評価結果 ${stamp}`, '', `モデル: ${MODEL} / カタログ: ${catalog} / 各ケース ${repeat} 回`, ''];
let totalOk = 0;
let total = 0;

for (const c of targets) {
  lines.push(`## ${c.id}: ${c.title}`, '', `> ${c.consultation}`, '');
  for (let n = 1; n <= repeat; n++) {
    process.stdout.write(`${c.id} #${n} … `);
    try {
      const turn = await runTurn({consultation: c.consultation, catalog});
      const {fields, results} = runChecks(c, turn.messages);
      const used = [...new Set(fields.map(f => f.component))].join(', ');
      const ok = results.filter(r => r.ok).length;
      totalOk += ok;
      total += results.length;
      console.log(`${ok}/${results.length}`);

      lines.push(`### #${n}（${ok}/${results.length}）`, '', `使われた入力部品: ${used}`, '', '| | チェック | 詳細 |', '|---|---|---|');
      for (const r of results) lines.push(`| ${r.ok ? '✅' : '❌'} | ${r.name} | ${r.detail.replace(/\|/g, '／')} |`);
      lines.push('', '<details><summary>生成された項目</summary>', '');
      for (const f of fields) lines.push(`- ${f.component}: ${f.text}`);
      lines.push('', '</details>', '');

      await writeFile(
        new URL(`${c.id}-${n}.json`, outDir),
        JSON.stringify({case: c, catalog, text: turn.text, raw: turn.raw, messages: turn.messages, fields, results}, null, 2),
      );
    } catch (e) {
      console.log('エラー');
      console.error(e);
      lines.push(`### #${n}（エラー）`, '', '```', String(e instanceof Error ? e.message : e), '```', '');
    }
  }
}

lines.splice(3, 0, `合計: ${totalOk}/${total} チェック通過`, '');
await writeFile(new URL('summary.md', outDir), lines.join('\n'));
console.log(`\n合計: ${totalOk}/${total}\n結果: ${outDir.pathname}summary.md`);
