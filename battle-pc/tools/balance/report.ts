/**
 * 記録したシミュレーション(tools/balance/run.ts の実行)の一覧と、比較の表を出す(開発用)。
 *
 * 使い方(battle-pc/ で):
 *   npm run balance:report -- --list [--exp <実験ID>]                 記録の一覧
 *   npm run balance:report -- <実行ID|フォルダ> <実行ID|フォルダ> ...   話ごとの比較(Markdown)。最初の実行を基準に差も出す
 *        [--out 表.md] [--root C:/Projects/ginka-balance-data]
 *
 * 比べる値: 勝率・全員生存の勝率・勝利時の平均ターン・味方の平均Lv(開始→勝利時の終了)。通しなら通し攻略率も。
 * AI・モード(通し/章別)・シード・試行数が違う実行を並べたときは、表の上に注意を出す(AI が違う結果は比べない決まり)。
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const arg = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const ROOT = path.resolve(arg('--root') ?? process.env.GINKA_BALANCE_DATA ?? 'C:/Projects/ginka-balance-data');
const fail = (m: string): never => { console.error(m); process.exit(1); };

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Found { dir: string; run: any }
function allRuns(exp?: string): Found[] {
  const base = path.join(ROOT, 'experiments'), out: Found[] = [];
  if (!fs.existsSync(base)) return out;
  for (const e of fs.readdirSync(base)) {
    if (exp && e !== exp) continue;
    const runs = path.join(base, e, 'runs'); if (!fs.existsSync(runs)) continue;
    for (const r of fs.readdirSync(runs)) {
      const f = path.join(runs, r, 'run.json');
      if (!r.startsWith('.') && fs.existsSync(f)) out.push({ dir: path.join(runs, r), run: JSON.parse(fs.readFileSync(f, 'utf8')) });
    }
  }
  return out.sort((a, b) => String(a.run.generated_at).localeCompare(String(b.run.generated_at)));
}

if (args.includes('--list')) {
  const runs = allRuns(arg('--exp'));
  console.log('| 実行ID | 日時 | モード | AI | 試行 | シード | 通し攻略率 | エンジン | 条件の説明 |');
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const { run: r } of runs) {
    const ai = typeof r.ai === 'string' ? r.ai : r.ai?.name;
    const eng = r.engine?.commit ? r.engine.commit.slice(0, 7) + ((r.engine.uncommitted_changes?.length || r.engine.uncommitted_changes_in_engine_or_tools) ? '*' : '') : '';
    console.log(`| ${r.run_id} | ${String(r.generated_at ?? '').slice(0, 16)} | ${r.mode ?? ''} | ${ai ?? ''} | ${r.trials ?? ''} | ${r.seed ?? ''} | ${r.result?.clearRate ?? ''} | ${eng} | ${r.label ?? r.condition?.label ?? ''} |`);
  }
  console.log(`\n${runs.length} 件(${path.join(ROOT, 'experiments')})。エンジン欄の * は、コミットしていない変更があった実行`);
  process.exit(0);
}

const refs = args.filter((a, i) => !a.startsWith('--') && !['--out', '--root', '--exp'].includes(args[i - 1]));
if (!refs.length) fail('比べる実行ID(またはフォルダ)を1つ以上指定してください。一覧は --list');
const index = allRuns();
const picked = refs.map((ref) => {
  const dir = fs.existsSync(path.join(ref, 'summary.json')) ? path.resolve(ref) : index.find((x) => x.run.run_id === ref)?.dir;
  if (!dir) fail(`見つかりません: ${ref}`);
  const runFile = path.join(dir!, 'run.json');
  return { name: fs.existsSync(runFile) ? JSON.parse(fs.readFileSync(runFile, 'utf8')).run_id as string : path.basename(dir!), summary: JSON.parse(fs.readFileSync(path.join(dir!, 'summary.json'), 'utf8')) };
});

const lines: string[] = [];
const same = (f: (s: any) => unknown) => new Set(picked.map((p) => JSON.stringify(f(p.summary)))).size === 1;
const warn: string[] = [];
if (!same((s) => s.ai)) warn.push('AI が違う実行が混ざっています。AI を変えると難易度の数値が大きく変わるので、この表は参考です');
if (!same((s) => s.mode)) warn.push('モード(通し / 章別)が違う実行が混ざっています');
if (!same((s) => s.seed) || !same((s) => s.trials)) warn.push('シードか試行数が違います(偶然のばらつきの大きさが違う)');
lines.push('# シミュレーション結果の比較', '');
picked.forEach((p, i) => lines.push(`${i + 1}. \`${p.name}\` — AI ${p.summary.aiName}、${p.summary.mode}、${p.summary.trials} 試行、シード ${p.summary.seed}、設定 ${p.summary.configFile ?? p.summary.preset}`));
lines.push('');
for (const w of warn) lines.push(`> 注意: ${w}`);
if (warn.length) lines.push('');

const camp = picked.filter((p) => p.summary.campaign);
if (camp.length) {
  lines.push('| 通し | ' + picked.map((_, i) => `#${i + 1}`).join(' | ') + ' |', '| --- |' + ' --- |'.repeat(picked.length));
  lines.push('| 通し攻略率 | ' + picked.map((p) => (p.summary.campaign ? `${p.summary.campaign.clearRate}%` : '-')).join(' | ') + ' |');
  lines.push('| 全章無撤退 | ' + picked.map((p) => (p.summary.campaign ? `${p.summary.campaign.perfectClearRate}%` : '-')).join(' | ') + ' |', '');
}
const avgLv = (st: any, k: 'lvStart' | 'lvEndOnWin') => { const v = Object.values(st.chars).map((c: any) => c[k]).filter((x: unknown) => typeof x === 'number') as number[]; return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : '-'; };
const delta = (v: number, b: number | undefined, unit = '') => (b === undefined || picked.length < 2 ? '' : ` (${v - b >= 0 ? '+' : ''}${(Math.round((v - b) * 10) / 10)}${unit})`);
const NS = Math.max(...picked.map((p) => Math.max(0, ...p.summary.stages.map((s: any) => s.stage))));
const head = ['話', ...picked.flatMap((_, i) => [`#${i + 1} 勝率`, `#${i + 1} 全員生存`, `#${i + 1} ターン`, `#${i + 1} 平均Lv`])];
lines.push('| ' + head.join(' | ') + ' |', '|' + ' --- |'.repeat(head.length));
for (let n = 1; n <= NS; n++) {
  const holder = picked.find((p) => p.summary.stages.some((s: any) => s.stage === n)); if (!holder) continue;
  const base = picked[0].summary.stages.find((s: any) => s.stage === n);
  const cells = picked.flatMap((p, i) => {
    const s = p.summary.stages.find((x: any) => x.stage === n);
    if (!s) return ['-', '-', '-', '-'];
    const b = i === 0 ? undefined : base;
    return [`${s.winRate}%${delta(s.winRate, b?.winRate)}`, `${s.perfectWinRate}%${delta(s.perfectWinRate, b?.perfectWinRate)}`, `${s.avgTurnsOnWin}${delta(s.avgTurnsOnWin, b?.avgTurnsOnWin)}`, `${avgLv(s, 'lvStart')}→${avgLv(s, 'lvEndOnWin')}`];
  });
  const title = holder.summary.stages.find((s: any) => s.stage === n).title;
  lines.push(`| ${n} ${title} | ${cells.join(' | ')} |`);
}
lines.push('', '勝率は、その話に到達した試行のうち勝った割合(通しでは話が進むほど到達数が減る)。括弧は #1 との差。平均Lv は出撃した味方の平均(開始→勝利時の終了)。');
const text = lines.join('\n') + '\n';
const out = arg('--out');
if (out) { fs.writeFileSync(out, text); console.log(`書き出しました: ${out}`); } else process.stdout.write(text);
