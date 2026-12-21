/**
 * 戦闘ロジック(描画に依存しない純粋な処理)。
 * SLG LAB v0.2.0 の js/core.js の移植。計算式・評価順・乱数の消費順は原本と同じにしてある。
 * 原本との違いは、グローバルな S.CFG ではなく createCore(data) に渡した実行時データを参照する点だけ。
 */
import type {
  ActionKind, ArtResult, BattleState, CharDef, CombatResult, EnemyAi, EnemyPlan, EnemySpec, ExpResult, Forecast, GameData, HealEvent, LevelUp,
  Mover, Passive, PassiveId, ReachMap, ReachNode, ReachOptions, Rng, RosterEntry, StrikeEvent, StrikeForecast, StrikeRole, Team, Terrain, Unit, UnitTeam, Weapon, WeaponType,
} from './types';
import {
  ART_AREA, ART_BY_PASSIVE, ARTS, FLANK_DMG, FLANK_HIT, GUARD_SWAP_CHANCE, INFERNO_RATE, LINK_RATE, SANCTUARY_RATE,
  SUPPORT_MAX, SUPPORT_PTS, SUPPORT_RANGE, SUPPORT_STEP, comboName, supportStartRank, type ArtDef,
} from './arts';
import { ART2, AREA2, CANTO_MOV, INFERNO2_RATE, TECH2, combo2Of, type Tech2Def, type Tech2Id } from './arts2';
import type { TechOption, TechPick, TechResult, TechStep } from './types';

export const key = (x: number, y: number): string => x + ',' + y;
export const dist = (ax: number, ay: number, bx: number, by: number): number => Math.abs(ax - bx) + Math.abs(ay - by);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** シード付き乱数(mulberry32)。同じシードなら同じ列を返す */
export function makeRng(seed: number): Rng {
  let a = (seed >>> 0) || 1;
  const f = function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } as Rng;
  // 途中状態の保存・復元用(Phase 2)。乱数列そのものは変えない
  f.getState = () => a;
  f.setState = (s: number) => { a = s | 0; };
  return f;
}

const TRI: Partial<Record<WeaponType, WeaponType>> = { sword: 'axe', axe: 'lance', lance: 'sword' };
export function triangle(a: WeaponType, b: WeaponType): number { if (TRI[a] === b) return 1; if (TRI[b] === a) return -1; return 0; }

export type Core = ReturnType<typeof createCore>;

export function createCore(S: GameData) {
  const R = () => S.CFG.rules, X = () => S.CFG.exp;

  const milestone = () => R().weaponMight === 'milestone';
  const bonusAt = (c: {powBonus?: number[]}, tier: number) => milestone() ? c.powBonus?.[tier] ?? 0 : 0;
  const atkBase = (u: Unit) => u.pow + (milestone() ? u.bonus ?? 0 : u.weapon.mt);
  const tierFor = (stageIdx: number): number => (R().autoWeapon ? Math.min(2, Math.floor(stageIdx / 2)) : 0);

  // 固定成長: base は baseLv 時点の値。Lv L での累積上昇量 = floor(成長率% × (L − baseLv) / 100)
  // LAB v0.3.1: levelStats に Lv L の能力値があれば、式の代わりにその値を使う(レベルアップの上昇量も、この値との差になる)
  const fixedBonus = (c: Pick<CharDef, 'grow' | 'baseLv'> & { base?: number[]; levelStats?: Record<string, number[]> }, i: number, lv: number): number => {
    const t = c.levelStats?.[lv];
    return t && c.base ? t[i] - c.base[i] : Math.floor((c.grow[i] * Math.max(0, lv - c.baseLv)) / 100);
  };
  const statsAt = (id: string, lv: number): number[] => { const c = S.CHARS[id]; return c.base.map((b, i) => b + fixedBonus(c, i, lv)); };
  // 加入時(または任意レベル)のロスター項目。加入時レベルが基準レベルより高い分は固定成長式で一度だけ加算する
  function newRosterEntry(id: string, lv?: number, exp?: number): RosterEntry {
    const c = S.CHARS[id];
    if (lv === undefined) { lv = c.joinLv; exp = c.joinExp; }
    const s = statsAt(id, lv);
    return { id, lv, exp: exp || 0, maxhp: s[0], pow: s[1], skl: s[2], spd: s[3], def: s[4], res: s[5] };
  }
  // その章までに加入しているはずのキャラをロスターへ追加する(通しプレイ用)。追加したIDを返す
  function joinRoster(roster: RosterEntry[], stageIdx: number): string[] {
    const added: string[] = [];
    for (const id of S.CHAR_ORDER) if (S.CHARS[id].joinStage <= stageIdx + 1 && !roster.find((r) => r.id === id)) { roster.push(newRosterEntry(id)); added.push(id); }
    return added;
  }
  // 章別テスト用の標準ロスター。既存メンバーは stages[i].stdLv、その章の加入者は加入時レベル。stages[i].testRoster で上書き可
  function standardRoster(stageIdx: number): RosterEntry[] {
    const stage = S.STAGES[stageIdx], n = stageIdx + 1, out: RosterEntry[] = [];
    for (const id of S.CHAR_ORDER) {
      const c = S.CHARS[id]; if (c.joinStage > n) continue;
      const o = (stage.testRoster || []).find((t) => t.id === id) || ({} as Partial<RosterEntry>);
      const lv = o.lv !== undefined ? o.lv : c.joinStage === n ? c.joinLv : Math.max(c.joinLv, stage.stdLv);
      const r = newRosterEntry(id, lv, o.exp !== undefined ? o.exp : c.joinStage === n ? c.joinExp : 0);
      S.STAT_KEYS.forEach((k) => { const v = o[k]; if (v !== undefined) r[k] = v; });
      out.push(r);
    }
    return out;
  }

  function playerUnit(r: RosterEntry, tier: number, pos: [number, number] | number[], stageIdx: number): Unit {
    const c = S.CHARS[r.id];
    return {
      uid: r.id, id: r.id, team: 'player', name: c.name, cls: c.cls, sprite: c.asset, portrait: c.asset,
      lv: r.lv, exp: r.exp, maxhp: r.maxhp, hp: r.maxhp, pow: r.pow, skl: r.skl, spd: r.spd, def: r.def, res: r.res,
      mov: c.mov, weapon: c.weapons[tier], ...(milestone() && {bonus: bonusAt(c,tier)}), skill: c.skill, passive: c.passive || null, armor: !!c.armor, lord: !!c.lord, zoc: !!c.zoc,
      potions: R().potionCount[stageIdx], x: pos[0], y: pos[1], acted: false, alive: true,
    };
  }

  // 敵の武器は WEAPONS をそのまま使う(味方の武器設定とは独立)。反撃射程=攻撃射程
  const enemyWeapon = (k: string): Weapon => { const w = S.WEAPONS[k]; return Object.assign({}, w, { crmin: w.rmin, crmax: w.rmax }); };
  function enemyUnit(st: BattleState, e: EnemySpec, stageIdx: number): Unit {
    const [cid, lv, x, y, ai] = e;
    const aiName = ({ c: 'charge', g: 'guard', b: 'boss' } as Record<string, EnemyAi>)[ai];
    const b = S.BOSSES[cid];
    const uid = cid + '#' + ++st.eseq;
    if (b) {
      const s = b.stats;
      return {
        uid, id: cid, team: 'enemy', name: b.name, cls: b.cls, sprite: b.sprite || cid, portrait: b.sprite || cid, boss: true,
        lv: b.lv, exp: 0, maxhp: s[0], hp: s[0], pow: s[1], skl: s[2], spd: s[3], def: s[4], res: s[5],
        mov: b.mov, weapon: enemyWeapon(b.weapon), ...(milestone() && {bonus: 0}), armor: !!b.armor, ai: aiName, x, y, acted: false, alive: true,
      };
    }
    const c = S.ENEMY_CLASSES[cid];
    // LAB の実験(stages[].enemyLvUp): 能力はレベル+N で決めるが、経験値は元のレベルで計算する(expLv)
    const up = st.stage.enemyLvUp || 0, elv = lv + up;
    const st6 = c.base.map((v, i) => Math.round(v + c.grow[i] * (elv - 1)));
    return {
      uid, id: cid, team: 'enemy', name: c.name, cls: c.name, sprite: c.sprite, portrait: null,
      lv: elv, ...(up ? { expLv: lv } : {}), exp: 0, maxhp: st6[0], hp: st6[0], pow: st6[1], skl: st6[2], spd: st6[3], def: st6[4], res: st6[5],
      mov: c.mov, weapon: enemyWeapon(c.weapons[stageIdx >= 2 ? 1 : 0]), ...(milestone() && {bonus: bonusAt(c,stageIdx >= 2 ? 1 : 0)}), armor: !!c.armor, ai: aiName, x, y, acted: false, alive: true,
    };
  }

  const terrain = (st: BattleState, x: number, y: number): Terrain => (x < 0 || y < 0 || x >= st.w || y >= st.h ? S.TERRAIN['#'] : S.TERRAIN[st.stage.map[y][x]]);
  const unitAt = (st: BattleState, x: number, y: number): Unit | null => st.units.find((u) => u.alive && u.x === x && u.y === y) || null;
  const alive = (st: BattleState, team: UnitTeam): Unit[] => st.units.filter((u) => u.alive && u.team === team);
  const lord = (st: BattleState): Unit => st.units.find((u) => u.lord) as Unit;

  function freeTileNear(st: BattleState, x: number, y: number): [number, number] | null {
    for (let r = 0; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.abs(dx) + Math.abs(dy) !== r) continue;
      const tx = x + dx, ty = y + dy;
      if (terrain(st, tx, ty).cost < 99 && !unitAt(st, tx, ty)) return [tx, ty];
    }
    return null;
  }

  // seed を指定すると戦闘中の乱数(命中・必殺・成長・盾)がすべて再現可能になる
  function createBattle(stageIdx: number, roster: RosterEntry[], seed?: number): BattleState {
    const stage = S.STAGES[stageIdx];
    const tier = tierFor(stageIdx);
    if (seed === undefined) seed = Math.floor(Math.random() * 2147483647);
    const st: BattleState = { stageIdx, stage, turn: 1, phase: 'player', units: [], bossDefeated: false, w: stage.map[0].length, h: stage.map.length, seed, rng: makeRng(seed), log: [], eseq: 0 };
    const lordId = S.CHAR_ORDER.find((id) => S.CHARS[id].lord) as string;
    // 未加入キャラは出撃させない。並びは設定の order に揃える
    const deploy = roster.filter((r) => S.CHARS[r.id] && S.CHARS[r.id].joinStage <= stageIdx + 1).sort((a, b) => S.CHAR_ORDER.indexOf(a.id) - S.CHAR_ORDER.indexOf(b.id));
    for (const r of deploy) {
      let pos: [number, number] | null = stage.players[r.id];
      if (!pos || unitAt(st, pos[0], pos[1])) { const base = stage.players[lordId] || [0, 0]; pos = freeTileNear(st, base[0], base[1]); }
      if (pos) st.units.push(playerUnit(r, tier, pos, stageIdx));
    }
    stage.enemies.forEach((e) => st.units.push(enemyUnit(st, e, stageIdx)));
    if (stageIdx > 0 && tier !== tierFor(stageIdx - 1)) for (const u of alive(st, 'player')) {
      if (!milestone()) st.log.push({ type: 'weapon', t: 1, unit: u.uid, weapon: u.weapon.name });
      else if (u.bonus !== bonusAt(S.CHARS[u.id], tierFor(stageIdx-1))) st.log.push({ type: 'milestone', t: 1, unit: u.uid, bonus: u.bonus! });
    }
    st.log.push({ type: 'turn', t: 1, alive: alive(st, 'player').map((u) => u.uid) });
    return st;
  }

  function moveCost(st: BattleState, u: Mover, x: number, y: number): number {
    const block = st.stage.enemyBlock;
    if (u.team === 'enemy' && block && block.x === x && block.y === y) return Infinity;
    const t = terrain(st, x, y);
    if (t.cost >= 99 || (t.noArmor && u.armor)) return Infinity;
    return t.cost;
  }

  // ZOC(rules.fionaZoc): zoc 持ちユニットの上下左右4マス。team(移動する側)から見た相手のZOCマスを返す。
  // 戦闘不能になった持ち主のZOCは含まれない
  function zocTiles(st: BattleState, team: UnitTeam): Set<string> {
    const set = new Set<string>();
    if (!R().fionaZoc) return set;
    for (const h of st.units) {
      if (!h.alive || !h.zoc || h.team === team) continue;
      for (const [dx, dy] of DIRS) { const x = h.x + dx, y = h.y + dy; if (terrain(st, x, y).cost < 99) set.add(key(x, y)); }
    }
    return set;
  }

  // 移動可能範囲: Map(key -> {x,y,cost,prev}) ※味方はすり抜け可・停止不可
  // 相手のZOCマスには進入できるが、そこで移動終了(その先へは進めない)。ZOC内から移動を始める場合は離脱できる。
  // 手動操作・危険範囲・敵AI・自動シミュレーションはすべてこの関数を通る
  function reachable(st: BattleState, u: Mover, opts?: ReachOptions): ReachMap {
    opts = opts || {};
    const maxMove = opts.unlimited ? 999 : u.mov;
    const zoc = opts.ignoreUnits ? null : zocTiles(st, u.team);
    const res: ReachMap = new Map();
    res.set(key(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: null });
    const open = [{ x: u.x, y: u.y, cost: 0 }];
    while (open.length) {
      open.sort((a, b) => a.cost - b.cost);
      const cur = open.shift()!;
      if (cur.cost > res.get(key(cur.x, cur.y))!.cost) continue;
      if (zoc && zoc.size && (cur.x !== u.x || cur.y !== u.y) && zoc.has(key(cur.x, cur.y))) continue;
      for (const [dx, dy] of DIRS) {
        const nx = cur.x + dx, ny = cur.y + dy;
        const c = moveCost(st, u, nx, ny);
        if (c === Infinity) continue;
        if (!opts.ignoreUnits) { const o = unitAt(st, nx, ny); if (o && o.team !== u.team) continue; }
        const nc = cur.cost + c;
        if (nc > maxMove) continue;
        const k = key(nx, ny);
        if (!res.has(k) || res.get(k)!.cost > nc) { res.set(k, { x: nx, y: ny, cost: nc, prev: key(cur.x, cur.y) }); open.push({ x: nx, y: ny, cost: nc }); }
      }
    }
    return res;
  }
  const canStop = (st: BattleState, u: unknown, x: number, y: number): boolean => { const o = unitAt(st, x, y); return !o || o === u; };
  function pathTo(reach: ReachMap, x: number, y: number): { x: number; y: number }[] {
    const path: { x: number; y: number }[] = []; let k: string | null = key(x, y);
    while (k) { const n: ReachNode | undefined = reach.get(k); if (!n) break; path.unshift({ x: n.x, y: n.y }); k = n.prev; }
    return path;
  }

  // 能動攻撃(と杖)の射程。反撃は weapon.crmin〜crmax で別に判定する
  const inRange = (w: Pick<Weapon, 'rmin' | 'rmax'>, d: number): boolean => d >= w.rmin && d <= w.rmax;
  // (x,y)から武器が届くマス一覧
  function rangeTiles(st: BattleState, x: number, y: number, w: Pick<Weapon, 'rmin' | 'rmax'>): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = [];
    for (let dy = -w.rmax; dy <= w.rmax; dy++) for (let dx = -w.rmax; dx <= w.rmax; dx++) {
      const d = Math.abs(dx) + Math.abs(dy), tx = x + dx, ty = y + dy;
      if (d >= w.rmin && d <= w.rmax && tx >= 0 && ty >= 0 && tx < st.w && ty < st.h) out.push({ x: tx, y: ty });
    }
    return out;
  }

  const passive = (u: Unit, id: PassiveId): Passive | null => (u.passive && u.passive.id === id ? u.passive : null);
  function aura(st: BattleState, u: Unit, x: number, y: number): number {
    if (u.team !== 'player' || u.lord) return 0;
    const l = lord(st), p = l && passive(l, 'banner');
    return p && l.alive && dist(x, y, l.x, l.y) <= p.range! ? p.value! : 0;
  }
  // 大盾の守り: 大盾(adjDef / adjRes を設定したもの)を持つ味方が隣にいれば、守備 / 魔防に加算(本人には付かない。複数いても大きい方だけ)
  function guard(st: BattleState, u: Unit, key: 'adjDef' | 'adjRes'): number {
    let best = 0;
    for (const g of st.units) {
      if (g === u || !g.alive || g.team !== u.team) continue;
      const p = passive(g, 'shield'), v = p ? p[key] : 0;
      if (v && dist(u.x, u.y, g.x, g.y) === 1) best = Math.max(best, v);
    }
    return best;
  }

  // ---------- 連携・支援(LAB の実験ルール) ----------
  // ① 挟み撃ち: d の隣に、a の味方(a 以外)がいる。味方だけ(敵には効かない。2026-12-20)
  const flanked = (st: BattleState, a: Unit, d: Unit): boolean =>
    !!R().flank && a.team === 'player' && st.units.some((g) => g.alive && g !== a && g !== d && g.team === a.team && dist(g.x, g.y, d.x, d.y) === 1);
  // ③ 支援: 絆の段階
  const bondKey = (a: Unit, b: Unit): string => [a.id, b.id].sort().join('|');
  function bond(st: BattleState, a: Unit, b: Unit): { rank: number; pts: number } {
    const bonds = (st.bonds ||= {}), k = bondKey(a, b);
    return (bonds[k] ||= { rank: supportStartRank(st.stageIdx), pts: 0 });
  }
  /** u が (x,y) にいる時の支援の命中・回避の加算(2マス以内の味方のうち、絆がいちばん高い1人ぶん) */
  function supportBonus(st: BattleState, u: Unit, x: number, y: number): number {
    if (!R().support || u.team !== 'player') return 0;
    let best = 0;
    for (const g of st.units) if (g !== u && g.alive && g.team === 'player' && dist(x, y, g.x, g.y) <= SUPPORT_RANGE) best = Math.max(best, bond(st, u, g).rank);
    return best * SUPPORT_STEP;
  }
  /** 戦った味方 p と、その隣にいる味方の絆を育てる */
  function growBonds(st: BattleState, p: Unit): void {
    if (!R().support || p.team !== 'player') return;
    for (const g of st.units) {
      if (g === p || !g.alive || g.team !== 'player' || dist(p.x, p.y, g.x, g.y) !== 1) continue;
      const b = bond(st, p, g);
      if (b.rank >= SUPPORT_MAX) continue;
      if (++b.pts >= SUPPORT_PTS) { b.pts = 0; b.rank++; st.log.push({ type: 'support', t: st.turn, a: p.uid, b: g.uid, rank: b.rank }); }
    }
  }
  /** a と b の絆の段階(0〜3。支援が OFF なら 0) */
  const bondRank = (st: BattleState, a: Unit, b: Unit): number => (R().support && a.team === 'player' && b.team === 'player' && a !== b ? bond(st, a, b).rank : 0);
  // ② 連携攻撃: a が d を攻撃した後に追い打ちする味方と、その攻撃
  function linkFor(st: BattleState, a: Unit, d: Unit): { unit: Unit; s: StrikeForecast } | null {
    if (!R().link || a.team !== 'player' || !d.alive) return null;
    let best: { unit: Unit; s: StrikeForecast } | null = null;
    for (const g of st.units) {
      if (g === a || !g.alive || g.team !== 'player' || g.weapon.type === 'staff' || !inRange(g.weapon, dist(g.x, g.y, d.x, d.y))) continue;
      const f = strike(st, g, d, g.x, g.y, false), dmg = Math.floor(f.dmg * LINK_RATE);
      if (dmg > 0 && (!best || dmg > best.s.dmg)) best = { unit: g, s: { ...f, dmg, critDmg: dmg, hit: 100, crit: 0, double: false } };
    }
    return best;
  }

  // 片側の攻撃性能。initiating=自分から仕掛けた側か
  function strike(st: BattleState, a: Unit, d: Unit, ax: number, ay: number, initiating: boolean): StrikeForecast {
    const r = R(), w = a.weapon, aP = a.team === 'player';
    const tri = r.triangle ? triangle(w.type, d.weapon.type) : 0;
    const tt = terrain(st, d.x, d.y);
    const focus = passive(a, 'focus'), snipe = passive(a, 'snipe'), keen = passive(a, 'crit');
    const fl = flanked(st, a, d) ? 1 : 0; // ① 挟み撃ち(rules.flank)
    const atk = atkBase(a) + tri + (focus && initiating ? focus.value! : 0) + fl * FLANK_DMG;
    const mit = (w.magic ? d.res + guard(st, d, 'adjRes') : d.def + guard(st, d, 'adjDef')) + tt.def;
    const dmg = Math.max(0, atk - mit);
    let hit = w.hit + a.skl * 2 + tri * 15 + aura(st, a, ax, ay) + (snipe && initiating ? snipe.value! : 0) + fl * FLANK_HIT + supportBonus(st, a, ax, ay);
    hit -= d.spd * 2 + tt.avo + aura(st, d, d.x, d.y) + (passive(d,'evade')?.value ?? 0) + supportBonus(st, d, d.x, d.y);
    hit = clamp(Math.round(hit), 0, 100);
    if (aP && r.playerSureHit) hit = 100;                        // 味方必中
    if (!aP && d.team === 'player' && !r.playerEvade) hit = 100; // 味方回避なし
    // 必殺ダメージ: after=(攻撃−防御)×倍率 / before=攻撃×倍率−防御
    const critDmg = r.critOrder === 'before' ? Math.max(0, Math.round(atk * r.critMult) - mit) : Math.round(dmg * r.critMult);
    let crit = w.crit + Math.floor(a.skl / 2) + (keen ? keen.value! : 0) - Math.floor(d.skl / 2) + (initiating ? passive(a,'snipeCrit')?.value ?? 0 : 0);
    crit = critDmg > 0 && (aP ? r.playerCrit : r.enemyCrit) ? clamp(crit, 0, 100) : 0;
    const mayDouble = r.doubleMode !== 'none' && (r.doubleMode === 'both' || initiating) && (aP ? r.playerDouble : r.enemyDouble);
    return { dmg, critDmg, hit, crit, double: mayDouble && a.spd - d.spd >= r.doubleSpd, tri };
  }

  // 戦闘予測。aが(ax,ay)からdを攻撃する
  function forecast(st: BattleState, a: Unit, d: Unit, ax?: number, ay?: number): Forecast {
    if (ax === undefined || ay === undefined) { ax = a.x; ay = a.y; }
    const ox = a.x, oy = a.y; a.x = ax; a.y = ay; // 地形補正を攻撃位置で計算するため一時移動
    const dd = dist(ax, ay, d.x, d.y);
    const A = strike(st, a, d, ax, ay, true);
    const canCounter = d.weapon.type !== 'staff' && dd >= d.weapon.crmin && dd <= d.weapon.crmax; // 反撃は反撃射程で判定
    const D = canCounter ? strike(st, d, a, d.x, d.y, false) : null;
    a.x = ox; a.y = oy;
    return { a: A, d: D };
  }

  // 経験値。active=味方が自分から攻撃した戦闘か(false なら反撃での獲得)
  function expFor(p: { lv: number }, e: { lv: number; expLv?: number; boss?: boolean }, dealt: boolean | undefined, killed: boolean, active?: boolean): number {
    const x = X(); let v: number;
    const elv = e.expLv ?? e.lv; // 経験値の計算に使う敵のレベル(enemyLvUp で上げる前)
    if (killed) v = clamp(x.killBase + (elv - p.lv) * x.killLvCoef, x.killMin, x.killMax) + (e.boss ? x.bossBonus : 0);
    else if (dealt) v = clamp(x.hitBase + (elv - p.lv) * x.hitLvCoef, x.hitMin, x.hitMax);
    else v = x.miss;
    return Math.max(0, Math.round((v * (active === false ? x.counterRate : x.activeRate)) / 100));
  }

  // st を渡すとログに記録する。src は 'combat' | 'heal'
  function addExp(u: Unit, amt: number, rng: Rng, st?: BattleState | null, src?: 'combat' | 'heal'): LevelUp[] {
    const ups: LevelUp[] = [], maxLv = X().maxLv, c = S.CHARS[u.id];
    if (u.lv >= maxLv) return ups;
    u.exp += amt;
    while (u.exp >= 100 && u.lv < maxLv) {
      u.exp -= 100; u.lv++;
      const gains = [0, 0, 0, 0, 0, 0];
      if (R().growth === 'fixed') c.grow.forEach((_p, i) => { gains[i] = fixedBonus(c, i, u.lv) - fixedBonus(c, i, u.lv - 1); });
      else {
        c.grow.forEach((p, i) => { if (rng() * 100 < p) gains[i] = 1; });
        if (!gains.some(Boolean)) gains[0] = 1;
      }
      S.STAT_KEYS.forEach((k, i) => { u[k] += gains[i]; });
      u.hp += gains[0];
      ups.push({ lv: u.lv, gains });
    }
    if (u.lv >= maxLv) u.exp = 0;
    if (st) {
      st.log.push({ type: 'exp', t: st.turn, unit: u.uid, amt, src: src || 'combat', lv: u.lv, exp: u.exp });
      for (const up of ups) st.log.push({ type: 'levelup', t: st.turn, unit: u.uid, lv: up.lv, gains: up.gains });
    }
    return ups;
  }

  // 1回の攻撃を解決する関数を作る。events に結果を足し、dealt にダメージを与えたかを記録する。
  // sure: 奥義の攻撃(乱数を使わない。命中・必殺は forecast の値が 100 か 0 かで決まり、大盾の判定もしない)
  function striker(st: BattleState, roll: Rng, events: StrikeEvent[], dealt: Map<Unit, boolean>) {
    // role: active=能動攻撃 / counter=反撃 / follow=能動側の追撃 / counterFollow=反撃側の追撃
    return (att: Unit, tgt: Unit, s: StrikeForecast, role: StrikeRole, sure?: boolean) => {
      if (!att.alive || !tgt.alive) return;
      const r = sure ? (s.hit >= 100 ? 0 : 100) : ((roll() + roll()) / 2) * 100;
      const ev: StrikeEvent = { att, tgt, role, hit: r < s.hit, crit: false, dmg: 0, shield: false };
      if (ev.hit) {
        ev.crit = sure ? s.crit >= 100 : roll() * 100 < s.crit;
        ev.dmg = ev.crit ? s.critDmg : s.dmg;
        const sh = R().shieldPassive && passive(tgt, 'shield');
        const shChance = sh ? (att.weapon.magic && sh.magicChance !== undefined ? sh.magicChance : sh.chance!) : 0; // 魔法には別の発動率(設定した時だけ)
        if (tgt.bulwark && ev.dmg > 0) { const p = passive(tgt, 'shield'); ev.shield = true; ev.dmg = Math.floor((ev.dmg * (100 - (p?.reduce ?? 50))) / 100); } // 不落の大盾: 必ず発動
        else if (!sure && sh && ev.dmg > 0 && roll() * 100 < shChance) { ev.shield = true; ev.dmg = Math.floor((ev.dmg * (100 - sh.reduce!)) / 100); }
        ev.dmg = Math.min(ev.dmg, tgt.hp);
        tgt.hp -= ev.dmg;
        if (ev.dmg > 0) dealt.set(att, true);
        if (tgt.hp <= 0) { tgt.alive = false; ev.kill = true; if (tgt.boss) st.bossDefeated = true; }
      }
      ev.tgtHp = tgt.hp;
      events.push(ev);
      st.log.push({ type: 'strike', t: st.turn, ph: st.phase, att: att.uid, tgt: tgt.uid, role, hit: ev.hit, crit: ev.crit, shield: ev.shield, dmg: ev.dmg, hp: tgt.hp, kill: !!ev.kill });
      if (ev.kill && tgt.team === 'player') st.log.push({ type: 'retreat', t: st.turn, unit: tgt.uid, by: att.uid });
    };
  }
  // 戦闘後の経験値(味方が加わっている時だけ)
  function combatExp(st: BattleState, a: Unit, d: Unit, dealt: Map<Unit, boolean>, roll: Rng): ExpResult | null {
    const p = a.team === 'player' ? a : d.team === 'player' ? d : null;
    const e = p === a ? d : a;
    if (!p || !p.alive) return null;
    const amt = expFor(p, e, dealt.get(p), !e.alive, p === a);
    const before = { lv: p.lv, exp: p.exp };
    return { unit: p, amt, before, ups: addExp(p, amt, roll, st, 'combat') };
  }

  // 不落の大盾: 敵が、効果中の大盾の隣にいる味方を攻撃した時は、大盾が代わりに受ける。受ける相手を返す
  // 改訂版(rules.combo2): 白銀の誓剣の大盾はリリアだけを(bulwarkOnly)、椿の見守る庭のローザはエリスだけを(coverFor)かばう。
  // かばった相手からさらに別の人がかばうことはない(呼ぶのは1回の攻撃につき1回だけ)
  function coverFor(st: BattleState, a: Pick<Unit, 'team'>, d: Unit): Unit {
    if (a.team !== 'enemy' || d.bulwark) return d;
    const g = st.units.find((g) => g.alive && g.bulwark && g !== d && g.team === d.team && dist(g.x, g.y, d.x, d.y) === 1 && (!g.bulwarkOnly || g.bulwarkOnly.includes(d.uid)));
    if (g) return g;
    return st.units.find((g) => g.alive && g.coverFor === d.uid && g !== d && g.team === d.team && dist(g.x, g.y, d.x, d.y) === 1) || d;
  }
  /** かばった技の名前(改訂版だけ。旧版の不落の大盾は undefined で、ログの形を今までと同じにする) */
  function coverArt(cover: Unit, d: Unit): string | undefined {
    if (cover.coverFor === d.uid && !cover.bulwark) return TECH2.C12.name;
    if (cover.bulwarkOnly) return TECH2.C03.name;
    return cover.bulwark && R().art2 ? ART2.bulwark.name : undefined;
  }

  function resolveCombat(st: BattleState, a: Unit, d: Unit, rng?: Rng): CombatResult {
    const roll: Rng = rng || st.rng;
    const cover = coverFor(st, a, d);
    let byCover = false; // 椿の見守る庭: ローザがかばった攻撃は必ず回避する
    if (cover !== d) {
      const art = coverArt(cover, d); byCover = cover.coverFor === d.uid && !cover.bulwark;
      st.log.push({ type: 'cover', t: st.turn, unit: cover.uid, for: d.uid, by: a.uid, ...(art ? { art } : {}) }); d = cover;
    }
    else if (R().guardSwap && a.team === 'enemy' && d.team === 'player') { // ⑤ 守りの交代
      let g: Unit | null = null;
      for (const o of st.units) if (o !== d && o.alive && o.team === d.team && o.hp > d.hp && dist(o.x, o.y, d.x, d.y) === 1 && (!g || o.hp > g.hp)) g = o;
      if (g && roll() * 100 < GUARD_SWAP_CHANCE) { st.log.push({ type: 'cover', t: st.turn, unit: g.uid, for: d.uid, by: a.uid, swap: true }); d = g; }
    }
    const f = forecast(st, a, d);
    const events: StrikeEvent[] = [];
    const dealt = new Map<Unit, boolean>([[a, false], [d, false]]);
    const doStrike = striker(st, roll, events, dealt);
    // 改訂版の守り(確定回避・特殊反撃・構えの必殺)。効果の項目が無ければ今までと同じ処理・同じ乱数の使い方
    const two = a.team === 'enemy' && d.team === 'player' && (!!d.stance || byCover || !!d.bulwarkCounter);
    const special = two ? artCounterFor(st, a, d) : null;
    const hitD = (s: StrikeForecast, role: StrikeRole) => { if (a.alive && d.alive) doStrike(a, d, two ? evadeAdj(st, a, d, s, byCover) : s, role); };
    hitD(f.a, 'active');
    if (special) { st.log.push({ type: 'artCounter', t: st.turn, unit: special.unit.uid, for: d.uid, by: a.uid }); doStrike(special.unit, a, special.s, 'counter', true); }
    else if (f.d) {
      const sureCrit = two && d.stance && d.stance.crit && f.d.critDmg > 0; // 紅椿(構え): 最初に成立する反撃は必ず必殺
      const n = events.length;
      doStrike(d, a, sureCrit ? { ...f.d, crit: 100 } : f.d, 'counter');
      if (sureCrit && events[n] && events[n].hit) d.stance!.crit = false;
    }
    if (f.a.double) hitD(f.a, 'follow');
    else if (!special && f.d && f.d.double) doStrike(d, a, f.d, 'counterFollow');
    if (a.alive) { const lk = linkFor(st, a, d); if (lk) doStrike(lk.unit, d, lk.s, 'link', true); } // ② 連携攻撃
    if (d.ai === 'guard') d.ai = 'charge';
    for (const p of [a, d]) if (p.alive) growBonds(st, p); // ③ 支援
    return { forecast: f, events, exp: combatExp(st, a, d, dealt, roll), defender: d };
  }

  // ---------- 奥義(rules.art) ----------
  /** u が今使える奥義(ルールが OFF・敵・使用済み・奥義のない常時スキルなら null) */
  function artOf(u: Unit): ArtDef | null {
    if (!R().art || u.team !== 'player' || u.artUsed || !u.alive || !u.skill) return null;
    const id = ART_BY_PASSIVE[u.skill];
    return id ? ARTS[id] : null;
  }
  const artRange = (u: Unit, art: ArtDef): [number, number] => art.range || [u.weapon.rmin, u.weapon.rmax];
  /** (x,y) に立った u が奥義で選べる相手。自分が対象の奥義は、効果のある時だけ [u] */
  function artTargets(st: BattleState, u: Unit, x?: number, y?: number): Unit[] {
    const art = artOf(u); if (!art || R().art2) return []; // 改訂版(rules.art2)では techOptions を使う
    if (x === undefined || y === undefined) { x = u.x; y = u.y; }
    const ux = x, uy = y, [lo, hi] = artRange(u, art), within = (t: Unit) => { const d = dist(ux, uy, t.x, t.y); return d >= lo && d <= hi; };
    if (art.target === 'ally') return alive(st, 'player').filter((t) => t !== u && t.acted && within(t));
    if (art.target === 'enemy') return u.weapon.type === 'staff' ? [] : alive(st, 'enemy').filter(within);
    if (art.id === 'sanctuary') return alive(st, 'player').some((t) => t.hp < t.maxhp && (t === u || dist(ux, uy, t.x, t.y) <= ART_AREA)) ? [u] : [];
    if (art.id === 'bulwark') return [u];
    return [];
  }
  const splashOf = (st: BattleState, art: ArtDef, t: Unit): Unit[] => art.id === 'inferno' ? alive(st, t.team).filter((e) => e !== t && dist(e.x, e.y, t.x, t.y) === 1) : [];
  /** 紅蓮で巻き込む敵(狙った敵の上下左右) */
  function artSplash(st: BattleState, u: Unit, t: Unit): Unit[] { const art = artOf(u); return art ? splashOf(st, art, t) : []; }
  /** 攻撃の奥義の予測。u が (x,y) から t を狙う。反撃は紅椿だけ */
  function artForecast(st: BattleState, u: Unit, t: Unit, x?: number, y?: number): Forecast {
    const art = artOf(u);
    if (!art || art.target !== 'enemy') throw new Error(`${u.name}: 攻撃の奥義を使えない`);
    return forecastArt(st, art, u, t, x, y);
  }
  function forecastArt(st: BattleState, art: ArtDef, u: Unit, t: Unit, x?: number, y?: number): Forecast {
    const f = forecast(st, u, t, x, y);
    if (art.id === 'camellia') return { a: { ...f.a, hit: 100, crit: f.a.critDmg > 0 ? 100 : 0, dmg: f.a.critDmg, double: false }, d: f.d };
    const dmg = art.id === 'inferno' ? Math.floor(f.a.dmg * INFERNO_RATE) : f.a.dmg;
    return { a: { ...f.a, dmg, critDmg: dmg, hit: 100, crit: 0, double: false }, d: null };
  }
  // ④ 合体奥義(rules.combo と rules.art)
  /** (x,y) に立った u と合体奥義を使える相手: 隣にいる、まだ行動していない、奥義を残している味方 */
  function comboPartners(st: BattleState, u: Unit, x?: number, y?: number): Unit[] {
    if (!R().combo || R().combo2 || !artOf(u)) return []; // 改訂版(rules.combo2)では techOptions を使う
    if (x === undefined || y === undefined) { x = u.x; y = u.y; }
    const ux = x, uy = y;
    return alive(st, 'player').filter((g) => g !== u && !g.acted && !!artOf(g) && dist(ux, uy, g.x, g.y) === 1);
  }
  /** 合体奥義で狙える敵(u の武器の射程。杖の人は相方にだけなれる) */
  function comboTargets(st: BattleState, u: Unit, x?: number, y?: number): Unit[] {
    if (x === undefined || y === undefined) { x = u.x; y = u.y; }
    const ux = x, uy = y;
    if (u.weapon.type === 'staff' || !comboPartners(st, u, ux, uy).length) return [];
    return alive(st, 'enemy').filter((e) => inRange(u.weapon, dist(ux, uy, e.x, e.y)));
  }
  /** 合体奥義の2つの攻撃(必ず当たる・必殺なし・反撃なし)。a=u、b=相方 */
  function comboForecast(st: BattleState, u: Unit, p: Unit, t: Unit, x?: number, y?: number): { a: StrikeForecast; b: StrikeForecast } {
    const sure = (s: StrikeForecast): StrikeForecast => ({ ...s, critDmg: s.dmg, hit: 100, crit: 0, double: false });
    return { a: sure(forecast(st, u, t, x, y).a), b: sure(strike(st, p, t, p.x, p.y, true)) };
  }
  /** 合体奥義の名前 */
  const comboNameOf = (u: Unit, p: Unit): string => comboName(u.id, p.id);
  /** 合体奥義を使う。2人とも奥義を使ったことになり、相方の行動も終わる(相方の acted を立てる) */
  function useCombo(st: BattleState, u: Unit, p: Unit, t: Unit, rng?: Rng): ArtResult {
    if (!comboPartners(st, u).includes(p)) throw new Error(`${u.name}: ${p.name}とは合体奥義を使えない`);
    if (!comboTargets(st, u).includes(t)) throw new Error(`${u.name}: 合体奥義の対象にできない相手(${t.name})`);
    const roll: Rng = rng || st.rng, f = comboForecast(st, u, p, t);
    u.artUsed = p.artUsed = true; p.acted = true;
    st.log.push({ type: 'combo', t: st.turn, unit: u.uid, partner: p.uid, tgt: t.uid });
    const out: ArtResult = { art: 'combo', user: u, partner: p, target: t, events: [], heals: [], exp: null };
    const dealt = new Map<Unit, boolean>([[u, false], [t, false]]);
    const doStrike = striker(st, roll, out.events, dealt);
    doStrike(u, t, f.a, 'active', true);
    doStrike(p, t, f.b, 'active', true);
    if (t.ai === 'guard') t.ai = 'charge';
    if (f.a.dmg > 0) dealt.set(u, true);
    out.exp = combatExp(st, u, t, dealt, roll);
    for (const q of [u, p]) growBonds(st, q);
    return out;
  }

  /** 奥義を使う(u は今の位置から)。行動の終わりの記録(endAction の 'art')は呼ぶ側が行う */
  function useArt(st: BattleState, u: Unit, target: Unit, rng?: Rng): ArtResult {
    const art = artOf(u);
    if (!art) throw new Error(`${u.name}: 奥義を使えない`);
    if (!artTargets(st, u).includes(target)) throw new Error(`${u.name}: ${art.name}の対象にできない相手(${target.name})`);
    const roll: Rng = rng || st.rng;
    u.artUsed = true;
    st.log.push({ type: 'art', t: st.turn, unit: u.uid, art: art.id, tgt: target.uid });
    const out: ArtResult = { art: art.id, user: u, target, events: [], heals: [], exp: null };
    if (art.id === 'rally') { target.acted = false; return out; }
    if (art.id === 'bulwark') { u.bulwark = true; return out; }
    if (art.id === 'sanctuary') {
      for (const t of alive(st, 'player')) {
        if (t !== u && dist(u.x, u.y, t.x, t.y) > ART_AREA) continue;
        const amt = Math.min(Math.ceil(t.maxhp * SANCTUARY_RATE), t.maxhp - t.hp);
        if (amt <= 0) continue;
        t.hp += amt; out.heals.push({ unit: t, amt });
        st.log.push({ type: 'heal', t: st.turn, unit: u.uid, tgt: t.uid, amt, src: 'art' });
      }
      const before = { lv: u.lv, exp: u.exp }, e = X().heal;
      out.exp = { unit: u, amt: e, before, ups: addExp(u, e, roll, st, 'heal') };
      return out;
    }
    // 攻撃の奥義
    const dealt = new Map<Unit, boolean>([[u, false], [target, false]]);
    const doStrike = striker(st, roll, out.events, dealt);
    const victims = [target, ...splashOf(st, art, target)];
    const fs = victims.map((t) => forecastArt(st, art, u, t)), f = fs[0]; // 先に全員ぶんを予測しておく
    victims.forEach((t, i) => doStrike(u, t, fs[i].a, 'active', true));
    if (art.id === 'camellia' && f.d) { doStrike(target, u, f.d, 'counter'); if (f.d.double) doStrike(target, u, f.d, 'counterFollow'); }
    for (const t of victims) if (t.ai === 'guard') t.ai = 'charge';
    // 経験値は、いちばん経験値の多い相手(倒した敵を優先)から1回だけ
    let best = target;
    for (const t of victims) if (expFor(u, t, true, !t.alive) > expFor(u, best, true, !best.alive)) best = t;
    out.exp = combatExp(st, u, best, dealt, roll);
    return out;
  }

  // ---------- 改訂版の技(rules.art2 / rules.combo2。arts2.ts) ----------
  // 個人奥義と合体奥義は同じ使用権(artUsed)を使う。乱数を使わない(敵フェイズの反撃だけは通常の戦闘と同じ)。
  // 予測(previewTech)は、盤面の写しで実際の処理(execTech)をそのまま動かして作るので、予測と結果が食い違わない。
  const art2On = () => !!(R().art && R().art2);
  const combo2On = () => !!(R().art && R().combo2);
  const techReady = (u: Unit): boolean => u.team === 'player' && u.alive && !u.artUsed;
  /** u の個人奥義(改訂版)。ルールが OFF・使用済みなら null */
  function techOf(u: Unit): Tech2Def | null {
    if (!art2On() || !techReady(u) || !u.skill) return null;
    const id = ART_BY_PASSIVE[u.skill];
    return id ? ART2[id] : null;
  }
  /** (x,y) に立った u と合体奥義(改訂版)を使える相手: 隣にいる、まだ行動していない、奥義を残している味方 */
  function techPartners(st: BattleState, u: Unit, x?: number, y?: number): Unit[] {
    if (!combo2On() || !techReady(u)) return [];
    if (x === undefined || y === undefined) { x = u.x; y = u.y; }
    const ux = x, uy = y;
    return alive(st, 'player').filter((g) => g !== u && !g.acted && techReady(g) && dist(ux, uy, g.x, g.y) === 1 && !!combo2Of(u.id, g.id));
  }
  const onMap = (st: BattleState, x: number, y: number) => x >= 0 && y >= 0 && x < st.w && y < st.h;
  /** 十字(中心と上下左右)・3×3 の範囲。盤面の外は含めない */
  const crossTiles = (st: BattleState, x: number, y: number) => [[0, 0], ...DIRS].map(([dx, dy]) => ({ x: x + dx, y: y + dy })).filter((p) => onMap(st, p.x, p.y));
  const squareTiles = (st: BattleState, x: number, y: number) => { const o: { x: number; y: number }[] = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (onMap(st, x + dx, y + dy)) o.push({ x: x + dx, y: y + dy }); return o; };
  const enemiesOn = (st: BattleState, tiles: { x: number; y: number }[]) => alive(st, 'enemy').filter((e) => tiles.some((p) => p.x === e.x && p.y === e.y));
  const hurt = (t: Unit) => t.alive && t.hp < t.maxhp;
  /** 技の範囲のマス(画面の表示用)。範囲の無い技は空 */
  function techArea(st: BattleState, id: Tech2Id, x: number, y: number): { x: number; y: number }[] {
    if (id === 'inferno2' || id === 'C04' || id === 'C15') return crossTiles(st, x, y);
    if (id === 'C08') return squareTiles(st, x, y);
    return [];
  }
  function withPos<T>(u: Unit, x: number, y: number, fn: () => T): T {
    const ox = u.x, oy = u.y; u.x = x; u.y = y;
    try { return fn(); } finally { u.x = ox; u.y = oy; }
  }
  /** 銀花流星でリリア(L)が踏み込むマス: t の上下左右の空きマスのうち、L が通常の移動で着けるところ。地形の守りが高い所、近い所の順 */
  function leapTile(st: BattleState, L: Unit, t: Unit): { x: number; y: number } | null {
    const reach = reachable(st, L);
    let best: { x: number; y: number } | null = null, bs = -Infinity;
    for (const [dx, dy] of DIRS) {
      const x = t.x + dx, y = t.y + dy, n = reach.get(key(x, y));
      if (!n || !canStop(st, L, x, y)) continue;
      const tt = terrain(st, x, y), sc = (tt.def + tt.avo / 10) * 100 - n.cost;
      if (sc > bs) { bs = sc; best = { x, y }; }
    }
    return best;
  }
  /** 技 def の起点の人(合体奥義は def.origin のキャラクター)と、もう1人 */
  function techSides(def: Tech2Def, u: Unit, p?: Unit): { o: Unit; side: (id: string) => Unit } {
    const side = (id: string): Unit => (u.id === id ? u : p && p.id === id ? p : u);
    return { o: def.origin ? side(def.origin) : u, side };
  }
  const pickOf = (u: Unit): TechPick => ({ x: u.x, y: u.y, unit: u });
  /** 技 def で選べるもの。u(と相方 p)は今の位置で考える */
  function techPicks(st: BattleState, def: Tech2Def, u: Unit, p?: Unit): TechPick[] {
    const { o, side } = techSides(def, u, p);
    const foesAt = (lo: number, hi: number) => (o.weapon.type === 'staff' && def.id === 'meteor2' ? [] : alive(st, 'enemy').filter((e) => { const d = dist(o.x, o.y, e.x, e.y); return d >= lo && d <= hi; })).map(pickOf);
    const inWeapon = () => (o.weapon.type === 'staff' ? [] : alive(st, 'enemy').filter((e) => inRange(o.weapon, dist(o.x, o.y, e.x, e.y))).map(pickOf));
    const self = (ok: boolean) => (ok ? [pickOf(o)] : []);
    const anyHurt = (r: number) => alive(st, 'player').some((t) => hurt(t) && (t === o || dist(o.x, o.y, t.x, t.y) <= r));
    const tilePicks = (lo: number, hi: number, area: (x: number, y: number) => { x: number; y: number }[]) => {
      const out: TechPick[] = [];
      for (let y = 0; y < st.h; y++) for (let x = 0; x < st.w; x++) {
        const d = dist(o.x, o.y, x, y);
        if (d < lo || d > hi || !enemiesOn(st, area(x, y)).length) continue;
        const e = unitAt(st, x, y);
        out.push({ x, y, ...(e && e.team === 'enemy' ? { unit: e } : {}) });
      }
      return out;
    };
    switch (def.id) {
      case 'rally': return alive(st, 'player').filter((t) => t !== u && t.acted && dist(u.x, u.y, t.x, t.y) <= AREA2).map(pickOf);
      case 'meteor2': return foesAt(1, 4);
      case 'sanctuary': return self(anyHurt(AREA2));
      case 'bulwark2': case 'camellia2': return self(true);
      case 'inferno2': return u.weapon.type === 'staff' ? [] : tilePicks(u.weapon.rmin, u.weapon.rmax, (x, y) => crossTiles(st, x, y));
      case 'C01': { const L = side('lilia'); return foesAt(1, 4).filter((pk) => !!leapTile(st, L, pk.unit!)); }
      case 'C02': case 'C03': case 'C04': case 'C05': case 'C09': case 'C15': return inWeapon();
      case 'C06': return alive(st, 'player').filter((a) => {
        const d = dist(o.x, o.y, a.x, a.y);
        return a !== o && d >= 1 && d <= 5 && (hurt(a) || alive(st, 'player').some((n) => n !== a && hurt(n) && dist(n.x, n.y, a.x, a.y) === 1));
      }).map(pickOf);
      case 'C07': return foesAt(2, 6);
      case 'C08': return tilePicks(2, 4, (x, y) => squareTiles(st, x, y));
      case 'C10': case 'C12': case 'C13': case 'C14': return self(true);
      case 'C11': return self(anyHurt(4));
    }
    return [];
  }
  /** (x,y) に立った u が今使える改訂版の技(個人奥義と、相方ごとの合体奥義)。選べるものが無い技は入れない */
  function techOptions(st: BattleState, u: Unit, x?: number, y?: number): TechOption[] {
    if (x === undefined || y === undefined) { x = u.x; y = u.y; }
    const ux = x, uy = y;
    return withPos(u, ux, uy, () => {
      const out: TechOption[] = [];
      const d = techOf(u);
      if (d) { const picks = techPicks(st, d, u); if (picks.length) out.push({ def: d, picks }); }
      for (const p of techPartners(st, u, ux, uy)) {
        const d2 = combo2Of(u.id, p.id)!, picks = techPicks(st, d2, u, p);
        if (picks.length) out.push({ def: d2, partner: p, picks });
      }
      return out;
    });
  }
  const NO_PICK: Partial<Record<Tech2Id, string>> = {
    rally: '2マス以内に行動済みの味方がいない', meteor2: '1〜4マスに敵がいない', sanctuary: '2マス以内に負傷者がいない',
    inferno2: '十字の範囲に敵を入れられるマスがない', C01: '踏み込める空きマスのある敵が1〜4マスにいない', C06: '1〜5マスの味方とその隣に負傷者がいない',
    C07: '2〜6マスに敵がいない', C08: '3×3の範囲に敵を入れられるマスがない', C11: '4マス以内に負傷者がいない',
  };
  /** (x,y) に立った u の、今使えない技とその理由(画面の表示用)。相方は隣にいて合体奥義の組がある味方だけを見る */
  function techBlocked(st: BattleState, u: Unit, x?: number, y?: number): { def: Tech2Def; partner?: Unit; reason: string }[] {
    if (u.team !== 'player' || !R().art) return [];
    if (x === undefined || y === undefined) { x = u.x; y = u.y; }
    const ux = x, uy = y, out: { def: Tech2Def; partner?: Unit; reason: string }[] = [];
    const id = u.skill ? ART_BY_PASSIVE[u.skill] : undefined;
    const usable = new Set(techOptions(st, u, ux, uy).map((o) => o.def.id));
    if (art2On() && id && !usable.has(ART2[id].id)) out.push({ def: ART2[id], reason: u.artUsed ? '奥義は使用済み(この戦闘)' : NO_PICK[ART2[id].id] || '相手がいない' });
    if (combo2On()) for (const g of alive(st, 'player')) {
      const d = g !== u && dist(ux, uy, g.x, g.y) === 1 ? combo2Of(u.id, g.id) : null;
      if (!d || usable.has(d.id)) continue;
      const reason = u.artUsed ? '奥義は使用済み(この戦闘)' : g.acted ? `${g.name}は行動済み` : g.artUsed ? `${g.name}は奥義を使用済み` : NO_PICK[d.id] || '相手がいない';
      out.push({ def: d, partner: g, reason });
    }
    return out;
  }
  /** 技を実際に処理する(u は今の位置から)。行動の終わりの記録(endAction の 'art')と、操作した人の acted は呼ぶ側が行う */
  function execTech(st: BattleState, u: Unit, def: Tech2Def, p: Unit | undefined, pick: TechPick, noExp?: boolean): TechResult {
    const { o, side } = techSides(def, u, p);
    const tgt = pick.unit && pick.unit.alive ? pick.unit : undefined;
    u.artUsed = true;
    if (p) { p.artUsed = true; p.acted = true; }
    st.log.push({ type: 'tech', t: st.turn, unit: u.uid, ...(p ? { partner: p.uid } : {}), id: def.id, x: pick.x, y: pick.y, ...(tgt ? { tgt: tgt.uid } : {}) });
    const out: TechResult = { id: def.id, name: def.name, user: u, ...(p ? { partner: p } : {}), origin: o, pick: { x: pick.x, y: pick.y, ...(tgt ? { unit: tgt } : {}) }, steps: [], events: [], heals: [], exp: null, area: techArea(st, def.id, pick.x, pick.y) };
    const steps: TechStep[] = out.steps, victims = new Set<Unit>(), dealt = new Map<Unit, boolean>();
    const doStrike = striker(st, st.rng, out.events, dealt);
    let healed = false;
    // 必ず当たる攻撃。rate=通常のダメージ(防御・魔防を引いた後)に掛ける倍率。crit=必ず必殺(必殺の計算式は今までと同じ)
    const hit = (att: Unit, t: Unit, rate: number, crit?: boolean) => {
      if (!att.alive || !t.alive) return; // 倒した相手への残りの攻撃は省く
      const fa = forecast(st, att, t).a, dmg = crit ? fa.critDmg : Math.floor(fa.dmg * rate);
      const s: StrikeForecast = { ...fa, dmg, critDmg: dmg, hit: 100, crit: crit && dmg > 0 ? 100 : 0, double: false };
      const n = out.events.length;
      doStrike(att, t, s, 'active', true);
      const ev = out.events[n];
      if (ev) { victims.add(t); steps.push({ k: 'strike', att, tgt: t, dmg: ev.dmg, crit: ev.crit, kill: !!ev.kill, hp: t.hp, rate: crit ? 1 : rate }); }
    };
    const heal = (by: Unit, t: Unit, amt: number) => {
      amt = Math.min(amt, t.maxhp - t.hp);
      if (!t.alive || amt <= 0) return;
      t.hp += amt; healed = true; out.heals.push({ unit: t, amt }); steps.push({ k: 'heal', by, unit: t, amt });
      st.log.push({ type: 'heal', t: st.turn, unit: by.uid, tgt: t.uid, amt, src: 'art' });
    };
    const healArea = (by: Unit, r: number, rate: number) => { for (const t of alive(st, 'player')) if (t === by || dist(by.x, by.y, t.x, t.y) <= r) heal(by, t, Math.ceil(t.maxhp * rate)); };
    const effect = (unit: Unit, text: string) => steps.push({ k: 'effect', unit, text, until: 'enemyPhaseEnd' });
    const fullBulwark = (f: Unit) => { f.bulwark = true; effect(f, `${ART2.bulwark.name}: 隣の味方への攻撃を代わりに受け、大盾が必ず発動`); };
    const canto = (m: Unit) => { if (m.alive) { m.canto = CANTO_MOV; out.canto = m; steps.push({ k: 'canto', unit: m, mov: CANTO_MOV }); } };
    switch (def.id) {
      case 'rally': if (tgt) { tgt.acted = false; out.react = tgt; steps.push({ k: 'react', unit: tgt }); } break;
      case 'meteor2': if (tgt) hit(u, tgt, 1, true); canto(u); break; // 必ず必殺
      case 'sanctuary': healArea(u, AREA2, SANCTUARY_RATE); break;
      case 'bulwark2': fullBulwark(u); break;
      case 'inferno2': for (const e of enemiesOn(st, out.area)) hit(u, e, INFERNO2_RATE); break;
      case 'camellia2': {
        const cap = R().camelliaCap || 0;
        u.stance = { left: cap > 0 ? cap : null, crit: true };
        effect(u, `構え: 反撃できる距離からの攻撃を必ず回避${cap > 0 ? `(${cap}回まで)` : ''}・最初の反撃が必ず必殺`);
        break;
      }
      case 'C01': {
        const M = side('mina'), L = side('lilia');
        if (!tgt) break;
        const land = leapTile(st, L, tgt);
        hit(M, tgt, 1);
        if (tgt.alive && land) {
          const from = { x: L.x, y: L.y };
          if (from.x !== land.x || from.y !== land.y) { L.x = land.x; L.y = land.y; st.log.push({ type: 'leap', t: st.turn, unit: L.uid, from: [from.x, from.y], to: [land.x, land.y] }); steps.push({ k: 'move', unit: L, from, to: land }); }
          hit(L, tgt, 1.5);
        }
        break;
      }
      case 'C02': { const L = side('lilia'), E = side('eris'); if (tgt) hit(L, tgt, 1.5); heal(E, L, L.maxhp - L.hp); if (L.alive) { L.acted = false; out.react = L; steps.push({ k: 'react', unit: L }); } break; }
      case 'C03': {
        const L = side('lilia'), F = side('fiona');
        if (tgt) { hit(L, tgt, 1.5); hit(F, tgt, 1); }
        F.bulwark = true; F.bulwarkOnly = [L.uid]; effect(F, `${L.name}をかばい、大盾が必ず発動`);
        break;
      }
      case 'C04': { const L = side('lilia'), Se = side('serena'); if (tgt) hit(L, tgt, 1.5); for (const e of enemiesOn(st, out.area)) hit(Se, e, 0.8); break; }
      case 'C05': { const L = side('lilia'), Ro = side('rosa'); if (tgt) for (let k = 0; k < 4; k++) hit(k % 2 ? Ro : L, tgt, 0.75); break; }
      case 'C06': {
        const E = side('eris'), a = tgt;
        if (!a) break;
        heal(E, a, a.maxhp - a.hp);
        for (const n of alive(st, 'player')) if (n !== a && dist(n.x, n.y, a.x, a.y) === 1) heal(E, n, Math.ceil(n.maxhp * 0.5));
        break;
      }
      case 'C07': if (tgt) hit(side('mina'), tgt, 1.8); break;
      case 'C08': { const M = side('mina'), Se = side('serena'), vs = enemiesOn(st, out.area); for (const e of vs) hit(M, e, 0.5); for (const e of vs) hit(Se, e, 0.5); break; }
      case 'C09': { const M = side('mina'), Ro = side('rosa'); if (tgt) { hit(M, tgt, 1); hit(Ro, tgt, 1, true); } canto(Ro); break; }
      case 'C10': healArea(side('eris'), AREA2, 0.5); fullBulwark(side('fiona')); break;
      case 'C11': healArea(side('eris'), 4, 0.6); break;
      case 'C12': {
        const E = side('eris'), Ro = side('rosa');
        healArea(E, AREA2, 0.5); Ro.coverFor = E.uid; effect(Ro, `隣にいる間、${E.name}への攻撃を代わりに受け、必ず回避`);
        break;
      }
      case 'C13': case 'C14': {
        const F = side('fiona'), by = side(def.id === 'C13' ? 'serena' : 'rosa');
        fullBulwark(F); F.bulwarkCounter = { by: by.uid, mode: def.id === 'C13' ? 'magic' : 'crit' };
        effect(by, `${F.name}を攻撃した敵に${def.id === 'C13' ? '100%の魔法' : '必ず必殺'}で反撃`);
        break;
      }
      case 'C15': { const Ro = side('rosa'), Se = side('serena'); if (tgt) hit(Ro, tgt, 1, true); for (const e of enemiesOn(st, out.area)) hit(Se, e, 1); break; }
    }
    for (const t of victims) if (t.ai === 'guard') t.ai = 'charge';
    if (!noExp) {
      // 経験値は操作した人(u)だけ。攻撃した技は、いちばん経験値の多い相手(倒した敵を優先)から1回。2人の与えたダメージを合わせて「当てた」とみなす。
      // 回復だけの技は、杖の回復1回ぶん。守りだけの技(白百合・紅椿・紅蓮の城壁・白百合と紅椿)は経験値なし
      if (victims.size) {
        let best: Unit | null = null;
        for (const t of victims) if (!best || expFor(u, t, true, !t.alive) > expFor(u, best, true, !best.alive)) best = t;
        const any = steps.some((s) => s.k === 'strike' && s.dmg > 0);
        out.exp = combatExp(st, u, best!, new Map([[u, any]]), st.rng);
        for (const q of p ? [u, p] : [u]) if (q.alive) growBonds(st, q);
      } else if (healed) {
        const before = { lv: u.lv, exp: u.exp }, e = X().heal;
        out.exp = { unit: u, amt: e, before, ups: addExp(u, e, st.rng, st, 'heal') };
      }
    }
    return out;
  }
  function findTech(st: BattleState, u: Unit, id: Tech2Id, pick: { x: number; y: number }, partner?: Unit): { def: Tech2Def; pick: TechPick } {
    const opt = techOptions(st, u).find((o) => o.def.id === id && o.partner === partner);
    if (!opt) throw new Error(`${u.name}: ${TECH2[id] ? TECH2[id].name : id}を使えない`);
    const pk = opt.picks.find((q) => q.x === pick.x && q.y === pick.y);
    if (!pk) throw new Error(`${u.name}: ${opt.def.name}で選べないマス(${pick.x},${pick.y})`);
    return { def: opt.def, pick: pk };
  }
  /** 改訂版の技を使う(u は今の位置から)。行動の終わりは呼ぶ側: endAction(st, u, 'art') と u.acted。r.react はその後で acted を外す */
  function useTech(st: BattleState, u: Unit, id: Tech2Id, pick: { x: number; y: number }, partner?: Unit): TechResult {
    const f = findTech(st, u, id, pick, partner);
    return execTech(st, u, f.def, partner, f.pick);
  }
  /** 技の予測。盤面の写しで useTech と同じ処理を動かし、結果のユニットを本物に戻して返す(経験値は入れない)。(x,y) を渡すと u がそこにいるとして考える */
  function previewTech(st: BattleState, u: Unit, id: Tech2Id, pick: { x: number; y: number }, partner?: Unit, x?: number, y?: number): TechResult {
    const back = new Map<Unit, Unit>();
    const units = st.units.map((o) => {
      const c: Unit = { ...o, ...(o.stance ? { stance: { ...o.stance } } : {}), ...(o.bulwarkOnly ? { bulwarkOnly: [...o.bulwarkOnly] } : {}), ...(o.bulwarkCounter ? { bulwarkCounter: { ...o.bulwarkCounter } } : {}) };
      back.set(c, o); return c;
    });
    const rng = makeRng(1); rng.setState(st.rng.getState());
    const cs: BattleState = { ...st, units, log: [], rng, ...(st.bonds ? { bonds: JSON.parse(JSON.stringify(st.bonds)) } : {}) };
    const cu = units[st.units.indexOf(u)], cp = partner ? units[st.units.indexOf(partner)] : undefined;
    if (x !== undefined && y !== undefined) { cu.x = x; cu.y = y; }
    const f = findTech(cs, cu, id, pick, cp);
    const r = execTech(cs, cu, f.def, cp, f.pick, true);
    const B = (v: Unit): Unit => back.get(v) || v;
    const steps: TechStep[] = r.steps.map((s) => {
      switch (s.k) {
        case 'strike': return { ...s, att: B(s.att), tgt: B(s.tgt) };
        case 'heal': return { ...s, by: B(s.by), unit: B(s.unit) };
        default: return { ...s, unit: B(s.unit) } as TechStep;
      }
    });
    return {
      ...r, user: u, ...(partner ? { partner } : {}), origin: B(r.origin), pick: { x: r.pick.x, y: r.pick.y, ...(r.pick.unit ? { unit: B(r.pick.unit) } : {}) }, steps,
      events: r.events.map((e) => ({ ...e, att: B(e.att), tgt: B(e.tgt) })), heals: r.heals.map((h) => ({ ...h, unit: B(h.unit) })),
      ...(r.react ? { react: B(r.react) } : {}), ...(r.canto ? { canto: B(r.canto) } : {}),
    };
  }
  /** 再移動の範囲(流星一閃・風舞う紅椿の直後)。移動のルール(地形・ZOC・占有)は通常と同じ */
  function cantoReach(st: BattleState, u: Unit): ReachMap {
    return u.canto ? reachable(st, { x: u.x, y: u.y, mov: u.canto, team: u.team, armor: u.armor }) : new Map();
  }
  function cantoTiles(st: BattleState, u: Unit): { x: number; y: number }[] {
    return [...cantoReach(st, u).values()].filter((n) => canStop(st, u, n.x, n.y)).map((n) => ({ x: n.x, y: n.y }));
  }
  /** 再移動する((x,y) が今の位置なら、その場で終える)。再移動の後は攻撃・回復・道具は使えない(呼ぶ側が行動を終える) */
  function useCanto(st: BattleState, u: Unit, x: number, y: number): void {
    if (!u.canto) throw new Error(`${u.name}: 再移動できない`);
    if (!cantoTiles(st, u).some((p) => p.x === x && p.y === y)) throw new Error(`${u.name}: (${x},${y}) へは再移動できない`);
    st.log.push({ type: 'canto', t: st.turn, unit: u.uid, from: [u.x, u.y], to: [x, y], stay: x === u.x && y === u.y });
    u.x = x; u.y = y; delete u.canto;
  }
  /** 改訂版の守りの確定回避(敵の攻撃1回ぶん)。回避するなら命中0の予測を返し、回数制限があれば1回減らす */
  function evadeAdj(st: BattleState, a: Unit, d: Unit, s: StrikeForecast, byCover: boolean): StrikeForecast {
    if (byCover) { st.log.push({ type: 'evade', t: st.turn, unit: d.uid, by: a.uid, why: 'cover' }); return { ...s, hit: 0 }; }
    const k = d.stance;
    if (!k || d.weapon.type === 'staff') return s;
    const dd = dist(a.x, a.y, d.x, d.y);
    if (dd < d.weapon.crmin || dd > d.weapon.crmax || (k.left !== null && k.left <= 0)) return s; // 反撃できない距離からの攻撃は通常の回避判定
    if (k.left !== null) k.left--;
    st.log.push({ type: 'evade', t: st.turn, unit: d.uid, by: a.uid, why: 'stance' });
    return { ...s, hit: 0 };
  }
  /** 紅蓮の城壁・白百合と紅椿: 受け止めたフィオナ(d)の代わりに反撃する味方と、その攻撃。担当者が倒れている・反撃射程の外なら null(フィオナの通常の反撃) */
  function artCounterFor(st: BattleState, a: Unit, d: Unit): { unit: Unit; s: StrikeForecast } | null {
    const bc = d.bulwarkCounter; if (!bc) return null;
    const P = st.units.find((g) => g.uid === bc.by);
    if (!P || !P.alive || P.weapon.type === 'staff') return null;
    const dd = dist(P.x, P.y, a.x, a.y);
    if (dd < P.weapon.crmin || dd > P.weapon.crmax) return null;
    const sp = strike(st, P, a, P.x, P.y, false), dmg = bc.mode === 'crit' ? sp.critDmg : sp.dmg;
    return { unit: P, s: { ...sp, dmg, critDmg: dmg, hit: 100, crit: bc.mode === 'crit' && dmg > 0 ? 100 : 0, double: false } };
  }

  const healAmount = (h: Unit): number => atkBase(h) + 10;
  // (x,y) に立った杖持ち h が回復できる相手。rules.selfHeal が ON なら HP が減っている自分自身も含む。
  // 手動操作と自動シミュレーションで共通
  function healTargets(st: BattleState, h: Unit, x?: number, y?: number): Unit[] {
    if (h.weapon.type !== 'staff') return [];
    if (x === undefined || y === undefined) { x = h.x; y = h.y; }
    const hx = x, hy = y;
    return alive(st, h.team).filter((a) => a.hp < a.maxhp && (a === h ? !!R().selfHeal : inRange(h.weapon, dist(hx, hy, a.x, a.y))));
  }
  function doHeal(st: BattleState, h: Unit, t: Unit, rng?: Rng): { amt: number; exp: ExpResult } {
    const amt = Math.min(healAmount(h), t.maxhp - t.hp);
    t.hp += amt;
    st.log.push({ type: 'heal', t: st.turn, unit: h.uid, tgt: t.uid, amt, src: 'staff' });
    const before = { lv: h.lv, exp: h.exp }, e = X().heal;
    return { amt, exp: { unit: h, amt: e, before, ups: addExp(h, e, rng || st.rng, st, 'heal') } };
  }
  function usePotion(st: BattleState, u: Unit): number {
    const amt = Math.min(R().potionHeal, u.maxhp - u.hp); u.hp += amt; u.potions!--;
    st.log.push({ type: 'potion', t: st.turn, unit: u.uid, amt });
    return amt;
  }
  // 1ユニットの行動終了を記録する。kind: attack | heal | potion | wait | seize、moved: 移動したか
  function endAction(st: BattleState, u: Unit, kind: ActionKind, moved?: boolean): void { if (u.canto !== undefined) delete u.canto; st.log.push({ type: 'action', t: st.turn, unit: u.uid, kind, moved: !!moved }); }
  // 戦闘終了を記録する(1回だけ)
  function finish(st: BattleState, result: string): void { if (!st.result) { st.result = result; st.log.push({ type: 'end', t: st.turn, result }); } }

  // フェイズ開始処理。回復イベントを返す
  function startPhase(st: BattleState, team: Team): HealEvent[] {
    st.phase = team;
    const heals: HealEvent[] = [];
    st.log.push(team === 'player' ? { type: 'turn', t: st.turn, alive: alive(st, 'player').map((u) => u.uid) } : { type: 'enemyPhase', t: st.turn });
    if (team === 'player') for (const u of st.units) {
      if (u.bulwark) u.bulwark = false; // 不落の大盾は敵フェイズの終わりまで
      // 改訂版の効果も敵フェイズの終わりまで(項目があった時だけ消す)
      if (u.bulwarkOnly) delete u.bulwarkOnly;
      if (u.bulwarkCounter) delete u.bulwarkCounter;
      if (u.stance) delete u.stance;
      if (u.coverFor) delete u.coverFor;
      if (u.canto !== undefined) delete u.canto;
    }
    for (const u of alive(st, team)) {
      u.acted = false;
      const t = terrain(st, u.x, u.y);
      if (t.heal && u.hp < u.maxhp) { const amt = Math.min(Math.ceil(u.maxhp * t.heal), u.maxhp - u.hp); u.hp += amt; heals.push({ unit: u, amt }); st.log.push({ type: 'heal', t: st.turn, unit: u.uid, tgt: u.uid, amt, src: 'terrain' }); }
    }
    if (team === 'player' && R().healPassive) {
      const f = st.units.find((u) => u.alive && passive(u, 'prayer'));
      if (f) for (const u of alive(st, 'player')) {
        if (u !== f && dist(u.x, u.y, f.x, f.y) === 1 && u.hp < u.maxhp) { const amt = Math.min(f.passive!.heal!, u.maxhp - u.hp); u.hp += amt; heals.push({ unit: u, amt }); st.log.push({ type: 'heal', t: st.turn, unit: f.uid, tgt: u.uid, amt, src: 'passive' }); }
      }
    }
    return heals;
  }

  function spawnReinforcements(st: BattleState): Unit[] {
    const out: Unit[] = [];
    for (const r of st.stage.reinforce || []) {
      if (r.turn !== st.turn) continue;
      for (const e of r.units) {
        const pos = freeTileNear(st, e[2], e[3]); if (!pos) continue;
        const u = enemyUnit(st, [e[0], e[1], pos[0], pos[1], e[4]], st.stageIdx);
        u.acted = true; st.units.push(u); out.push(u);
      }
    }
    if (out.length) st.log.push({ type: 'reinforce', t: st.turn, units: out.map((u) => u.uid) });
    return out;
  }
  const pendingReinforce = (st: BattleState): boolean => (st.stage.reinforce || []).some((r) => r.turn > st.turn);

  // 勝敗判定: 'win' | 'lose' | null
  function outcome(st: BattleState): 'win' | 'lose' | null {
    const l = lord(st);
    if (R().lose === 'all' ? !alive(st, 'player').length : !l || !l.alive) return 'lose';
    const o = st.stage.objective;
    if (st.seized) return 'win';
    if (o === 'rout' && !alive(st, 'enemy').length && !pendingReinforce(st)) return 'win';
    if (o === 'boss' && st.bossDefeated) return 'win';
    if (o === 'survive' && (st.bossDefeated || st.turn > st.stage.turns!)) return 'win';
    return null;
  }
  // 制圧は主人公が行う。敗北条件が「全員戦闘不能」で主人公が離脱済みなら誰でも可
  const canSeize = (st: BattleState, u: Unit): boolean => st.stage.objective === 'seize' && u.team === 'player' && (!!u.lord || !lord(st).alive) && terrain(st, u.x, u.y).id === 'throne';
  const lordName = (): string => S.CHARS[S.CHAR_ORDER.find((id) => S.CHARS[id].lord) as string].name;
  const loseText = (): string => (R().lose === 'all' ? '味方が全員戦闘不能' : `${lordName()}が戦闘不能`);
  function objectiveText(st: BattleState): string {
    const o = st.stage.objective;
    if (o === 'rout') return '敵の全滅';
    if (o === 'boss') return '敵将の撃破';
    if (o === 'survive') return `${st.stage.turns}ターン防衛(残り${Math.max(0, st.stage.turns! - st.turn + 1)})`;
    return `${lordName()}で玉座を制圧`;
  }

  // 敵の全攻撃範囲(危険範囲)
  function threatTiles(st: BattleState, u: Unit): Set<string> {
    const set = new Set<string>();
    const reach: Map<string, { x: number; y: number }> = u.ai === 'boss' ? new Map([[key(u.x, u.y), { x: u.x, y: u.y }]]) : reachable(st, u);
    for (const n of reach.values()) {
      if (!canStop(st, u, n.x, n.y)) continue;
      for (const t of rangeTiles(st, n.x, n.y, u.weapon)) set.add(key(t.x, t.y));
    }
    return set;
  }
  function dangerZone(st: BattleState): Set<string> {
    const set = new Set<string>();
    for (const e of alive(st, 'enemy')) for (const k of threatTiles(st, e)) set.add(k);
    return set;
  }

  // 敵AI: {x, y, target, path}
  function planEnemy(st: BattleState, u: Unit): EnemyPlan {
    const foes = alive(st, u.team === 'enemy' ? 'player' : 'enemy');
    const reach: ReachMap = u.ai === 'boss' ? new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: null }]]) : reachable(st, u);
    let best: { score: number; x: number; y: number; target: Unit } | null = null;
    for (const n of reach.values()) {
      if (!canStop(st, u, n.x, n.y)) continue;
      const tt = terrain(st, n.x, n.y);
      for (const f of foes) {
        if (!inRange(u.weapon, dist(n.x, n.y, f.x, f.y))) continue;
        const fc = forecast(st, u, f, n.x, n.y);
        const hits = fc.a.double ? 2 : 1;
        const expd = (fc.a.dmg * hits * fc.a.hit) / 100;
        if (expd <= 0) continue;
        let score = expd + (fc.a.dmg * hits >= f.hp ? (40 * fc.a.hit) / 100 : 0);
        if (fc.d) score -= ((fc.d.dmg * fc.d.hit) / 100) * 0.4; else score += 3;
        score += tt.def + tt.avo / 10 + (f.lord ? 2 : 0) - n.cost * 0.01;
        if (!best || score > best.score) best = { score, x: n.x, y: n.y, target: f };
      }
    }
    if (best) return { x: best.x, y: best.y, target: best.target, path: pathTo(reach, best.x, best.y) };
    if (u.ai !== 'charge' || !foes.length) return { x: u.x, y: u.y, target: null, path: [] };
    // 最も近い相手へ向かう(ユニットを無視した距離場を使う)
    const field = reachable(st, u, { unlimited: true, ignoreUnits: true });
    let tgt: Unit | null = null, td = Infinity;
    for (const f of foes) { const n = field.get(key(f.x, f.y)); if (n && n.cost < td) { td = n.cost; tgt = f; } }
    if (!tgt) return { x: u.x, y: u.y, target: null, path: [] };
    const proxy: Mover = { x: tgt.x, y: tgt.y, mov: 999, team: u.team, armor: u.armor };
    const fromT = reachable(st, proxy, { unlimited: true, ignoreUnits: true });
    let bt: ReachNode | null = null, bd = Infinity;
    for (const n of reach.values()) {
      if (!canStop(st, u, n.x, n.y)) continue;
      const f = fromT.get(key(n.x, n.y)); if (!f) continue;
      const v = f.cost + n.cost * 0.001;
      if (v < bd) { bd = v; bt = n; }
    }
    if (!bt) return { x: u.x, y: u.y, target: null, path: [] };
    return { x: bt.x, y: bt.y, target: null, path: pathTo(reach, bt.x, bt.y) };
  }

  // 戦闘中の成長をロスターに書き戻す
  function syncRoster(st: BattleState, roster: RosterEntry[]): void {
    for (const r of roster) {
      const u = st.units.find((x) => x.uid === r.id); if (!u) continue;
      r.lv = u.lv; r.exp = u.exp; S.STAT_KEYS.forEach((k) => { r[k] = u[k]; });
    }
  }

  return {
    key, dist, makeRng, tierFor, atkBase, fixedBonus, statsAt, newRosterEntry, joinRoster, standardRoster,
    terrain, unitAt, alive, lord, createBattle, zocTiles, reachable, canStop, pathTo, inRange, rangeTiles, triangle,
    forecast, expFor, addExp, resolveCombat, healAmount, healTargets, doHeal, usePotion, endAction, finish,
    startPhase, spawnReinforcements, pendingReinforce, outcome, canSeize, loseText, objectiveText,
    threatTiles, dangerZone, planEnemy, syncRoster,
    coverFor, artOf, artTargets, artSplash, artForecast, useArt,
    bondRank, supportBonus, linkFor, comboPartners, comboTargets, comboForecast, comboNameOf, useCombo,
    techOf, techPartners, techOptions, techBlocked, techArea, leapTile, useTech, previewTech, cantoReach, cantoTiles, useCanto, coverArt,
  };
}
