/**
 * 一致検査(tests/engine-lab-parity.test.ts)と同じ手順で原本を動かし、どの種類の出来事が何回起きたかを数える。
 * 検査がルールのどこまで踏んでいるかを確かめるためのもの。
 * 使い方(battle-pc/ で): node --import tsx tools/lab/parity/coverage.ts
 */
import { CONFIG_FILES, loadReference, playBattle, readConfig } from './harness.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const cases: [string, (S: any) => any][] = [
  ...CONFIG_FILES.map((f) => [f, () => readConfig(f)] as [string, (S: any) => any]),
  ...['orig_fable', 'ginka_base', 'ginka_patch_v1'].map((p) => ['preset ' + p, (S: any) => S.Config.preset(p)] as [string, (S: any) => any]),
];
const total: Record<string, number> = {};
const add = (k: string, n = 1) => { total[k] = (total[k] || 0) + n; };
for (const [name, get] of cases) {
  const S = loadReference(); S.Config.apply(get(S));
  const run = (st: any) => {
    add('battles'); add('result:' + st.result); add('stage' + (st.stageIdx + 1) + ':' + st.result);
    for (const e of st.log) {
      if (e.type === 'strike') { add('strike:' + e.role); if (!e.hit) add('strike:miss'); if (e.crit) add('strike:crit'); if (e.shield) add('strike:shield'); if (e.kill) add('strike:kill'); if (e.hit && e.dmg === 0) add('strike:zeroDamage'); }
      else if (e.type === 'heal') add('heal:' + e.src);
      else if (e.type === 'action') add('action:' + e.kind);
      else add(e.type);
    }
  };
  for (let stage = 0; stage < 6; stage++) for (let k = 0; k < 6; k++) run(playBattle(S, stage, S.core.standardRoster(stage), 1000 + stage * 97 + k * 13, 7000 + stage * 31 + k).st);
  for (const base of [307, 619, 20261130]) for (let trial = 0; trial < 4; trial++) {
    const roster: any[] = []; const seedFor = (t: number, s: number) => (Math.imul(base | 0, 1000003) + t * 101 + s * 7919) >>> 0;
    for (let idx = 0; idx < S.STAGES.length; idx++) { S.core.joinRoster(roster, idx); const st = playBattle(S, idx, roster, seedFor(trial, idx), seedFor(trial, idx) ^ 0x5bd1e995).st; run(st); if (st.result !== 'win') break; S.core.syncRoster(st, roster); }
  }
  console.log(name);
}
console.log(Object.keys(total).sort().map((k) => `${k}=${total[k]}`).join('\n'));
