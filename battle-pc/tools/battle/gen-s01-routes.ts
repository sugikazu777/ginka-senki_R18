/**
 * S01 の6人戦の操作手順(tests/s01-routes.json)を、旧実装を動かして作る(開発用)。
 *   node --import tsx tools/battle/gen-s01-routes.ts
 * ブラウザでの新旧比較(tests/s01-old-new-visual.mjs)が、この手順どおりにクリックして進める。
 * 手順: [ユニット, 移動先 "x,y", 対象 or null, スキルを使うか]、["end"] はフェーズ終了。
 * intercepts は、迎撃の問い合わせが出た時に使うかどうか(出た順)。
 */
import { writeFileSync } from 'node:fs';
import { StageOne } from '../../src/s01/battle.ts';
import { planEnemy } from '../../src/s01/ai.ts';
import { key } from '../../src/s01/data.ts';

type Step = [string, string?, (string | null)?, boolean?];

function make(name: string, style: 'fight' | 'escort' | 'passive', useRose: boolean) {
  const b = new StageOne(), steps: Step[] = [], intercepts: boolean[] = [];
  for (let turn = 0; turn < 30 && b.phase === 'ally'; turn++) {
    for (const id of b.units.filter((u) => u.team === 'ally').map((u) => u.id)) {
      const me = b.units.find((u) => u.id === id)!;
      if (b.phase !== 'ally' || !b.canAct(me)) continue;
      b.select(id);
      const u = b.selected!, foes = b.living('enemy'), skill = u.skill === 'magic' || u.skill === 'heal';
      let target: string | null = null;
      const lilia = b.units[0];
      if (style === 'escort' && u.id === 'celia') {
        const next = [...b.range(u).values()].map((p) => p.at(-1)!).filter((c) => Math.abs(c.x - lilia.x) + Math.abs(c.y - lilia.y) === 1);
        if (next.length && Math.abs(u.x - lilia.x) + Math.abs(u.y - lilia.y) !== 1) b.previewMove({ ...next[0] });
      } else if (style === 'fight' || (style === 'escort' && u.id !== 'lilia' && u.skill === 'heal')) {
        const pool = () => (skill ? b.targets(u, true) : b.targets(u));
        if (!pool().length && foes.length && u.skill !== 'heal') {
          const cells = [...b.range(u).values()].map((p) => p.at(-1)!).filter((c) => key(c) !== key(u));
          const d = (c: { x: number; y: number }) => Math.min(...foes.map((e) => Math.abs(e.x - c.x) + Math.abs(e.y - c.y)));
          const hit = cells.filter((c) => d(c) >= 1 && d(c) <= u.range), list = hit.length ? hit : cells;
          const to = list.length ? list.reduce((a, c) => (d(c) < d(a) ? c : a), list[0]) : null;
          if (to) b.previewMove({ ...to });
        }
        const ts = pool();
        if (ts.length) target = ts.reduce((a, c) => (c.hp < a.hp ? c : a)).id;
      }
      steps.push([id, key(u), target, !!target && skill]);
      if (target) b.act(b.units.find((x) => x.id === target)!, skill); else b.wait();
    }
    if (b.phase !== 'ally') break;
    steps.push(['end']);
    b.beginEnemy();
    for (const e of b.living('enemy')) {
      if (b.phase !== 'enemy') break;
      if (e.joinRound === b.round && b.round > 1) { e.acted = true; continue; }
      const plan = planEnemy(b, e);
      Object.assign(e, plan.to);
      if (plan.target) { const can = b.canIntercept(e, plan.target); if (can) intercepts.push(useRose); b.resolveEnemyAttack(e, plan.target, can && useRose); } else e.acted = true;
    }
    if (b.phase === 'enemy') b.finishEnemy();
  }
  const units = b.units.map((u) => ({ id: u.id, x: u.x, y: u.y, hp: u.hp, joined: u.joined, exposed: u.exposed }));
  return { name, outcome: b.phase, rounds: b.round, rose: b.skillUses.silverRoseForesight, intercepts, units, steps };
}

const routes = [make('全員で攻める', 'fight', true), make('セリアがリリアを護衛し、迎撃を使う', 'escort', true), make('セリアがリリアを護衛し、迎撃を温存する', 'escort', false), make('何もしない', 'passive', true)];
for (const r of routes) console.log(r.name, r.outcome, 'R' + r.rounds, '迎撃の問い合わせ', JSON.stringify(r.intercepts), '残り', r.rose, r.steps.length + ' 手');
writeFileSync(new URL('../../tests/s01-routes.json', import.meta.url), '[\n' + routes.map((r) => '  ' + JSON.stringify(r)).join(',\n') + '\n]\n');
