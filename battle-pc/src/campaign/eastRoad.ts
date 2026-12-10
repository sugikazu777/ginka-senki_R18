/**
 * 第1話「東の街道」の戦闘にだけ足す要素(台本 v2)。DOM・localStorage には依存しない。
 *
 *   1. 荷馬車(戦わない味方)。移動も攻撃もせず、行動順にも入らない。敵の攻撃対象になる。
 *      HPが0になっても敗北にはならない(補給が使えなくなるだけ)。隣接した味方は、戦闘ごとに1回だけ補給(HP+10)を受けられる。
 *   2. 戦闘中の会話の発火判定と、リリアルートのフラグの記録。
 *
 * 戦闘計算・敵AIの評価式・乱数の消費順は core.ts のまま。荷馬車は陣営 neutral のユニットとして盤面に置き、
 * 敵AI(planEnemy)に「荷馬車も攻撃の候補に入れる」分だけを足している(倒木の窪みの hollowReview.ts と同じやり方)。
 * 荷馬車は反撃しないので、荷馬車への攻撃は乱数を消費するが、経験値は動かない。
 */
import { createEngine, key, type BattleState, type Config, type Engine, type Unit } from '../engine';
import type { BattleEvent } from '../engine/battle/api';
import script from '../ep01/battle-events.json';
import type { RouteFlags } from '../ep01/routeFlags';

export const WAGON_ID = script.wagonUnit.id;
/**
 * 荷馬車を置くマス。マップ上辺の中央にある民家(7,1・赤い屋根)の西隣。
 * 最初の荒狼(7,3・移動5)は、隣接マス(6,2)へ移動コスト2で届く(1ターン目の敵フェイズから攻撃できる)。
 * ほかの敵(守備の荒狼 12,2 など)は、初期位置からは隣接マスへ届かない(東隣の 8,1 に置くと、12,2 の荒狼が1ターン目に届いてしまう)。
 */
export const WAGON_TILE = { x: 6, y: 1 } as const;
/**
 * 敵AIが荷馬車を選ぶ重み(荷馬車の評価点に掛ける)。0 は「戦う味方を攻撃できない時だけ荷馬車を狙う」。
 * 1(戦う味方と同じ物差し)にすると、反撃しない荷馬車が最優先になり、1ターン目の被弾を防げなくなるうえ、
 * 自動対戦で慎重な操作の勝率が 99.5% → 73.5% に下がる(tools/lab/east-road-sim.ts)。そのため 0 にしてある。
 */
export const WAGON_WEIGHT = 0;
export const SUPPLY_HEAL = 10;
export const SUPPLY_USES = script.wagonUnit.supply.usesPerBattle;

export const isWagon = (u: Pick<Unit, 'team'> | undefined | null): boolean => u?.team === 'neutral';
export const wagonOf = (st: BattleState): Unit | undefined => st.units.find((u) => u.team === 'neutral');

function wagonUnit(tile: { x: number; y: number }): Unit {
  const w = script.wagonUnit;
  return {
    uid: w.id, id: w.id, team: 'neutral', name: w.name, cls: '荷馬車', sprite: 'wagon', portrait: null,
    // 速さ2: 敵の追撃(速さの差4以上)が出ない値。守備0・HP15 なので、どの敵の攻撃も2回で壊れる
    lv: 1, exp: 0, maxhp: w.hp, hp: w.hp, pow: 0, skl: 0, spd: 2, def: 0, res: 0, mov: w.move,
    // 武器の種類が staff のユニットは反撃しない(core.forecast)
    weapon: { name: '—', type: 'staff', mt: 0, hit: 0, crit: 0, rmin: 0, rmax: 0, magic: false, crmin: 0, crmax: 0 },
    armor: false, x: tile.x, y: tile.y, acted: true, alive: true,
    supplies: SUPPLY_USES, supplyHeal: SUPPLY_HEAL,
  };
}

/** 第1話の戦闘用のエンジン。base と同じ設定から新しく作り、荷馬車の分だけを足す */
export function eastRoadEngine(config: Config, opts: { tile?: { x: number; y: number }; weight?: number } = {}): Engine {
  const engine = createEngine(config), core = engine.core, tile = opts.tile ?? WAGON_TILE, weight = opts.weight ?? WAGON_WEIGHT;
  const create = core.createBattle;
  core.createBattle = (stageIdx, roster, seed) => {
    const st = create(stageIdx, roster, seed);
    if (stageIdx === 0 && !core.unitAt(st, tile.x, tile.y)) st.units.push(wagonUnit(tile));
    return st;
  };
  // core.planEnemy と同じ評価式。荷馬車と、元の計画の相手を同じ物差しで比べるために使う
  const score = (st: BattleState, u: Unit, f: Unit, n: { x: number; y: number; cost: number }): number | null => {
    const fc = core.forecast(st, u, f, n.x, n.y), hits = fc.a.double ? 2 : 1;
    const expd = (fc.a.dmg * hits * fc.a.hit) / 100;
    if (expd <= 0) return null;
    const tt = core.terrain(st, n.x, n.y);
    let s = expd + (fc.a.dmg * hits >= f.hp ? (40 * fc.a.hit) / 100 : 0);
    if (fc.d) s -= ((fc.d.dmg * fc.d.hit) / 100) * 0.4; else s += 3;
    return s + tt.def + tt.avo / 10 + (f.lord ? 2 : 0) - n.cost * 0.01;
  };
  const plan = core.planEnemy;
  core.planEnemy = (st, u) => {
    const base = plan(st, u), wagon = wagonOf(st);
    if (u.team !== 'enemy' || !wagon?.alive) return base;
    const reach = u.ai === 'boss' ? new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: null }]]) : core.reachable(st, u);
    let best: { score: number; x: number; y: number } | null = null;
    for (const n of reach.values()) {
      if (!core.canStop(st, u, n.x, n.y) || !core.inRange(u.weapon, core.dist(n.x, n.y, wagon.x, wagon.y))) continue;
      const s = score(st, u, wagon, n);
      if (s !== null && (!best || s > best.score)) best = { score: s, x: n.x, y: n.y };
    }
    if (!best) return base;
    if (base.target) {
      if (weight <= 0) return base;
      const at = reach.get(key(base.x, base.y));
      const baseScore = at ? score(st, u, base.target, at) : null;
      // 同点なら元の計画(戦う味方)を優先する
      if (baseScore !== null && baseScore >= best.score * weight) return base;
    }
    return { x: best.x, y: best.y, target: wagon, path: core.pathTo(reach, best.x, best.y) };
  };
  return engine;
}

// ---------- 戦闘中の会話とフラグ ----------
export type BattleLine = { trigger: string; speaker: string; text: string };
/** 発火条件ごとの台詞(battleStart は2行)。本文は battle-events.json のまま */
export const battleLines = (trigger: string): BattleLine[] => script.events.filter((e) => e.trigger === trigger).map(({ trigger: t, speaker, text }) => ({ trigger: t, speaker, text }));
export const BATTLE_TRIGGERS: readonly string[] = [...new Set(script.events.map((e) => e.trigger))];

/**
 * 操作1回ぶんの出来事から、フラグを更新し、新しく発火した会話の発火条件を順に返す。
 * 各会話は一戦闘につき一度だけ(seen に記録する)。フラグは会話の表示とは別に、条件を満たした時点で立てる。
 * st は、その操作を適用した直後の盤面。
 */
export function recordBattleEvents(engine: Engine, st: BattleState, events: readonly BattleEvent[], seen: Set<string>, flags: RouteFlags): string[] {
  const C = engine.core, fired: string[] = [];
  const unit = (uid: string) => st.units.find((u) => u.uid === uid);
  const once = (trigger: string, show = true) => { if (seen.has(trigger)) return; seen.add(trigger); if (show) fired.push(trigger); };
  const lilia = unit('lilia'), mina = unit('mina');
  for (const e of events) {
    if (e.type === 'strike') {
      const target = unit(e.target), attacker = unit(e.attacker);
      if (isWagon(target) && attacker?.team === 'enemy') {
        flags.wagonHit = true; once('wagonFirstHit', !!lilia?.alive);
        if (e.defeated) flags.wagonLost = true;
      }
      if (e.target === 'lilia' && lilia) {
        flags.liliaMinHp = Math.min(flags.liliaMinHp ?? lilia.maxhp, e.targetHp);
        if (e.targetHp < lilia.maxhp / 2) {
          flags.liliaWounded = true;
          // 戦闘不能になった一撃では、台詞は出さない
          const speaks = e.targetHp > 0 && !seen.has('liliaBelowHalf');
          once('liliaBelowHalf', e.targetHp > 0);
          if (speaks && mina?.alive && C.dist(mina.x, mina.y, lilia.x, lilia.y) <= 3) once('liliaBelowHalfMinaNear');
          else seen.add('liliaBelowHalfMinaNear');
        }
      }
      if (e.defeated && target?.team === 'enemy') {
        if (target.id === 'archer') once('hawkDefeated', !!mina?.alive);
        if (target.boss) once('bossDefeated', !!lilia?.alive);
      }
    } else if (e.type === 'itemUsed') {
      if (e.item === 'potion' && e.unit === 'lilia') flags.liliaPotion = true;
      if (e.item === 'supply' && (e.unit === 'lilia' || e.unit === 'mina')) {
        if (!flags.suppliedBy) flags.suppliedBy = e.unit;
        once('firstSupply');
        if (e.unit === 'lilia') once('firstSupplyAfter'); else seen.add('firstSupplyAfter');
      }
    } else if (e.type === 'healed') {
      const healed = unit(e.target);
      if (e.source === 'terrain' && healed?.boss && C.terrain(st, healed.x, healed.y).id === 'fort') { flags.servantSpotted = true; once('bossFirstFortHeal'); }
    } else if (e.type === 'actionEnded') {
      if (e.unit === 'mina' && mina?.alive && !st.result && C.dangerZone(st).has(key(mina.x, mina.y))) { flags.minaRash = true; once('minaEndsInThreat'); }
    }
  }
  return fired;
}

/** 戦闘を新しく始める時のフラグ(戦闘が立てるものだけを初期値へ戻す。リリアの最低HPは開始時のHPから数える) */
export function beginBattleFlags(st: BattleState, flags: RouteFlags): void {
  Object.assign(flags, { liliaWounded: false, liliaPotion: false, suppliedBy: null, wagonHit: false, wagonLost: false, minaRash: false, servantSpotted: false });
  flags.liliaMinHp = st.units.find((u) => u.uid === 'lilia')?.hp ?? null;
}
