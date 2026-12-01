/**
 * AI-B 育成版(tools/balance/ai/ai_b_growth.cjs。検証専用)。
 * AI-B の原本に「レベルの遅れている味方に経験値を回す」「とどめを譲る」項を足したもの。原本は書き換えない。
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
const growth = createRequire(import.meta.url)(GROWTH) as { (S: unknown, opts: unknown): unknown; patchedSource: (f: string) => string; AI_B_SHA256: string };

/** tools/lab/sim.ts(共通エンジン)で通しを動かし、trials.csv と chars.csv を返す */
function run(ai: string, weight: string | null, mode: string | null, tmp: string, name: string) {
  const out = path.join(tmp, name), env = { ...process.env } as Record<string, string>;
  delete env.GINKA_AI_GROWTH; delete env.GINKA_AI_GROWTH_MODE;
  if (weight !== null) env.GINKA_AI_GROWTH = weight;
  if (mode !== null) env.GINKA_AI_GROWTH_MODE = mode;
  const r = spawnSync(process.execPath, ['--import', 'tsx', path.join(PC, 'tools/lab/sim.ts'), '--config', CONFIG, '--ai', ai, '--n', '4', '--seed', '1', '--out', out], { cwd: PC, encoding: 'utf8', env });
  assert.equal(r.status, 0, r.stderr);
  return { trials: fs.readFileSync(path.join(out, 'trials.csv'), 'utf8'), chars: fs.readFileSync(path.join(out, 'chars.csv'), 'utf8') };
}

test('AI-B 育成版: AI-B の原本の複製は書き換えられていない', () => {
  const sums = fs.readFileSync(path.join(REF, 'SHA256SUMS.txt'), 'utf8').trim().split(/\r?\n/).map((l) => l.split(/\s+/));
  for (const [h, f] of sums) assert.equal(sha(path.join(REF, f)), h, f);
  assert.equal(sha(AI_B), growth.AI_B_SHA256);
});

test('AI-B 育成版: 差分は原本の決まった場所にだけ当たる。原本と違うファイルには当てない', () => {
  const src = fs.readFileSync(AI_B, 'utf8'), out = growth.patchedSource(AI_B);
  assert.equal((out.match(/growthBonus\(/g) ?? []).length, 3, '撃破の加点: 定義1つと、攻撃・回復の2か所');
  assert.equal((out.match(/yieldBonus\(/g) ?? []).length, 2, 'とどめを譲る: 定義1つと、攻撃の1か所');
  assert.equal((out.match(/ctx\.reach/g) ?? []).length >= 3, true, '未行動の味方が与えられるダメージの控え');
  assert.equal(out.split('\n').length - src.split('\n').length, 22, '足した行数');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-growth-'));
  try { const other = path.join(tmp, 'ai_b.js'); fs.writeFileSync(other, src + '\n// changed\n'); assert.throws(() => growth.patchedSource(other), /原本と違う/); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('AI-B 育成版: 知らない mode は受け付けない', () => {
  assert.throws(() => growth({}, { growth: 20, mode: 'unknown' }), /mode は/);
});

test('AI-B 育成版: growth = 0 なら、どの mode でも AI-B と完全に同じ結果。growth を上げると打ち方が変わり、mode ごとに違う', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-growth-'));
  try {
    const b = run(AI_B, null, null, tmp, 'b');
    assert.deepEqual(run(GROWTH, null, null, tmp, 'none'), b, '指定なしは growth 0');
    for (const mode of ['yield', 'killonly', 'growth']) assert.deepEqual(run(GROWTH, '0', mode, tmp, 'g0-' + mode), b, `growth 0(${mode})は AI-B と同じ`);
    const y = run(GROWTH, '40', null, tmp, 'y40'), y2 = run(GROWTH, '40', 'yield', tmp, 'y40b'), k = run(GROWTH, '40', 'killonly', tmp, 'k40'), g = run(GROWTH, '40', 'growth', tmp, 'g40');
    assert.deepEqual(y, y2, '既定の mode は yield');
    assert.notEqual(y.chars, b.chars, 'growth 40 では、だれが経験値を得るかが変わる');
    assert.notEqual(y.chars, k.chars, 'とどめを譲る規則の有無で、結果が変わる');
    assert.notEqual(k.chars, g.chars, '旧版(削りにも加点)とは、結果が変わる');
    assert.ok(y.trials.trim().split('\n').length > 4, '通しが最後まで動く');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
