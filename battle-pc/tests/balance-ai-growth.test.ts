/**
 * AI-B 育成版(tools/balance/ai/ai_b_growth.cjs。検証専用)。
 * AI-B の原本に「レベルの遅れている味方に経験値を回す」項を足したもの。原本は書き換えない。
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const here = import.meta.dirname, PC = path.resolve(here, '..');
const REF = path.join(PC, 'tools/lab/reference/lab-v0.2.0-aiB');
const AI_B = path.join(REF, 'tools/ai/ai_b.js'), GROWTH = path.join(PC, 'tools/balance/ai/ai_b_growth.cjs');
const CONFIG = path.join(PC, 'src/engine/data/lab/ginka_patch_v5_challenge.json');
const sha = (f: string) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const growth = createRequire(import.meta.url)(GROWTH) as { patchedSource: (f: string) => string; AI_B_SHA256: string };

/** tools/lab/sim.ts(共通エンジン)で通しを動かし、trials.csv と chars.csv を返す */
function run(ai: string, weight: string | null, tmp: string, name: string) {
  const out = path.join(tmp, name), env = { ...process.env } as Record<string, string>;
  delete env.GINKA_AI_GROWTH; if (weight !== null) env.GINKA_AI_GROWTH = weight;
  const r = spawnSync(process.execPath, ['--import', 'tsx', path.join(PC, 'tools/lab/sim.ts'), '--config', CONFIG, '--ai', ai, '--n', '4', '--seed', '1', '--out', out], { cwd: PC, encoding: 'utf8', env });
  assert.equal(r.status, 0, r.stderr);
  return { trials: fs.readFileSync(path.join(out, 'trials.csv'), 'utf8'), chars: fs.readFileSync(path.join(out, 'chars.csv'), 'utf8') };
}

test('AI-B 育成版: AI-B の原本の複製は書き換えられていない', () => {
  const sums = fs.readFileSync(path.join(REF, 'SHA256SUMS.txt'), 'utf8').trim().split(/\r?\n/).map((l) => l.split(/\s+/));
  for (const [h, f] of sums) assert.equal(sha(path.join(REF, f)), h, f);
  assert.equal(sha(AI_B), growth.AI_B_SHA256);
});

test('AI-B 育成版: 差分は原本の決まった3か所にだけ当たる。原本と違うファイルには当てない', () => {
  const src = fs.readFileSync(AI_B, 'utf8'), out = growth.patchedSource(AI_B);
  assert.equal((out.match(/growthBonus\(/g) ?? []).length, 3, '定義1つと、攻撃・回復の2か所');
  assert.equal(out.split('\n').length - src.split('\n').length, 9, '足した行数');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-growth-'));
  try { const other = path.join(tmp, 'ai_b.js'); fs.writeFileSync(other, src + '\n// changed\n'); assert.throws(() => growth.patchedSource(other), /原本と違う/); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('AI-B 育成版: growth = 0 なら AI-B と完全に同じ結果。growth を上げると打ち方が変わる', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-growth-'));
  try {
    const b = run(AI_B, null, tmp, 'b'), g0 = run(GROWTH, '0', tmp, 'g0'), none = run(GROWTH, null, tmp, 'none'), g40 = run(GROWTH, '40', tmp, 'g40');
    assert.deepEqual(g0, b, 'growth 0 は AI-B と同じ');
    assert.deepEqual(none, b, '指定なしは growth 0');
    assert.notEqual(g40.chars, b.chars, 'growth 40 では、だれが経験値を得るかが変わる');
    assert.ok(g40.trials.trim().split('\n').length > 4, '通しが最後まで動く');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
