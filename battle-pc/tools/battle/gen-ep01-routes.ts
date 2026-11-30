/**
 * 第1話の戦闘の操作手順(tests/ep01-routes.json)を、旧実装を動かして作る(開発用)。
 *   node --import tsx tools/battle/gen-ep01-routes.ts
 * ブラウザでの新旧比較(tests/ep01-old-new-visual.mjs)が、この手順どおりにクリックして進める。
 * 形式は tests/ep02-routes.json と同じ: [ユニット, 移動先 "x,y", 対象 or null]、["end"] はフェーズ終了。
 */
import { writeFileSync } from 'node:fs';
import { oldEpisodeBattle } from '../../src/ep01/combat.ts';
import { planEnemy } from '../../src/s01/ai.ts';
import { key } from '../../src/s01/data.ts';

type Step = [string, string?, (string | null)?];

function make(name: string, fighters: string[]) {
  const b = oldEpisodeBattle(false), steps: Step[] = [];
  for (let turn = 0; turn < 40 && b.phase === 'ally'; turn++) {
    for (const id of ['lilia', 'mina']) {
      if (b.phase !== 'ally') break;
      b.select(id);
      const u = b.selected!, foes = b.living('enemy');
      let target: string | null = null;
      if (fighters.includes(id) && foes.length) {
        if (!b.targets(u).length) {
          const cells = [...b.range(u).values()].map((p) => p.at(-1)!).filter((c) => key(c) !== key(u));
          const d = (c: { x: number; y: number }) => Math.min(...foes.map((e) => Math.abs(e.x - c.x) + Math.abs(e.y - c.y)));
          const hit = cells.filter((c) => d(c) >= 1 && d(c) <= u.range), pool = hit.length ? hit : cells;
          const to = pool.reduce((a, c) => (d(c) < d(a) ? c : a), pool[0]);
          if (to) b.previewMove({ ...to });
        }
        const ts = b.targets(u);
        if (ts.length) target = ts.reduce((a, c) => (c.hp < a.hp ? c : a)).id;
      }
      steps.push([id, key(u), target]);
      if (target) b.act(b.units.find((x) => x.id === target)!); else b.wait();
    }
    if (b.phase !== 'ally') break;
    steps.push(['end']);
    b.beginEnemy();
    for (const e of b.living('enemy')) {
      if (b.phase !== 'enemy') break;
      const plan = planEnemy(b, e);
      Object.assign(e, plan.to);
      if (plan.target) b.resolveEnemyAttack(e, plan.target, false); else e.acted = true;
    }
    if (b.phase === 'enemy') b.finishEnemy();
  }
  const allies = b.units.filter((u) => u.team === 'ally').map((u) => ({ id: u.id, level: u.growth!.level, exp: u.growth!.exp, hp: u.hp, maxHp: u.maxHp, atk: u.atk, def: u.def }));
  return { name, outcome: b.phase, rounds: b.round, allies, steps };
}

const routes = [make('2人で攻める', ['lilia', 'mina']), make('ミーナだけが攻める(レベルアップあり)', ['mina']), make('リリアだけが攻める', ['lilia']), make('何もしない(敗北)', [])];
for (const r of routes) console.log(r.name, r.outcome, 'R' + r.rounds, JSON.stringify(r.allies), r.steps.length + ' 手');
writeFileSync(new URL('../../tests/ep01-routes.json', import.meta.url), '[\n' + routes.map((r) => '  ' + JSON.stringify(r)).join(',\n') + '\n]\n');
