/**
 * 味方の簡易自動プレイAI(検証専用。製品のビルドには含めない)。
 * SLG LAB v0.2.0 の tools/sim.js にある playerTurn(Fable 版の簡易AI)の移植。乱数は使わない。
 * 既定では盤面を直接進める(LAB と同じ形。比較基準)。actVia を渡すと、決めた行動を戦闘APIの操作として流せる。
 */
import type { BattleState, Engine, PlayerTurn, Unit } from '../../../src/engine/index.ts';

/** 決めた行動を盤面へ反映する方法。既定は盤面を直接進める。戦闘APIへ流す場合は呼び出し側が差し替える */
export type SimpleAct = (st: BattleState, u: Unit, kind: 'attack' | 'heal' | 'potion' | 'wait' | 'seize', to: { x: number; y: number } | null, target: Unit | null) => void;

export function createSimpleAi(engine: Engine, actVia?: SimpleAct): { id: string; name: string; playerTurn: PlayerTurn } {
  const C = engine.core;
  const direct: SimpleAct = (st, u, kind, to, target) => {
    const x0 = u.x, y0 = u.y;
    if (to) { u.x = to.x; u.y = to.y; }
    if (kind === 'attack') C.resolveCombat(st, u, target!); else if (kind === 'heal') C.doHeal(st, u, target!); else if (kind === 'potion') C.usePotion(st, u); else if (kind === 'seize') st.seized = true;
    C.endAction(st, u, kind, u.x !== x0 || u.y !== y0);
  };
  const act = actVia || direct;
  type Info = { e: Unit; tiles: Set<string> }[];
  const threatInfo = (st: BattleState): Info => C.alive(st, 'enemy').map((e) => ({ e, tiles: C.threatTiles(st, e) }));
  function tileThreat(st: BattleState, info: Info, u: Unit, x: number, y: number): number {
    let sum = 0; const ox = u.x, oy = u.y; u.x = x; u.y = y;
    for (const { e, tiles } of info) { if (!e.alive || !tiles.has(C.key(x, y))) continue; const f = C.forecast(st, e, u, e.x, e.y).a; sum += f.dmg * (f.double ? 2 : 1) * Math.min(100, f.hit + 10) / 100; }
    u.x = ox; u.y = oy; return sum;
  }
  function playerTurn(st: BattleState): void {
    const info = threatInfo(st);
    // 膠着対策: 3ターン以上どちらも攻撃していなければ、不利な相手(玉座のボスなど)にも仕掛ける
    let lastStrike = 0; for (let i = st.log.length - 1; i >= 0; i--) if (st.log[i].type === 'strike') { lastStrike = st.log[i].t; break; }
    const stalled = st.turn - lastStrike >= 3;
    const lordStart = st.stage.players[C.lord(st).id];
    const us = C.alive(st, 'player').sort((a, b) => Number(a.weapon.type === 'staff') - Number(b.weapon.type === 'staff') || b.def - a.def);
    for (const u of us) {
      if (!u.alive || C.outcome(st)) continue;
      const reach = C.reachable(st, u);
      const stops = [...reach.values()].filter((n) => C.canStop(st, u, n.x, n.y));
      const lord = C.lord(st);
      const calm = Math.max(0.15, 1 - st.turn / 14); const risk = (n: { x: number; y: number }) => { const t = tileThreat(st, info, u, n.x, n.y); return (t * 1.3 >= u.hp ? 100 + t : t * (u.lord ? 0.8 : 0.5)) * (st.stage.objective === 'survive' ? 1 : calm); };
      if (u.weapon.type === 'staff') {
        let best: { sc: number; n: { x: number; y: number }; a: Unit } | null = null;
        for (const n of stops) for (const a of C.healTargets(st, u, n.x, n.y)) {
          if (a.hp >= a.maxhp * 0.75) continue;
          const sc = (a.maxhp - a.hp) - risk(n) * 2;
          if (!best || sc > best.sc) best = { sc, n, a };
        }
        if (best && best.sc > 0) { act(st, u, 'heal', best.n, best.a); continue; }
        let bt: { x: number; y: number } | null = null, bd = 1e9;
        for (const n of stops) { const d = Math.abs(C.dist(n.x, n.y, lord.x, lord.y) - 2) + risk(n) * 3; if (d < bd) { bd = d; bt = n; } }
        act(st, u, 'wait', bt, null); continue;
      }
      if (C.canSeize(st, u)) { act(st, u, 'seize', null, null); continue; }
      if (u.hp < u.maxhp * 0.45 && u.potions! > 0 && risk({ x: u.x, y: u.y }) < 100) { act(st, u, 'potion', null, null); continue; }
      let best: { sc: number; n: { x: number; y: number }; e: Unit } | null = null;
      for (const n of stops) for (const e of C.alive(st, 'enemy')) {
        if (!C.inRange(u.weapon, C.dist(n.x, n.y, e.x, e.y))) continue;
        const f = C.forecast(st, u, e, n.x, n.y); const hits = f.a.double ? 2 : 1;
        const expd = f.a.dmg * hits * f.a.hit / 100; if (expd <= 0) continue;
        const kill = f.a.dmg * hits >= e.hp ? f.a.hit / 100 : 0;
        let sc = expd + 40 * kill + (e.boss ? 5 : 0) - risk(n) * (1 - kill * 0.5);
        if (f.d) { const cd = f.d.dmg * (f.d.double ? 2 : 1) * f.d.hit / 100; sc -= cd * 0.7; if (f.d.dmg * (f.d.double ? 2 : 1) >= u.hp) sc -= 60; }
        if (!best || sc > best.sc) best = { sc, n, e };
      }
      if (best && (best.sc > 0 || stalled)) { act(st, u, 'attack', best.n, best.e); continue; }
      if (u.hp < u.maxhp * 0.6 && u.potions! > 0) { act(st, u, 'potion', null, null); continue; }
      let goal: { x: number; y: number } | null = null, dest: { x: number; y: number } | null = null;
      if (st.stage.objective === 'survive') goal = { x: lordStart[0], y: lordStart[1] };
      if (st.stage.objective === 'seize' && st.bossDefeated && (u.lord || !lord.alive)) { for (let y = 0; y < st.h; y++) for (let x = 0; x < st.w; x++) if (st.stage.map[y][x] === 'T') goal = { x, y }; }
      if (!goal) {
        const field = C.reachable(st, u, { unlimited: true, ignoreUnits: true }); let td = 1e9;
        for (const e of C.alive(st, 'enemy')) { const n = field.get(C.key(e.x, e.y)); if (n && n.cost < td) { td = n.cost; goal = e; } }
      }
      if (goal) {
        const fromT = C.reachable(st, { x: goal.x, y: goal.y, mov: 999, team: 'player', armor: u.armor }, { unlimited: true, ignoreUnits: true });
        let bt: { x: number; y: number } | null = null, bd = 1e9;
        for (const n of stops) { const f = fromT.get(C.key(n.x, n.y)); if (!f) continue; const v = (st.stage.objective === 'survive' ? Math.min(f.cost, 3) * 0.2 : f.cost) + risk(n) * (u.armor ? 0.5 : 1.5); if (v < bd) { bd = v; bt = n; } }
        dest = bt;
      }
      act(st, u, 'wait', dest, null);
    }
  }
  return { id: 'simple', name: 'Fable 版の簡易AI(LAB v0.2.0 tools/sim.js の移植)', playerTurn };
}
