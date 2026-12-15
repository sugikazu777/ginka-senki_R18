/**
 * 共通エンジンが、LAB v0.3 系の設定 ginka_v6・ginka_v7 と、v0.4.0 の ginka_v8(全15話)で、LAB(lab/ginka-slg-lab-v0.3.0/)と同じ結果になることの検査。
 *
 *  - 全話(v6・v7 は6話、v8 は追加の9話を含む15話)を、章別(標準ロスター)と通し(引き継ぎあり)の両方で動かし、戦闘の記録を1文字ずつ比べる
 *  - 節目の加算(第3話・第5話)と、ミーナ「狙撃」・ローザ「見切り」が実際に使われた試行が含まれることも確かめる
 *  - ginka_v7 では、レベル別の能力値(levelStats。リリア・ミーナの Lv2〜5)を通っていることも確かめる
 *
 * v0.2.0 までの設定(v3・v5-B・3プリセット)の照合は tests/engine-lab-parity.test.ts。
 * 照合の相手は lab/ginka-slg-lab-v0.3.0/(リポジトリにある LAB の現行版。中身は v0.3.1)。
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { dataDump, firstDiff, loadPort, loadReference, playCampaign, playChapter, readConfig } from '../tools/lab/parity/harness.ts';

const LAB_DIR = fileURLToPath(new URL('../../lab/ginka-slg-lab-v0.3.0', import.meta.url));
/** 照合用の手動操作は弱く、第5話まで進む試行が少ない。最後まで進むことが分かっている試行 [seed, 試行] を足す(v6・v7 とも) */
const DEEP: [number, number][] = [[20261130, 5], [20261130, 15], [1, 19]];
const same = (a: string, b: string, what: string) => { const d = firstDiff(a, b); assert.equal(d, null, `${what}\n${d}`); };

for (const name of ['ginka_v6', 'ginka_v7', 'ginka_v8']) {
  const NS = name === 'ginka_v8' ? 15 : 6;
  const cfg = () => readConfig(name.replace('ginka_', 'ginka_patch_') + '.json', path.join(LAB_DIR, 'configs'));
  const both = () => {
    const ref = loadReference(LAB_DIR), port = loadPort();
    ref.Config.apply(cfg()); port.Config.apply(cfg());
    return { ref, port };
  };

  test(`${name}: 検証結果と実行時データが LAB と一致する`, () => {
    const ref = loadReference(LAB_DIR), port = loadPort();
    same(JSON.stringify(ref.Config.validate(cfg())), JSON.stringify(port.Config.validate(cfg())), '検証結果');
    ref.Config.apply(cfg()); port.Config.apply(cfg());
    same(dataDump(ref), dataDump(port), '実行時データ');
    assert.equal(port.CFG.rules.weaponMight, 'milestone');
    assert.equal(port.CHARS.mina.passive.id, 'snipeCrit');
    assert.equal(port.CHARS.rosa.passive.id, 'evade');
    for (const id of ['lilia', 'mina']) for (let lv = 1; lv <= 8; lv++) same(ref.core.statsAt(id, lv).join(), port.core.statsAt(id, lv).join(), `${id} Lv${lv} の能力値`);
  });

  test(`${name}: 章別の戦闘(全${NS}話)が LAB と一致する`, () => {
    const { ref, port } = both();
    assert.equal(port.STAGES.length, NS);
    let battles = 0;
    for (let stage = 0; stage < NS; stage++) for (let k = 0; k < 6; k++) {
      const seed = 1000 + stage * 97 + k * 13, pick = 7000 + stage * 31 + k;
      same(playChapter(ref, stage, seed, pick).text, playChapter(port, stage, seed, pick).text, `第${stage + 1}話 seed ${seed}`);
      battles++;
    }
    assert.equal(battles, NS * 6);
  });

  test(`${name}: 通し(引き継ぎあり)の戦闘が LAB と一致し、節目の加算と固有スキルを通っている`, () => {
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
    // 引き継ぎのロスターに、リリア・ミーナの Lv2〜4 が出てくる(レベル別の能力値を通っている)
    assert.match(text, /"id":"(lilia|mina)","lv":[234],/, 'リリア・ミーナが Lv2〜4 で次の話へ進んでいる');
  });
}

test('ginka_v7: リリア・ミーナの Lv2〜5 は採用した表の値。ginka_v6 とは Lv2・Lv4 だけが違い、Lv5 から先は同じ', () => {
  const port6 = loadPort(), port7 = loadPort();
  port6.Config.apply(readConfig('ginka_patch_v6.json', path.join(LAB_DIR, 'configs')));
  port7.Config.apply(readConfig('ginka_patch_v7.json', path.join(LAB_DIR, 'configs')));
  const at = (p: typeof port6, id: string) => [1, 2, 3, 4, 5].map((lv) => p.core.statsAt(id, lv).join(' '));
  assert.deepEqual(at(port7, 'lilia'), ['24 11 7 8 8 3', '25 11 8 8 8 3', '25 12 8 9 8 3', '26 12 8 9 9 3', '27 13 9 10 9 4']);
  assert.deepEqual(at(port7, 'mina'), ['19 11 8 7 4 2', '20 11 8 8 4 2', '20 12 9 8 4 2', '21 12 9 9 4 2', '21 13 10 9 5 3']);
  for (const id of port7.CHAR_ORDER) for (let lv = 5; lv <= 20; lv++) assert.equal(port7.core.statsAt(id, lv).join(), port6.core.statsAt(id, lv).join(), `${id} Lv${lv}`);
});
