/**
 * 旧本編との突き合わせテスト(tests/engine-battle-legacy.test.ts)が、実装の違いを本当に検出できるかの確認(開発用)。
 *   node --import tsx tools/battle/mutation-check.ts
 * legacy-s01.ts の式を1か所ずつわざと変え、テストが失敗することを確かめる。終わったら元に戻す。
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const file = 'src/engine/battle/legacy-s01.ts';
const original = fs.readFileSync(file, 'utf8');
const mutations: [string, string, string][] = [
  ['隙の追加ダメージ +1', '(b.exposed ? rules.exposedBonus : 0)', '(b.exposed ? rules.exposedBonus + 1 : 0)'],
  ['移動力を1減らす', 'if (path.length > u.move) continue;', 'if (path.length >= u.move) continue;'],
  ['味方の通り抜けを禁止', "if (occupant && (u.team !== 'ally' || occupant.team !== 'ally')) continue;", 'if (occupant) continue;'],
  // 重みを .1 → .2 にするだけでは順位が変わらない(移動は最大3歩で、距離の項の差 10 を超えない)ので、符号を変える
  ['敵AI: 近づく時に遠回りを好む', '* 10 - manhattan(e, p) * .1;', '* 10 + manhattan(e, p) * .1;'],
  ['敵AI: リリア優先を外す', 'ai.focus.bonus : 0)', '0 : 0)'],
  ['敵AI(第2話): 狙う相手をHPの高い順に', '<= e.range).sort((a, b) => a.hp - b.hp)[0] };', '<= e.range).sort((a, b) => b.hp - a.hp)[0] };'],
  ['敵AI(第2話): 目標までの歩数の比較を逆に', "(costs.get(posKey(a)) ?? 999) - (costs.get(posKey(b)) ?? 999)", "(costs.get(posKey(b)) ?? 999) - (costs.get(posKey(a)) ?? 999)"],
  ['迎撃の距離条件をゆるめる', 'manhattan(c, target) === 1 &&', 'manhattan(c, target) <= 2 &&'],
  ['増援を1ラウンド遅らせる', 'if (u.joined || u.joinRound > s.round) continue;', 'if (u.joined || u.joinRound >= s.round) continue;'],
  ['増援の出現位置を遠い順に', '.sort((a, b) => manhattan(a, u) - manhattan(b, u))[0];', '.sort((a, b) => manhattan(b, u) - manhattan(a, u))[0];'],
  ['取り消しで回数を戻さない', 's.charges = clone(saved.charges); ', ''],
  ['回復の回数を減らさない', "if (sk?.kind === 'heal' && sk.uses != null) s.charges[u.skill!]--;", ''],
  ['成長表の参照を1つずらす', 'v[(g.level - 2) % v.length]', 'v[(g.level - 1) % v.length]'],
  ['防衛ターンを1早める', "c.type === 'holdRounds' && s.round === c.rounds", "c.type === 'holdRounds' && s.round + 1 === c.rounds"],
  ['出現直後の敵も行動する', 'rules.arrivalRest && e.joinRound === s.round && s.round > 1', 'false && e.joinRound === s.round && s.round > 1'],
  ['敵の移動後の判定を省く', '      check(s, emit);\n      if (s.phase !== \'enemy\') break;\n      if (plan.target) {', '      if (plan.target) {'],
];
let detected = 0;
try {
  for (const [name, from, to] of mutations) {
    if (original.split(from).length !== 2) { console.log(`?? 対象の式が1か所に定まらない: ${name}`); continue; }
    fs.writeFileSync(file, original.replace(from, to));
    const r = spawnSync(process.execPath, ['--import', 'tsx', '--test', 'tests/engine-battle-legacy.test.ts'], { encoding: 'utf8' });
    const failed = r.status !== 0;
    if (failed) detected++;
    console.log(`${failed ? '検出' : '見逃し'}: ${name}`);
  }
} finally { fs.writeFileSync(file, original); }
console.log(`\n${detected} / ${mutations.length} を検出`);
process.exit(detected === mutations.length ? 0 : 1);
