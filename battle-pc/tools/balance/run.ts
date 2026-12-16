/**
 * シミュレーションを1回動かして、バランス分析用データのフォルダへ記録する(開発用。製品のビルドには含まれない)。
 *
 * 使い方(battle-pc/ で):
 *   npm run balance:run -- --exp <実験ID> --cond <条件ID> --config <設定.json> [--ai b-guard] [--stage N|all] [--n 100] [--seed 1]
 *                          [--label 説明] [--note メモ] [--events] [--root C:/Projects/ginka-balance-data] [--allow-dirty]
 *
 * - 動かすのは共通エンジンのシミュレーター(tools/lab/sim.ts)だけ。LAB の写しや、エンジンを差し替えるフックは使わない。
 *   ルールを変えて試すときは、エンジンにスイッチ(設定の rules の項目)を足して、設定 JSON で切り替える(docs/BALANCE-WORKFLOW.md)。
 * - 保存先: <root>/experiments/<実験ID>/runs/<実行ID>/。実行ID は <実験ID>__<条件ID>__ai<AI>__<mode>__seed<シード>__n<試行数>。
 *   中身は sim.ts の出力(summary.json / config.json / trials.csv / chars.csv / rosters.csv、--events なら events.jsonl.gz)と、
 *   条件の記録 run.json。設定ファイルの写しも config.source.json として置く。
 * - すでにある実行ID には上書きしない(終了コード 2)。作業用フォルダで動かし、成功した時だけ正式な場所へ移す。
 * - エンジン・シミュレーター・AI に、コミットしていない変更があるときは記録しない(--allow-dirty で記録はできるが、run.json に残る)。
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const PC = path.resolve(here, '../..');
const args = process.argv.slice(2);
const arg = (k: string, d?: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const fail = (m: string, code = 1): never => { console.error(m); process.exit(code); };

const ROOT = path.resolve(arg('--root') ?? process.env.GINKA_BALANCE_DATA ?? 'C:/Projects/ginka-balance-data');
const exp = arg('--exp'), cond = arg('--cond'), config = arg('--config');
const ai = (arg('--ai', 'b-guard') as string).toLowerCase(), stage = arg('--stage'), n = Number(arg('--n', '100')), seed = Number(arg('--seed', '1'));
const ID = /^[a-z0-9][a-z0-9_-]*$/i;
if (!exp || !ID.test(exp)) fail('--exp <実験ID>(英数字・_・-)が必要です');
if (!cond || !ID.test(cond)) fail('--cond <条件ID>(英数字・_・-)が必要です');
if (!config || !fs.existsSync(config)) fail('--config <設定.json> が必要です(ファイルが見つかりません)');
if (!fs.existsSync(ROOT)) fail(`データのフォルダがありません: ${ROOT}(--root か環境変数 GINKA_BALANCE_DATA で指定)`);
if (!Number.isInteger(n) || n < 1 || !Number.isInteger(seed)) fail('--n は1以上の整数、--seed は整数');
if (stage !== undefined && stage !== 'all' && !/^\d+$/.test(stage)) fail('--stage は話の番号か all');

const mode = stage === undefined ? 'campaign' : stage === 'all' ? 'chapters' : `stage${stage}`;
const aiTag = ai.replace(/[^a-z0-9-]/g, '');
if (!aiTag) fail('--ai は名前(simple / b / b-growth / b-guard / b-human / claude)で指定します。記録にはファイルの AI は使えません');
const runId = `${exp}__${cond}__ai${aiTag}__${mode}__seed${seed}__n${n}`;
const expDir = path.join(ROOT, 'experiments', exp), dest = path.join(expDir, 'runs', runId);
if (fs.existsSync(dest)) fail(`中止: ${runId} はすでにあります(上書きしない)`, 2);

// ---------- 条件の記録に使う値 ----------
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const git = (...a: string[]) => execFileSync('git', a, { cwd: PC, encoding: 'utf8' }).trim();
const WATCH = ['src/engine', 'tools/lab/sim.ts', 'tools/lab/ai', 'tools/lab/compat', 'tools/lab/reference', 'tools/balance'];
const dirty = git('status', '--porcelain', '--', ...WATCH);
if (dirty && !args.includes('--allow-dirty')) fail(`中止: エンジン・シミュレーター・AI にコミットしていない変更があります(--allow-dirty で記録はできます)\n${dirty}`);
// 改行コードを LF にそろえてから計る(Windows の作業コピーは CRLF になることがあり、OS で値が変わらないように)
const textSha = (f: string) => sha(fs.readFileSync(f).toString('latin1').replace(/\r\n/g, '\n'));
function treeSha(dir: string): string { // フォルダの中身(相対パスと中身)のハッシュ値
  const files: string[] = [];
  const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else files.push(p); } };
  walk(dir); files.sort();
  return sha(files.map((f) => `${path.relative(dir, f).replaceAll('\\', '/')}\0${textSha(f)}`).join('\n'));
}
const AI_FILES: Record<string, string[]> = {
  simple: ['tools/lab/ai/simple.ts'], a: ['tools/lab/ai/simple.ts'],
  b: ['tools/lab/reference/lab-v0.2.0-aiB/tools/ai/ai_b.js'],
  'b-growth': ['tools/lab/reference/lab-v0.2.0-aiB/tools/ai/ai_b.js', 'tools/balance/ai/ai_b_growth.cjs'],
  'b-guard': ['tools/lab/reference/lab-v0.2.0-aiB/tools/ai/ai_b.js', 'tools/balance/ai/ai_b_guard.cjs'],
  'b-human': ['tools/lab/reference/lab-v0.2.0-aiB/tools/ai/ai_b.js', 'tools/balance/ai/ai_b_growth.cjs', 'tools/balance/ai/ai_b_guard.cjs', 'tools/balance/ai/ai_b_human.cjs'],
  claude: ['tools/lab/reference/lab-v0.2.0/tools/ai/ai_claude.js'],
};
if (!AI_FILES[ai]) fail(`不明な AI: ${ai}(${Object.keys(AI_FILES).join(' / ')})`);
const aiEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('GINKA_AI_')));

// ---------- 実行 ----------
const staging = path.join(expDir, 'runs', `.staging-${runId}`);
fs.rmSync(staging, { recursive: true, force: true }); fs.mkdirSync(staging, { recursive: true });
const simArgs = ['--config', path.resolve(config), '--ai', ai, '--n', String(n), '--seed', String(seed), '--out', staging, ...(stage ? ['--stage', stage] : []), ...(args.includes('--events') ? ['--events'] : [])];
const t0 = Date.now();
const r = spawnSync(process.execPath, ['--import', 'tsx', path.join(PC, 'tools/lab/sim.ts'), ...simArgs], { cwd: PC, encoding: 'utf8', maxBuffer: 1 << 28 });
if (r.status !== 0) { fs.rmSync(staging, { recursive: true, force: true }); fail(`シミュレーションが失敗しました(終了コード ${r.status})\n${(r.stderr || '').slice(0, 2000)}`); }
const summary = JSON.parse(fs.readFileSync(path.join(staging, 'summary.json'), 'utf8'));
fs.copyFileSync(config, path.join(staging, 'config.source.json'));

const run = {
  run_id: runId, experiment: exp, condition: cond, label: arg('--label') ?? null, note: arg('--note') ?? null,
  source: 'experiment', generated_at: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 100) / 10,
  mode: summary.mode, stage: summary.stage, trials: n, seed,
  ai: { name: ai, id_in_summary: summary.ai, name_in_summary: summary.aiName, env: aiEnv, implementation_sha256: Object.fromEntries(AI_FILES[ai].map((f) => [f, textSha(path.join(PC, f))])) },
  config: { file: path.relative(PC, path.resolve(config)).replaceAll('\\', '/'), file_sha256: textSha(config), content_sha256: textSha(path.join(staging, 'config.json')), preset: summary.preset, basedOn: summary.basedOn },
  engine: {
    name: 'common-engine(battle-pc/src/engine)', commit: git('rev-parse', 'HEAD'), uncommitted_changes: dirty ? dirty.split('\n') : [],
    code_sha256: treeSha(path.join(PC, 'src/engine')), simulator_sha256: textSha(path.join(PC, 'tools/lab/sim.ts')), node: process.version,
  },
  playtime: fs.existsSync(path.join(staging, 'playtime.json')) ? (({ params, campaign, stages }) => ({ params, campaign, stages }))(JSON.parse(fs.readFileSync(path.join(staging, 'playtime.json'), 'utf8'))) : null,
  result: { clearRate: summary.campaign?.clearRate ?? null, perfectClearRate: summary.campaign?.perfectClearRate ?? null, stages: summary.stages.map((s: { stage: number; winRate: number; perfectWinRate: number }) => ({ stage: s.stage, winRate: s.winRate, perfectWinRate: s.perfectWinRate })) },
  command: ['npm run balance:run --', ...args],
};
fs.writeFileSync(path.join(staging, 'run.json'), JSON.stringify(run, null, 2) + '\n');
if (fs.existsSync(dest)) { fs.rmSync(staging, { recursive: true, force: true }); fail(`中止: ${runId} はすでにあります(上書きしない)`, 2); }
fs.renameSync(staging, dest);
console.log(`記録しました: ${path.relative(ROOT, dest)}(${run.seconds}s)`);
if (run.result.clearRate !== null) console.log(`通し攻略率 ${run.result.clearRate}%`);
console.log(run.result.stages.map((s: { stage: number; winRate: number; perfectWinRate: number }) => `第${s.stage}話 ${s.winRate}%/${s.perfectWinRate}%`).join('  '));
