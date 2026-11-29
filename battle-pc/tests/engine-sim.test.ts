/**
 * 共通エンジンを直接動かす検証用シミュレータ(tools/lab/sim.ts。進行は src/engine/campaign.ts、味方は簡易AIの移植)が、
 * LAB 原本の tools/sim.js と同じ結果を出すことの検査。
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { REF_DIR } from '../tools/lab/parity/harness.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ginka-sim-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const refSim = (args: string[]) => execFileSync(process.execPath, [path.join(REF_DIR, 'tools/sim.js'), ...args], { env: { ...process.env, NODE_OPTIONS: '' }, maxBuffer: 1 << 28 });
const newSim = (args: string[]) => execFileSync(process.execPath, ['--import', 'tsx', 'tools/lab/sim.ts', ...args], { maxBuffer: 1 << 28 });
const csv = (f: string) => fs.readFileSync(f, 'utf8').trim().split(/\r?\n/).map((l) => l.split(','));

const v3 = path.join(REF_DIR, 'configs/ginka_patch_v3_fable_020.json'), v5 = path.join(REF_DIR, 'configs/ginka_patch_v5_challenge.json');
const cases: [string, string[]][] = [
  ['v3 通し', ['--config', v3, '--n', '12', '--seed', '307']],
  ['v5-B 通し', ['--config', v5, '--n', '12', '--seed', '619']],
  ['v3 第3話(章別)', ['--config', v3, '--stage', '3', '--n', '12', '--seed', '4']],
  ['原版プリセット 通し', ['--preset', 'orig_fable', '--n', '12', '--seed', '5']],
];
for (const [name, args] of cases) {
  test(`検証用シミュレータの結果が LAB 原本の sim.js と一致する: ${name}`, () => {
    const a = path.join(tmp, name + '_ref'), b = path.join(tmp, name + '_new');
    refSim([...args, '--out', a]); newSim([...args, '--out', b]);
    assert.equal(fs.readFileSync(path.join(b, 'trials.csv'), 'utf8'), fs.readFileSync(path.join(a, 'trials.csv'), 'utf8'), 'trials.csv');
    assert.equal(fs.readFileSync(path.join(b, 'config.json'), 'utf8'), fs.readFileSync(path.join(a, 'config.json'), 'utf8'), 'config.json');
    // chars.csv は、原本と同じ列(先頭から)が一致し、その後ろに追加の列がある
    const ra = csv(path.join(a, 'chars.csv')), rb = csv(path.join(b, 'chars.csv')), n = ra[0].length;
    assert.equal(rb.length, ra.length);
    assert.ok(rb[0].length > n);
    rb.forEach((row, i) => assert.deepEqual(row.slice(0, n), ra[i], `chars.csv ${i} 行目`));
    // 追加した列: 行動回数の合計は行動機会を超えない。レベルアップ回数は Lv の差と同じ
    const h = rb[0], col = (k: string) => h.indexOf(k);
    for (const row of rb.slice(1)) {
      const acts = ['act_attack', 'act_heal', 'act_potion', 'act_seize', 'act_wait'].reduce((s, k) => s + Number(row[col(k)]), 0);
      assert.equal(acts, Number(row[col('opportunities')]), '行動回数の合計 = 行動機会');
      assert.equal(Number(row[col('levelUps')]), Number(row[col('lv_end')]) - Number(row[col('lv_start')]), 'レベルアップ回数');
    }
    const sa = JSON.parse(fs.readFileSync(path.join(a, 'summary.json'), 'utf8')), sb = JSON.parse(fs.readFileSync(path.join(b, 'summary.json'), 'utf8'));
    if (sa.campaign) { assert.equal(sb.campaign.cleared, sa.campaign.cleared); assert.deepEqual(sb.campaign.failedAt, sa.campaign.failedAt); }
    sa.stages.forEach((s: { wins: number; played: number }, i: number) => { assert.equal(sb.stages[i].wins, s.wins); assert.equal(sb.stages[i].played, s.played); });
  });
}
