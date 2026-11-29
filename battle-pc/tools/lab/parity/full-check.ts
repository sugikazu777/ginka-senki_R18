/**
 * LAB 原本との一致検査(全量)。原本のツールと味方AIを書き換えずに、共通エンジンの上で動かして確かめる(検証専用)。
 *
 * 使い方(battle-pc/ で):
 *   node --import tsx tools/lab/parity/full-check.ts            A + B + C(共通比較 50試行)
 *   node --import tsx tools/lab/parity/full-check.ts --quick    A + B + C(2試行だけ)
 *   node --import tsx tools/lab/parity/full-check.ts --extra    A + B + C + 追加検証 200試行
 *   --jobs N        並列数(既定: 論理コア数 − 2、最大 12)
 *   --report FILE   結果を Markdown で書き出す
 *
 * A. 原本の公式テスト tools/test.js が、共通エンジンの上で全件成功する
 * B. 原本のシミュレータ tools/sim.js(Fable 版の簡易AI)の出力が、原本と共通エンジンでバイト単位に一致する
 *    (summary.json / config.json / trials.csv / chars.csv、および 1試行ぶんの全戦闘ログ)
 * C. 原本の tools/sim_claude.js(AI-Claude)を共通エンジンの上で動かした結果が、
 *    LAB 原本で実施した評価の記録(reference/expected/ai-claude)と一致する(思考時間の列だけは比べない)
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const REF = path.resolve(here, '../reference/lab-v0.2.0');
const EXPECT = path.resolve(here, '../reference/expected/ai-claude');
const HOOK = pathToFileURL(path.resolve(here, '../compat/hook.ts')).href;
const argv = process.argv.slice(2);
const flag = (n: string) => argv.includes(n);
const val = (n: string) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const JOBS = Number(val('--jobs')) || Math.max(1, Math.min(12, os.cpus().length - 2));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ginka-parity-'));
const lines: string[] = [];
const say = (s: string) => { console.log(s); lines.push(s); };
let failed = 0;
const check = (ok: boolean, what: string, detail = '') => { if (!ok) failed++; say(`- ${ok ? 'OK' : '**NG**'} ${what}${detail ? ' — ' + detail : ''}`); };

/** 原本のツールを実行する。onPort=true なら共通エンジン(互換層)の上、false なら原本の戦闘コードで動かす */
function run(tool: string, args: string[], onPort: boolean): Promise<{ code: number; out: string }> {
  const env = { ...process.env, NODE_OPTIONS: onPort ? `--import tsx --import ${HOOK}` : '' };
  return new Promise((resolve) => execFile(process.execPath, [path.join(REF, 'tools', tool), ...args], { env, maxBuffer: 1 << 28, cwd: path.resolve(here, '../../..') }, (err, stdout, stderr) => resolve({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, out: String(stdout) + String(stderr) })));
}
async function pool<T>(items: T[], n: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}
const read = (f: string) => fs.readFileSync(f, 'utf8');
const stripDates = (s: string) => s.replace(/"(exportedAt|startedAt)":"[^"]*"/g, '');

const t0 = Date.now();
say(`# LAB 原本との一致検査(${new Date().toLocaleDateString('sv-SE')}、Node.js ${process.version}、並列 ${JOBS})`);
say('');

// ---------- A ----------
say('## A. 原本の公式テスト(tools/test.js)を共通エンジンの上で実行');
{
  const r = await run('test.js', [], true);
  const m = r.out.match(/(\d+) 件成功 \/ (\d+) 件失敗/);
  check(r.code === 0 && !!m && m[2] === '0', '公式テスト', m ? m[0] : r.out.slice(-300));
  const o = await run('test.js', [], false);
  const mo = o.out.match(/(\d+) 件成功 \/ (\d+) 件失敗/);
  check(!!m && !!mo && m[1] === mo[1], '成功件数が原本での実行と同じ', mo ? `原本 ${mo[0]}` : '');
}
say('');

// ---------- B ----------
say('## B. 原本のシミュレータ(tools/sim.js、Fable 版の簡易AI)の出力比較');
{
  const v3 = path.join(REF, 'configs/ginka_patch_v3_fable_020.json'), v5 = path.join(REF, 'configs/ginka_patch_v5_challenge.json');
  const n = flag('--quick') ? '10' : '100';
  const sets: string[][] = [
    ['--config', v3, '--n', n, '--seed', '307'], ['--config', v3, '--n', n, '--seed', '619'],
    ['--config', v5, '--n', n, '--seed', '307'], ['--config', v5, '--n', n, '--seed', '619'],
    ['--preset', 'orig_fable', '--n', n, '--seed', '5'], ['--preset', 'ginka_base', '--n', n, '--seed', '11'], ['--preset', 'ginka_patch_v1', '--n', n, '--seed', '12'],
    ...[1, 2, 3, 4, 5, 6].map((s) => ['--config', v3, '--stage', String(s), '--n', n, '--seed', '4']),
    ...[3, 6].map((s) => ['--config', v5, '--stage', String(s), '--n', n, '--seed', '8']),
    ['--preset', 'ginka_base', '--set', 'rules.growth=random', '--set', 'rules.triangle=false', '--set', 'chars.mina.range=[2,3]', '--n', n, '--seed', '21'],
  ];
  let battles = 0;
  await pool(sets.map((a, i) => ({ a, i })), JOBS, async ({ a, i }) => {
    const dp = path.join(tmp, `b${i}_port`), dr = path.join(tmp, `b${i}_ref`);
    const [p, r] = await Promise.all([run('sim.js', [...a, '--out', dp, '--review', '1'], true), run('sim.js', [...a, '--out', dr, '--review', '1'], false)]);
    const bad: string[] = [];
    if (p.code || r.code) bad.push('実行に失敗');
    else {
      for (const f of ['summary.json', 'config.json', 'trials.csv', 'chars.csv']) if (read(path.join(dp, f)) !== read(path.join(dr, f))) bad.push(f);
      if (stripDates(read(path.join(dp, 'review_trial1.json'))) !== stripDates(read(path.join(dr, 'review_trial1.json')))) bad.push('review_trial1.json(全戦闘ログ)');
      battles += read(path.join(dr, 'trials.csv')).trim().split('\n').length - 1;
    }
    const label = a.map((x) => (x.endsWith('.json') ? path.basename(x) : x)).join(' ');
    check(!bad.length, label, bad.length ? '違い: ' + bad.join(', ') : '');
  });
  say(`- 比べた戦闘数: ${battles}`);
}
say('');

// ---------- C ----------
say('## C. AI-Claude(tools/sim_claude.js、原本のまま)を共通エンジンの上で動かし、LAB での評価記録と比較');
{
  const v3 = path.join(REF, 'configs/ginka_patch_v3_fable_020.json'), v5 = path.join(REF, 'configs/ginka_patch_v5_challenge.json');
  let conds: { dir: string; cfg: string; seed: number; n: number }[] = [
    { dir: 'v3_seed307', cfg: v3, seed: 307, n: 15 }, { dir: 'v3_seed619', cfg: v3, seed: 619, n: 10 },
    { dir: 'v5B_seed307', cfg: v5, seed: 307, n: 15 }, { dir: 'v5B_seed619', cfg: v5, seed: 619, n: 10 },
  ];
  if (flag('--extra')) conds.push({ dir: 'extra_v3_seed20261130', cfg: v3, seed: 20261130, n: 100 }, { dir: 'extra_v5B_seed20261130', cfg: v5, seed: 20261130, n: 100 });
  if (flag('--quick')) conds = [{ dir: 'v3_seed307', cfg: v3, seed: 307, n: 1 }, { dir: 'v5B_seed619', cfg: v5, seed: 619, n: 1 }];
  const CHUNK = 5;
  const jobs: { c: typeof conds[number]; from: number; n: number }[] = [];
  for (const c of conds) for (let f = 0; f < c.n; f += CHUNK) jobs.push({ c, from: f, n: Math.min(CHUNK, c.n - f) });
  const stat: Record<string, { trials: number; battles: number; bad: string[] }> = {};
  for (const c of conds) stat[c.dir] = { trials: 0, battles: 0, bad: [] };
  // 思考時間(think_ms)は実行のたびに変わるので比べない
  const rows = (file: string, from: number, n: number, dropThink: boolean) => {
    const [head, ...body] = read(file).trim().split(/\r?\n/), cols = head.split(','), ti = cols.indexOf('think_ms');
    return body.filter((l) => { const t = Number(l.split(',')[0]); return t >= from && t < from + n; }).map((l) => (dropThink && ti >= 0 ? l.split(',').filter((_, i) => i !== ti).join(',') : l));
  };
  await pool(jobs, JOBS, async (j) => {
    const out = path.join(tmp, `c_${j.c.dir}_${j.from}`);
    const r = await run('sim_claude.js', ['--config', j.c.cfg, '--n', String(j.n), '--seed', String(j.c.seed), '--from', String(j.from), '--out', out, '--quiet'], true);
    const s = stat[j.c.dir];
    if (r.code) { s.bad.push(`試行 ${j.from}〜: 実行に失敗 ${r.out.slice(-200)}`); return; }
    for (const f of ['trials.csv', 'chars.csv', 'rosters.csv']) {
      const got = rows(path.join(out, f), j.from, j.n, f === 'trials.csv'), exp = rows(path.join(EXPECT, j.c.dir, f), j.from, j.n, f === 'trials.csv');
      if (got.join('\n') !== exp.join('\n')) { const k = got.findIndex((l, i) => l !== exp[i]); s.bad.push(`${f} 試行 ${j.from}〜${j.from + j.n - 1}: ${k < 0 ? '行数が違う' : `「${exp[k]}」→「${got[k]}」`}`); }
      if (f === 'trials.csv') s.battles += got.length;
    }
    s.trials += j.n;
  });
  for (const c of conds) { const s = stat[c.dir]; check(!s.bad.length && s.trials === c.n, `${c.dir}: ${s.trials} 試行・${s.battles} 戦闘(勝敗・ターン数・撃破数・探索回数・キャラ別の行動と経験値・引き継ぎ前後の Lv/EXP/能力値/HP)`, s.bad.slice(0, 3).join(' / ')); }
}
say('');
say(failed ? `**一致しない項目が ${failed} 件あります**` : '**すべて一致**');
say(`所要時間 ${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
const rep = val('--report'); if (rep) fs.writeFileSync(rep, lines.join('\n') + '\n');
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
