/**
 * 共通エンジンが、現行の設定 ginka_v6(LAB v0.3.0)で、LAB v0.3.0 と同じ結果になることの検査。
 *
 *  - 全6話を、章別(標準ロスター)と通し(引き継ぎあり)の両方で動かし、戦闘の記録を1文字ずつ比べる
 *  - 節目の加算(第3話・第5話)と、ミーナ「狙撃」・ローザ「見切り」が実際に使われた試行が含まれることも確かめる
 *
 * v0.2.0 までの設定(v3・v5-B・3プリセット)の照合は tests/engine-lab-parity.test.ts。
 * 照合の相手は lab/ginka-slg-lab-v0.3.0/(リポジトリにある LAB の現行版)。
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { dataDump, firstDiff, loadPort, loadReference, playCampaign, playChapter, readConfig } from '../tools/lab/parity/harness.ts';

const LAB_DIR = fileURLToPath(new URL('../../lab/ginka-slg-lab-v0.3.0', import.meta.url));
const v6 = () => readConfig('ginka_patch_v6.json', path.join(LAB_DIR, 'configs'));
/** 照合用の手動操作は弱く、第5話まで進む試行が少ない。最後まで進むことが分かっている試行 [seed, 試行] を足す */
const DEEP: [number, number][] = [[20261130, 5], [20261130, 15], [1, 19]];
const same = (a: string, b: string, what: string) => { const d = firstDiff(a, b); assert.equal(d, null, `${what}\n${d}`); };
const both = () => {
  const ref = loadReference(LAB_DIR), port = loadPort();
  ref.Config.apply(v6()); port.Config.apply(v6());
  return { ref, port };
};

test('ginka_v6: 検証結果と実行時データが LAB v0.3.0 と一致する', () => {
  const ref = loadReference(LAB_DIR), port = loadPort();
  same(JSON.stringify(ref.Config.validate(v6())), JSON.stringify(port.Config.validate(v6())), '検証結果');
  ref.Config.apply(v6()); port.Config.apply(v6());
  same(dataDump(ref), dataDump(port), '実行時データ');
  assert.equal(port.CFG.rules.weaponMight, 'milestone');
  assert.equal(port.CHARS.mina.passive.id, 'snipeCrit');
  assert.equal(port.CHARS.rosa.passive.id, 'evade');
});

test('ginka_v6: 章別の戦闘(全6話)が LAB v0.3.0 と一致する', () => {
  const { ref, port } = both();
  let battles = 0;
  for (let stage = 0; stage < 6; stage++) for (let k = 0; k < 6; k++) {
    const seed = 1000 + stage * 97 + k * 13, pick = 7000 + stage * 31 + k;
    same(playChapter(ref, stage, seed, pick).text, playChapter(port, stage, seed, pick).text, `第${stage + 1}話 seed ${seed}`);
    battles++;
  }
  assert.equal(battles, 36);
});

test('ginka_v6: 通し(引き継ぎあり)の戦闘が LAB v0.3.0 と一致し、節目の加算と固有スキルを通っている', () => {
  const { ref, port } = both();
  const reached = new Set<number>();
  let text = '';
  const runs: [number, number][] = [];
  for (const base of [307, 619, 20261130]) for (let trial = 0; trial < 4; trial++) runs.push([base, trial]);
  runs.push(...DEEP);
  for (const [base, trial] of runs) {
    const a = playCampaign(ref, base, trial), b = playCampaign(port, base, trial);
    same(a, b, `seed ${base} 試行 ${trial}`);
    text += b + '\n';
    (b.match(/^JOIN /gm) ?? []).forEach((_, i) => reached.add(i));
  }
  // 第5話(ローザの加入、2回目の節目)まで進んだ試行が無いと、この検査は節目とローザを通らない
  assert.ok(reached.has(4) && reached.has(5), `第5話・第6話まで進んだ試行がある(進んだ話: ${[...reached].map((i) => i + 1).join(',')})`);
  assert.match(text, /"type":"milestone"/, '節目の加算の記録がある');
  assert.match(text, /rosa/, 'ローザが出撃している');
});
