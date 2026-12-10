/**
 * 第1話「東の街道」の自動対戦(検証専用)。荷馬車を足す前後で、難度が崩れていないかを見る。
 *
 * 使い方(battle-pc/ で):
 *   node --import tsx tools/lab/east-road-sim.ts --n 1000 --seed 1
 *
 * 2種類の操作 × 荷馬車の有無 の4通りを、同じシードで回す。
 *   careful  … LAB の簡易AI(tools/lab/ai/simple.ts)。荷馬車がある時は、HPが半分以下になった味方が荷馬車へ届けば補給を受ける
 *   supply   … careful と同じ。ただし、傷薬を使い切ってHPが半分以下になった味方は、荷馬車まで下がって補給を受ける(荷馬車がある時だけ)
 *   reckless … 無謀な突撃。危険を見ずに、届く敵のうち一番ダメージの出る相手を殴る。届かなければ一番近い敵へ進む。傷薬も補給も使わない
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEngine, runStage, seedFor, type BattleState, type Engine, type PlayerTurn, type Unit } from '../../src/engine/index.ts';
import { eastRoadEngine, wagonOf } from '../../src/campaign/eastRoad.ts';
import { createSimpleAi } from './ai/simple.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), arg = (name: string, d: number) => { const i = args.indexOf('--' + name); return i >= 0 ? Number(args[i + 1]) : d; };
const N = arg('n', 1000), SEED = arg('seed', 1);
const opts = { tile: args.includes('--x') ? { x: arg('x', 0), y: arg('y', 0) } : undefined, weight: args.includes('--weight') ? arg('weight', 0) : undefined };
const config = JSON.parse(fs.readFileSync(path.join(here, '../../../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v7.json'), 'utf8').replace(/^﻿/, ''));

function careful(engine: Engine, retreat = false): PlayerTurn {
  const C = engine.core, supplied = new Set<Unit>();
  const direct = (st: BattleState, u: Unit, kind: 'attack' | 'heal' | 'potion' | 'wait' | 'seize', to: { x: number; y: number } | null, target: Unit | null) => {
    if (supplied.has(u)) return; // このターンは補給で行動済み
    const x0 = u.x, y0 = u.y;
    if (to) { u.x = to.x; u.y = to.y; }
    if (kind === 'attack') C.resolveCombat(st, u, target!); else if (kind === 'heal') C.doHeal(st, u, target!); else if (kind === 'potion') C.usePotion(st, u); else if (kind === 'seize') st.seized = true;
    C.endAction(st, u, kind, u.x !== x0 || u.y !== y0);
  };
  const simple = createSimpleAi(engine, direct).playerTurn;
  return (st) => {
    supplied.clear();
    const w = wagonOf(st);
    if (w?.alive && (w.supplies ?? 0) > 0) for (const u of C.alive(st, 'player')) {
      if ((w.supplies ?? 0) <= 0 || u.hp > u.maxhp * 0.5) continue;
      const danger = C.dangerZone(st);
      const stop = [...C.reachable(st, u).values()].filter((n) => C.canStop(st, u, n.x, n.y) && C.dist(n.x, n.y, w.x, w.y) === 1).sort((a, b) => Number(danger.has(C.key(a.x, a.y))) - Number(danger.has(C.key(b.x, b.y))) || a.cost - b.cost)[0];
      if (!stop) {
        // 届かない時: 傷薬が無ければ、荷馬車へ向かって下がる(supply の操作だけ)
        if (!retreat || (u.potions ?? 0) > 0) continue;
        const from = C.reachable(st, { x: w.x, y: w.y, mov: 999, team: 'player', armor: u.armor }, { unlimited: true, ignoreUnits: true });
        const back = [...C.reachable(st, u).values()].filter((n) => C.canStop(st, u, n.x, n.y) && from.has(C.key(n.x, n.y))).sort((a, b) => from.get(C.key(a.x, a.y))!.cost - from.get(C.key(b.x, b.y))!.cost)[0];
        if (back) { const mv = back.x !== u.x || back.y !== u.y; u.x = back.x; u.y = back.y; C.endAction(st, u, 'wait', mv); supplied.add(u); }
        continue;
      }
      const moved = stop.x !== u.x || stop.y !== u.y; u.x = stop.x; u.y = stop.y;
      const amt = Math.min(w.supplyHeal ?? 0, u.maxhp - u.hp); u.hp += amt; w.supplies = (w.supplies ?? 0) - 1;
      st.log.push({ type: 'supply', t: st.turn, unit: u.uid, from: w.uid, amt });
      C.endAction(st, u, 'supply', moved); supplied.add(u);
    }
    simple(st);
  };
}

function reckless(engine: Engine): PlayerTurn {
  const C = engine.core;
  return (st) => {
    for (const u of C.alive(st, 'player')) {
      if (!u.alive || C.outcome(st)) continue;
      const reach = C.reachable(st, u), stops = [...reach.values()].filter((n) => C.canStop(st, u, n.x, n.y));
      let best: { dmg: number; n: { x: number; y: number }; e: Unit } | null = null;
      for (const n of stops) for (const e of C.alive(st, 'enemy')) {
        if (!C.inRange(u.weapon, C.dist(n.x, n.y, e.x, e.y))) continue;
        const f = C.forecast(st, u, e, n.x, n.y).a, dmg = f.dmg * (f.double ? 2 : 1) * f.hit / 100;
        if (!best || dmg > best.dmg) best = { dmg, n, e };
      }
      const x0 = u.x, y0 = u.y;
      if (best) { u.x = best.n.x; u.y = best.n.y; C.resolveCombat(st, u, best.e); C.endAction(st, u, 'attack', u.x !== x0 || u.y !== y0); continue; }
      // 一番近い敵へ、まっすぐ進む
      const field = C.reachable(st, u, { unlimited: true, ignoreUnits: true });
      let goal: Unit | null = null, gd = Infinity;
      for (const e of C.alive(st, 'enemy')) { const n = field.get(C.key(e.x, e.y)); if (n && n.cost < gd) { gd = n.cost; goal = e; } }
      if (goal) {
        const from = C.reachable(st, { x: goal.x, y: goal.y, mov: 999, team: 'player', armor: u.armor }, { unlimited: true, ignoreUnits: true });
        let bt: { x: number; y: number } | null = null, bd = Infinity;
        for (const n of stops) { const f = from.get(C.key(n.x, n.y)); if (f && f.cost < bd) { bd = f.cost; bt = n; } }
        if (bt) { u.x = bt.x; u.y = bt.y; }
      }
      C.endAction(st, u, 'wait', u.x !== x0 || u.y !== y0);
    }
  };
}

const pct = (n: number, d: number) => (100 * n / d).toFixed(1) + '%';
const rows: Record<string, string | number>[] = [];
const supplyAi = (engine: Engine) => careful(engine, true);
for (const [aiName, makeAi] of [['careful', careful], ['supply', supplyAi], ['reckless', reckless]] as const) for (const withWagon of args.includes('--only-wagon') || aiName === 'supply' ? [true] : [false, true]) {
  const engine = withWagon ? eastRoadEngine(config, opts) : createEngine(config), ai = makeAi(engine);
  let win = 0, lose = 0, timeout = 0, turns = 0, hit = 0, lost = 0, supplied = 0, wounded = 0, potion = 0, liliaDown = 0, wagonTurn = 0;
  for (let t = 0; t < N; t++) {
    const st = runStage(engine, 0, engine.core.standardRoster(0), seedFor(SEED, t, 0), 'sim-chapter', ai);
    if (st.result === 'win') { win++; turns += st.turn; } else if (st.result === 'lose') lose++; else timeout++;
    const lilia = st.units.find((u) => u.uid === 'lilia')!;
    const strikes = st.log.filter((e) => e.type === 'strike');
    const firstWagon = strikes.find((e) => e.type === 'strike' && e.tgt === 'wagon');
    if (firstWagon) { hit++; wagonTurn += firstWagon.t; }
    if (wagonOf(st) && !wagonOf(st)!.alive) lost++;
    if (st.log.some((e) => e.type === 'supply')) supplied++;
    if (strikes.some((e) => e.type === 'strike' && e.tgt === 'lilia' && e.hp < lilia.maxhp / 2)) wounded++;
    if (st.log.some((e) => e.type === 'potion' && e.unit === 'lilia')) potion++;
    if (!lilia.alive) liliaDown++;
  }
  rows.push({ 操作: aiName, 荷馬車: withWagon ? 'あり' : 'なし', 勝率: pct(win, N), 敗北: pct(lose, N), 時間切れ: pct(timeout, N), '平均ターン(勝利)': win ? (turns / win).toFixed(1) : '-',
    荷馬車が攻撃された: pct(hit, N), '初被弾の平均ターン': hit ? (wagonTurn / hit).toFixed(1) : '-', 荷馬車喪失: pct(lost, N), 補給を使った: pct(supplied, N), リリア半分未満: pct(wounded, N), リリア傷薬: pct(potion, N), リリア戦闘不能: pct(liliaDown, N) });
}
console.log(`第1話 東の街道 / ginka_v7 / 試行 ${N} / シード ${SEED}`);
console.table(rows);
