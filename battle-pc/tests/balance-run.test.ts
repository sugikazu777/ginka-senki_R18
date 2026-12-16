/**
 * シミュレーションの入口の一本化(tools/lab/sim.ts)と、記録・比較の道具(tools/balance/run.ts / report.ts)の検査。
 *
 *  - 共通エンジンの AI-B(--ai b)が、LAB の tools/sim.js --ai B と同じ結果を出す(全15話の設定 ginka_v8)
 *  - --stage all は、全話を1話ずつ章別で試行し、--stage N と同じ結果になる
 *  - --events のイベントログが、つじつまの検査を通る
 *  - run.ts が実行を記録し、同じ実行IDには上書きしない。report.ts が一覧と比較の表を出す
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { checkEvents, type EventRow } from '../tools/balance/events.ts';
import { legacyComparable } from '../tools/lab/parity/harness.ts';

const PC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LAB = path.resolve(PC, '../lab/ginka-slg-lab-v0.3.0');
const V8 = path.join(LAB, 'configs/ginka_patch_v8.json');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ginka-balance-run-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

function node(argv: string[], cwd = PC) {
  const r = spawnSync(process.execPath, argv, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const sim = (...a: string[]) => { const r = node(['--import', 'tsx', 'tools/lab/sim.ts', ...a]); assert.equal(r.code, 0, r.err); return r; };
const read = (d: string, f: string) => fs.readFileSync(path.join(d, f), 'utf8');

test('lab:sim --ai b は LAB の tools/sim.js --ai B と同じ結果(ginka_v8・全15話の通し)', () => {
  const pc = path.join(tmp, 'pc'), lab = path.join(tmp, 'lab');
  // 凍結した LAB のコードは大盾の新しい設定を知らないので、外した v8 で比べる
  const v8 = path.join(tmp, 'v8-legacy.json');
  fs.writeFileSync(v8, JSON.stringify(legacyComparable(JSON.parse(fs.readFileSync(V8, 'utf8')))));
  sim('--config', v8, '--ai', 'b', '--n', '2', '--seed', '11', '--out', pc, '--events');
  const r = node(['tools/sim.js', '--config', v8, '--ai', 'B', '--n', '2', '--seed', '11', '--out', lab], LAB);
  assert.equal(r.code, 0, r.err);
  assert.equal(read(pc, 'trials.csv'), read(lab, 'trials.csv'));
  // chars.csv は、LAB の列(先頭の23列)のあとに共通エンジンの列が続く。LAB の列はすべて同じ
  const lead = (s: string) => s.trim().split('\n').map((l) => l.split(',').slice(0, 23).join(','));
  assert.deepEqual(lead(read(pc, 'chars.csv')), lead(read(lab, 'chars.csv')));
  const s = JSON.parse(read(pc, 'summary.json'));
  assert.equal(s.ai, 'B'); assert.equal(s.stages.length, 15);
  const rows: EventRow[] = zlib.gunzipSync(fs.readFileSync(path.join(pc, 'events.jsonl.gz'))).toString('utf8').trim().split('\n').map((l) => JSON.parse(l));
  const battles = new Map<string, EventRow[]>();
  for (const e of rows) { const k = `${e.trial}:${e.stage}`; if (!battles.has(k)) battles.set(k, []); battles.get(k)!.push(e); }
  for (const [k, b] of battles) assert.deepEqual(checkEvents(b), [], k);
  assert.equal(rows.filter((e) => e.type === 'battle_end').length, read(pc, 'trials.csv').trim().split('\n').length - 1);
});

test('--stage all は全話を章別で試行し、--stage N と同じ結果になる', () => {
  const all = path.join(tmp, 'all'), one = path.join(tmp, 'one');
  sim('--config', V8, '--ai', 'simple', '--n', '2', '--seed', '5', '--stage', 'all', '--out', all);
  sim('--config', V8, '--ai', 'simple', '--n', '2', '--seed', '5', '--stage', '9', '--out', one);
  const s = JSON.parse(read(all, 'summary.json'));
  assert.equal(s.mode, 'chapter-all'); assert.equal(s.campaign, null); assert.equal(s.stages.length, 15);
  assert.ok(s.stages.every((x: { played: number }) => x.played === 2));
  const rowsOf = (d: string, n: number) => read(d, 'trials.csv').trim().split('\n').slice(1).filter((l) => l.split(',')[1] === String(n));
  assert.deepEqual(rowsOf(all, 9), rowsOf(one, 9));
});

test('balance:run は記録して上書きせず、balance:report が一覧と比較を出す', () => {
  const root = path.join(tmp, 'data'); fs.mkdirSync(root);
  const run = (...a: string[]) => node(['--import', 'tsx', 'tools/balance/run.ts', '--root', root, '--allow-dirty', ...a]);
  const base = ['--exp', 'demo', '--config', V8, '--ai', 'simple', '--n', '1', '--seed', '3', '--stage', '7'];
  let r = run(...base, '--cond', 'v8', '--label', '基準');
  assert.equal(r.code, 0, r.err);
  const dir = path.join(root, 'experiments/demo/runs/demo__v8__aisimple__stage7__seed3__n1');
  const rec = JSON.parse(read(dir, 'run.json'));
  assert.equal(rec.experiment, 'demo'); assert.equal(rec.condition, 'v8'); assert.equal(rec.label, '基準');
  assert.equal(rec.mode, 'chapter'); assert.equal(rec.stage, 7); assert.equal(rec.ai.name, 'simple');
  assert.match(rec.engine.commit, /^[0-9a-f]{40}$/); assert.match(rec.engine.code_sha256, /^[0-9a-f]{64}$/);
  assert.equal(rec.config.file_sha256.length, 64);
  for (const f of ['summary.json', 'config.json', 'config.source.json', 'trials.csv', 'chars.csv', 'rosters.csv']) assert.ok(fs.existsSync(path.join(dir, f)), f);
  const before = read(dir, 'run.json');
  r = run(...base, '--cond', 'v8');
  assert.equal(r.code, 2); assert.equal(read(dir, 'run.json'), before);
  assert.ok(!fs.readdirSync(path.join(root, 'experiments/demo/runs')).some((d) => d.startsWith('.staging')));
  r = run(...base, '--cond', 'v8b');
  assert.equal(r.code, 0, r.err);

  const rep = (...a: string[]) => node(['--import', 'tsx', 'tools/balance/report.ts', '--root', root, ...a]);
  r = rep('--list');
  assert.equal(r.code, 0, r.err); assert.match(r.out, /demo__v8__aisimple__stage7__seed3__n1/); assert.match(r.out, /2 件/);
  r = rep('demo__v8__aisimple__stage7__seed3__n1', 'demo__v8b__aisimple__stage7__seed3__n1');
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /\| 7 霧の渡し \|/);
  assert.doesNotMatch(r.out, /注意/);
  r = run('--exp', 'demo', '--cond', 'x', '--config', V8, '--ai', 'nosuch');
  assert.notEqual(r.code, 0);
});
