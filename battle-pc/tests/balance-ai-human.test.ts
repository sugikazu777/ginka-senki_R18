/**
 * AI-B 人間版(tools/balance/ai/ai_b_human.cjs。検証専用)と、シミュレーターの「撤退したらやり直す」(GINKA_AI_RESET)。
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const here = import.meta.dirname, PC = path.resolve(here, '..');
const AI_B = path.join(PC, 'tools/lab/reference/lab-v0.2.0-aiB/tools/ai/ai_b.js');
const HUMAN = path.join(PC, 'tools/balance/ai/ai_b_human.cjs'), GROWTH = path.join(PC, 'tools/balance/ai/ai_b_growth.cjs'), GUARD = path.join(PC, 'tools/balance/ai/ai_b_guard.cjs');
const V8 = path.resolve(PC, '../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8.json');
const human = createRequire(import.meta.url)(HUMAN) as { (S: unknown, opts: unknown): unknown; patchedSource: (f: string) => string; settings: (o: unknown) => Record<string, unknown> };

const OFF = { GINKA_AI_GROWTH: '0', GINKA_AI_GUARD_EVAL: '0', GINKA_AI_GUARD_FIRST: '0', GINKA_AI_GUARD_BONUS: '0', GINKA_AI_REIN: '0', GINKA_AI_HOLD: '0', GINKA_AI_NOISE: '0' };
/** tools/lab/sim.ts で通しを動かし、trials.csv・chars.csv・summary を返す */
function run(ai: string, env: Record<string, string>, tmp: string, name: string, n = 4, extra: string[] = []) {
  const out = path.join(tmp, name), e = { ...process.env } as Record<string, string>;
  for (const k of Object.keys(e)) if (k.startsWith('GINKA_AI_')) delete e[k];
  Object.assign(e, env);
  const r = spawnSync(process.execPath, ['--import', 'tsx', path.join(PC, 'tools/lab/sim.ts'), '--config', V8, '--ai', ai, '--n', String(n), '--seed', '1', '--out', out, ...extra], { cwd: PC, encoding: 'utf8', env: e });
  assert.equal(r.status, 0, r.stderr);
  const rd = (f: string) => fs.readFileSync(path.join(out, f), 'utf8');
  return { trials: rd('trials.csv'), chars: rd('chars.csv'), summary: JSON.parse(rd('summary.json')) };
}
const same = (a: ReturnType<typeof run>, b: ReturnType<typeof run>) => a.trials === b.trials && a.chars === b.chars;

test('AI-B 人間版: 差分は原本の決まった場所にだけ当たる。設定の値を確かめる', () => {
  const out = human.patchedSource(AI_B);
  for (const name of ['guardOf', 'growthBonus', 'yieldBonus', 'phantoms', 'predict0', 'noisy', 'artCands', 'rallyGain', 'attackScore']) assert.ok(out.includes(`function ${name}(`), name);
  assert.throws(() => human.settings({ noise: -1 }), /noise は/);
  assert.throws(() => human.settings({ mode: 'x' }), /mode は/);
  assert.throws(() => human.settings({ artCost: -1 }), /artCost は/);
  // 奥義(art)は、設定の rules.art が ON の時だけ働く(OFF なら候補が増えないので、ほかの動きは今までと同じ)
  assert.deepEqual(human.settings({}), { growth: 20, mode: 'yield', eval: true, first: true, bonus: 0, rein: 0.5, hold: true, noise: 3, art: true, artCost: 6 });
});

test('AI-B 人間版: すべて OFF なら AI-B と同じ。育成だけ・大盾だけなら、育成版・大盾版と同じ。足した動きはどれも打ち方を変える', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-human-'));
  try {
    const off = run(HUMAN, OFF, tmp, 'off');
    assert.ok(same(off, run(AI_B, {}, tmp, 'b')), 'すべて OFF は AI-B と同じ');
    assert.ok(same(run(HUMAN, { ...OFF, GINKA_AI_GROWTH: '20' }, tmp, 'h-growth'), run(GROWTH, { GINKA_AI_GROWTH: '20' }, tmp, 'growth')), '育成だけ = 育成版');
    assert.ok(same(run(HUMAN, { ...OFF, GINKA_AI_GUARD_EVAL: '1', GINKA_AI_GUARD_FIRST: '1' }, tmp, 'h-guard'), run(GUARD, {}, tmp, 'guard')), '大盾だけ = 大盾版');
    for (const [k, v] of [['GINKA_AI_REIN', '0.5'], ['GINKA_AI_HOLD', '1'], ['GINKA_AI_NOISE', '3']]) {
      const a = run(HUMAN, { ...OFF, [k]: v }, tmp, k), b = run(HUMAN, { ...OFF, [k]: v }, tmp, k + '-again');
      assert.ok(!same(a, off), `${k} で打ち方が変わる`);
      assert.ok(same(a, b), `${k}: 同じ設定・同じシードなら同じ結果`);
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('撤退したらやり直す: 0 なら今までと同じ。やり直すと、やり直した回数が残り、撤退が減る', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-reset-'));
  try {
    const b = run(AI_B, {}, tmp, 'b', 6), b0 = run(AI_B, { GINKA_AI_RESET: '0' }, tmp, 'b0', 6);
    assert.ok(same(b, b0)); assert.equal(b0.summary.reset, undefined);
    const r = run(AI_B, { GINKA_AI_RESET: '3' }, tmp, 'r3', 6), lo = run(AI_B, { GINKA_AI_RESET: '3', GINKA_AI_RESET_ON: 'lose' }, tmp, 'r3lose', 6);
    assert.equal(r.summary.reset.max, 3);
    assert.ok(r.summary.reset.totalAttempts > r.summary.reset.battles, 'やり直しが起きる');
    assert.ok(r.summary.reset.attempts.every((a: number | null) => a === null || (a >= 1 && a <= 4)));
    const downed = (x: ReturnType<typeof run>) => x.trials.trim().split('\n').slice(1).reduce((s, l) => s + Number(l.split(',')[8]), 0);
    assert.ok(downed(r) < downed(b), '撤退でやり直すと、記録に残る撤退が減る');
    assert.ok(lo.summary.reset.totalAttempts < r.summary.reset.totalAttempts, '負けの時だけやり直す方が、やり直しは少ない');
    // 章別なら、どの戦闘も同じシードの並びでやり直すので、やり直しの回数は規則の厳しさの順になる(通しは、受け入れた撤退で先の展開が変わるので比べない)
    const ch = (on: string) => run(AI_B, { GINKA_AI_RESET: '3', GINKA_AI_RESET_ON: on }, tmp, 'ch-' + on, 2, ['--stage', 'all']).summary.reset.totalAttempts as number;
    const [cr, c1, c3, cl] = ['retreat', 'remain1', 'remain3', 'lose'].map(ch);
    assert.ok(cr >= c1 && c1 >= c3 && c3 >= cl, `やり直しの回数: 撤退 ${cr} ≥ 残り1体以上 ${c1} ≥ 残り3体以上 ${c3} ≥ 負けだけ ${cl}`);
    assert.ok(cr > cl, '規則によって、やり直しの回数が変わる');
    assert.ok(typeof r.summary.reset.cappedBattles === 'number');
    for (const v of ['remain0', 'remainX']) assert.notEqual(spawnSync(process.execPath, ['--import', 'tsx', path.join(PC, 'tools/lab/sim.ts'), '--config', V8, '--ai', AI_B, '--n', '1'], { cwd: PC, encoding: 'utf8', env: { ...process.env, GINKA_AI_RESET: '1', GINKA_AI_RESET_ON: v } }).status, 0, v);
    const bad = spawnSync(process.execPath, ['--import', 'tsx', path.join(PC, 'tools/lab/sim.ts'), '--config', V8, '--ai', AI_B, '--n', '1'], { cwd: PC, encoding: 'utf8', env: { ...process.env, GINKA_AI_RESET: '-1' } });
    assert.notEqual(bad.status, 0);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
