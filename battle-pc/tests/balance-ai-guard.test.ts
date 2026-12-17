/**
 * AI-B 大盾版(tools/balance/ai/ai_b_guard.cjs。検証専用)。
 * AI-B の原本に「大盾の隣接の守りを正しく見積もる」「大盾の持ち主を先に動かす」「隣に加点する」を足したもの。原本は書き換えない。
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const here = import.meta.dirname, PC = path.resolve(here, '..');
const AI_B = path.join(PC, 'tools/lab/reference/lab-v0.2.0-aiB/tools/ai/ai_b.js'), GUARD = path.join(PC, 'tools/balance/ai/ai_b_guard.cjs');
const V8 = path.resolve(PC, '../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8.json'); // 大盾の隣接の守りあり
const V5 = path.join(PC, 'src/engine/data/lab/ginka_patch_v5_challenge.json'); // 大盾の隣接の守りなし
const guard = createRequire(import.meta.url)(GUARD) as { (S: unknown, opts: unknown): unknown; patchedSource: (f: string) => string };

/** tools/lab/sim.ts(共通エンジン)で通しを動かし、trials.csv と chars.csv を返す */
function run(config: string, ai: string, env: Record<string, string>, tmp: string, name: string) {
  const out = path.join(tmp, name), e = { ...process.env } as Record<string, string>;
  for (const k of Object.keys(e)) if (k.startsWith('GINKA_AI_GUARD_')) delete e[k];
  Object.assign(e, env);
  const r = spawnSync(process.execPath, ['--import', 'tsx', path.join(PC, 'tools/lab/sim.ts'), '--config', config, '--ai', ai, '--n', '4', '--seed', '1', '--out', out], { cwd: PC, encoding: 'utf8', env: e });
  assert.equal(r.status, 0, r.stderr);
  return { trials: fs.readFileSync(path.join(out, 'trials.csv'), 'utf8'), chars: fs.readFileSync(path.join(out, 'chars.csv'), 'utf8') };
}

test('AI-B 大盾版: 差分は原本の決まった場所にだけ当たる。原本と違うファイルには当てない', () => {
  const src = fs.readFileSync(AI_B, 'utf8'), out = guard.patchedSource(AI_B);
  assert.equal((out.match(/guardOf\(/g) ?? []).length, 3, '守りの値: 定義1つと、キャッシュのキーの2か所');
  assert.equal(out.split('\n').filter((l) => l.includes('strikeOutcomes(') && l.includes('magic')).length, 3, '魔法の発動率: 定義と、呼び出し2か所');
  assert.match(out, /if \(gu\) pick = bestFor\(ctx, gu, false\);/, '大盾の持ち主を先に動かす');
  assert.match(out, /c -= BONUS/, '隣への加点');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-guard-'));
  try { const other = path.join(tmp, 'ai_b.js'); fs.writeFileSync(other, src + '\n// changed\n'); assert.throws(() => guard.patchedSource(other), /原本と違う/); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('AI-B 大盾版: bonus は 0 以上の数値だけ', () => {
  assert.throws(() => guard({}, { bonus: -1 }), /bonus は/);
});

test('AI-B 大盾版: すべて OFF なら AI-B と同じ。大盾の隣接の守りがない設定でも AI-B と同じ。守りがある設定では打ち方が変わる', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-guard-'));
  try {
    const off = { GINKA_AI_GUARD_EVAL: '0', GINKA_AI_GUARD_FIRST: '0' };
    const b8 = run(V8, AI_B, {}, tmp, 'b8');
    assert.deepEqual(run(V8, GUARD, off, tmp, 'off8'), b8, 'すべて OFF は AI-B と同じ');
    assert.deepEqual(run(V5, GUARD, {}, tmp, 'def5'), run(V5, AI_B, {}, tmp, 'b5'), '隣接の守りがない設定では、既定でも AI-B と同じ');
    const def = run(V8, GUARD, {}, tmp, 'def8'), on = run(V8, GUARD, { GINKA_AI_GUARD_EVAL: '1', GINKA_AI_GUARD_FIRST: '1' }, tmp, 'on8');
    assert.deepEqual(def, on, '既定は eval と first が ON');
    assert.notEqual(def.chars, b8.chars, '守りを見積もると、打ち方が変わる');
    assert.notEqual(run(V8, GUARD, { GINKA_AI_GUARD_FIRST: '0' }, tmp, 'eval8').chars, def.chars, 'first の有無で変わる');
    assert.notEqual(run(V8, GUARD, { GINKA_AI_GUARD_BONUS: '3' }, tmp, 'bonus8').chars, def.chars, 'bonus の有無で変わる');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
