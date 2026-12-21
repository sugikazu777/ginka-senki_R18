/**
 * legacy-s01 ルールセット: 本編の現行ルール(src/s01/battle.ts の StageOne、src/ep02/battle.ts の HollowBattle、
 * src/s01/ai.ts、画面側 src/s01/main.ts の敵フェイズ進行)を、戦闘定義JSONで動く形に移したもの。
 *
 * 旧コードと同じ結果になることを tests/engine-battle-legacy.test.ts で突き合わせている。
 * 乱数は使わない(旧ルールに乱数がない)。乱数の状態はスナップショットに含めるが、進まない。
 *
 * 旧コードとの対応:
 *   select + previewMove → move / cancelMove → cancelMove / act → attack・skill / wait → wait
 *   undoLastAction → undo / beginEnemy〜finishEnemy(画面側のループ) → endPhase(+ respond)
 */
import {
  deepFreeze, manhattan, posKey, stableHash,
  type ActionCommand, type Battle, type BattleEvent, type BattleResult, type BattleView, type Command, type CommandResult,
  type FlagValue, type Pos, type Prediction, type Prompt, type ReachCell, type Snapshot, type ViewTile,
} from './api';
import { mapSize, validateBattleDef, type BattleDef, type SkillDef } from './defs';
import { makeRng } from '../core';

export interface LegacyUnit extends Pos {
  id: string; name: string; role: string; team: 'ally' | 'enemy';
  hp: number; maxHp: number; atk: number; def: number; res: number;
  hit: null; evade: null;
  move: number; range: number;
  joinRound: number; joined: boolean; acted: boolean; exposed: boolean;
  skill: string | null;
  growth?: { name: string; level: number; exp: number; speed: number };
}
interface Saved {
  unit: string;
  units: LegacyUnit[];
  pendingMove: { id: string; from: Pos } | null;
  charges: Record<string, number>;
  flags: Record<string, FlagValue>;
  lastRetreat: string | null;
}
export interface LegacyState {
  round: number;
  phase: 'ally' | 'enemy' | 'victory' | 'defeat';
  /** 終了時点で動いていた側 */
  side: 'ally' | 'enemy';
  outcome: string | null;
  units: LegacyUnit[];
  pendingMove: { id: string; from: Pos } | null;
  /** 回数制スキルの残り回数(スキルID → 残り) */
  charges: Record<string, number>;
  flags: Record<string, FlagValue>;
  /** 最後に退いた敵(第2話の演出用) */
  lastRetreat: string | null;
  lastAction: Saved | null;
  /** 敵フェイズでまだ動いていない敵(先頭が次に動く) */
  enemyQueue: string[] | null;
  prompt: Prompt | null;
}

export interface LegacyOptions {
  seed?: number;
  /** 前の戦闘から引き継ぐ値(ユニットID → 上書きする項目)。味方だけに適用する */
  party?: Record<string, Partial<Pick<LegacyUnit, 'hp' | 'maxHp' | 'atk' | 'def' | 'res' | 'move' | 'range' | 'growth'>>>;
}

const clone = <T>(v: T): T => structuredClone(v);
const NEIGHBORS = (p: Pos): Pos[] => [{ x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 }];

class Reject extends Error { }
const reject = (reason: string): never => { throw new Reject(reason); };

export function createLegacyBattle(def: BattleDef, opts: LegacyOptions = {}, restore?: Snapshot): Battle {
  const errs = validateBattleDef(def);
  if (errs.length) throw new Error(`戦闘定義 ${def?.id} に問題があります:\n` + errs.join('\n'));
  const { width, height } = mapSize(def.map);
  const tiles: ViewTile[] = [];
  def.map.rows.forEach((row, y) => [...row].forEach((ch, x) => { const t = def.map.legend[ch]; tiles.push({ x, y, kind: t.kind, walk: t.walk, h: t.h }); }));
  deepFreeze(tiles);
  const defHash = stableHash(def);
  const rules = def.rules;
  const tileAt = (p: Pos): ViewTile | undefined => (p.x < 0 || p.y < 0 || p.x >= width || p.y >= height ? undefined : tiles[p.y * width + p.x]);
  const skillOf = (u: LegacyUnit): SkillDef | null => (u.skill ? def.skills[u.skill] ?? null : null);

  const seed = restore ? restore.rng.seed : (opts.seed ?? 1) >>> 0;
  const rng = makeRng(seed);
  let st: LegacyState;

  if (restore) {
    if (restore.schema !== 1 || restore.ruleset !== 'legacy-s01' || restore.battleId !== def.id) throw new Error(`スナップショットはこの戦闘(${def.id})のものではありません`);
    if (restore.defHash !== defHash) throw new Error(`スナップショットの戦闘定義が現在の定義と違います(${restore.defHash} ≠ ${defHash})`);
    rng.setState(restore.rng.state);
    st = clone(restore.state as LegacyState);
  } else {
    const units: LegacyUnit[] = def.units.map((d) => {
      const joinRound = d.joinRound ?? 1;
      const u: LegacyUnit = {
        id: d.id, name: d.name, role: d.role, team: d.team, x: d.x, y: d.y, hp: d.hp, maxHp: d.maxHp ?? d.hp, atk: d.atk, def: d.def, res: d.res ?? 2,
        hit: null, evade: null, move: d.move, range: d.range, joinRound, joined: joinRound === 1, acted: false, exposed: false, skill: d.skill ?? null,
      };
      if (d.growth) u.growth = { name: d.name, level: d.growth.level, exp: d.growth.exp, speed: d.growth.speed };
      const carry = d.team === 'ally' ? opts.party?.[d.id] : undefined;
      if (carry) Object.assign(u, clone(carry));
      return u;
    });
    const charges: Record<string, number> = {};
    for (const [id, s] of Object.entries(def.skills)) if ((s.kind === 'heal' || s.kind === 'intercept') && s.uses != null) charges[id] = s.uses;
    st = { round: 1, phase: 'ally', side: 'ally', outcome: null, units, pendingMove: null, charges, flags: {}, lastRetreat: null, lastAction: null, enemyQueue: null, prompt: null };
  }

  // ---------- 盤面の読み取り(s を変えない) ----------
  const unit = (s: LegacyState, id: string): LegacyUnit | undefined => s.units.find((u) => u.id === id);
  const occupied = (s: LegacyState, p: Pos): LegacyUnit | undefined => s.units.find((u) => u.joined && u.hp > 0 && u.x === p.x && u.y === p.y);
  const living = (s: LegacyState, team: 'ally' | 'enemy'): LegacyUnit[] => s.units.filter((u) => u.team === team && u.joined && u.hp > 0);
  const canAct = (s: LegacyState, u: LegacyUnit | undefined): u is LegacyUnit => !!u && s.phase === 'ally' && u.team === 'ally' && u.joined && u.hp > 0 && !u.acted;

  /** 移動できるマスと経路。味方は味方を通り抜けられるが、そこには止まれない。敵はだれも通り抜けられない */
  function range(s: LegacyState, u: LegacyUnit): Map<string, Pos[]> {
    const paths = new Map<string, Pos[]>([[posKey(u), [{ x: u.x, y: u.y }]]]);
    const queue = [paths.get(posKey(u))!], visited = new Set([posKey(u)]);
    for (const path of queue) {
      if (path.length > u.move) continue;
      for (const next of NEIGHBORS(path[path.length - 1])) {
        const id = posKey(next);
        if (visited.has(id) || !tileAt(next)?.walk) continue;
        const occupant = occupied(s, next);
        if (occupant && (u.team !== 'ally' || occupant.team !== 'ally')) continue;
        visited.add(id);
        const route = [...path, next];
        queue.push(route);
        if (!occupant) paths.set(id, route);
      }
    }
    return paths;
  }

  function targets(s: LegacyState, u: LegacyUnit, kind: 'attack' | 'skill'): LegacyUnit[] {
    const foes = () => s.units.filter((t) => t.joined && t.hp > 0 && manhattan(u, t) <= u.range && manhattan(u, t) >= 1 && t.team !== u.team);
    if (kind === 'attack') return foes();
    const sk = skillOf(u);
    if (!sk) return [];
    if (sk.kind === 'attack') return foes();
    if (sk.kind === 'heal') {
      if (sk.uses != null && !(s.charges[u.skill!] > 0)) return [];
      return s.units.filter((t) => t.joined && t.hp > 0 && manhattan(u, t) <= sk.range[1] && manhattan(u, t) >= sk.range[0] && t.team === u.team && t.hp < t.maxHp);
    }
    return [];
  }

  function prediction(a: LegacyUnit, b: LegacyUnit, kind: 'attack' | 'skill'): Prediction {
    const sk = kind === 'skill' ? skillOf(a) : null;
    if (sk?.kind === 'heal') { const amount = Math.min(sk.amount, b.maxHp - b.hp); return { heal: true, amount, remaining: b.hp + amount, bonus: null }; }
    const defense = sk?.kind === 'attack' && sk.defense === 'res' ? b.res : b.def;
    const amount = Math.min(b.hp, Math.max(rules.minDamage, a.atk - defense) + (b.exposed ? rules.exposedBonus : 0));
    return { heal: false, amount, remaining: b.hp - amount, bonus: b.exposed ? 'exposed' : null };
  }

  const interceptor = (s: LegacyState): LegacyUnit | undefined => s.units.find((u) => skillOf(u)?.kind === 'intercept');
  function canIntercept(s: LegacyState, enemy: LegacyUnit, target: LegacyUnit): boolean {
    const c = interceptor(s);
    return s.phase === 'enemy' && enemy.team === 'enemy' && enemy.joined && enemy.hp > 0 && target.team === 'ally' && target.joined && target.hp > 0
      && !!c && c.joined && c.hp > 0 && target !== c && manhattan(c, target) === 1 && manhattan(enemy, target) === 1 && s.charges[c.skill!] > 0;
  }
  const resting = (s: LegacyState, e: LegacyUnit): boolean => rules.arrivalRest && e.joinRound === s.round && s.round > 1;

  // ---------- 敵AI ----------
  function planEnemy(s: LegacyState, e: LegacyUnit): { to: Pos; target?: LegacyUnit } {
    const ai = def.enemyAi;
    const cells = [...range(s, e).values()].map((p) => p[p.length - 1]);
    const allies = living(s, 'ally');
    if (ai.type === 'seekCell') {
      // 目標マスからの歩数(ユニットは無視)が最も小さいマスへ向かう
      const costs = new Map([[posKey(ai.cell), 0]]);
      const queue = [ai.cell];
      for (let i = 0; i < queue.length; i++) {
        const p = queue[i];
        for (const q of NEIGHBORS(p)) {
          if (!tileAt(q)?.walk || costs.has(posKey(q))) continue;
          costs.set(posKey(q), costs.get(posKey(p))! + 1);
          queue.push(q);
        }
      }
      const best = cells.sort((a, b) => (costs.get(posKey(a)) ?? 999) - (costs.get(posKey(b)) ?? 999))[0];
      return { to: best, target: allies.filter((a) => manhattan(a, best) >= 1 && manhattan(a, best) <= e.range).sort((a, b) => a.hp - b.hp)[0] };
    }
    let best = { to: { x: e.x, y: e.y } as Pos, target: undefined as LegacyUnit | undefined, score: -Infinity };
    for (const p of cells) {
      const target = allies.filter((a) => manhattan(a, p) <= e.range && manhattan(a, p) > 0).sort((a, c) => a.hp - c.hp)[0];
      const score = target
        ? 100 + prediction(e, target, 'attack').amount + (ai.focus && target.id === ai.focus.unit ? ai.focus.bonus : 0)
        : -Math.min(...allies.map((a) => manhattan(a, p))) * 10 - manhattan(e, p) * .1;
      if (score > best.score) best = { to: p, target, score };
    }
    return best;
  }

  // ---------- 盤面を進める処理(s を書き換える。ev に出来事を足す) ----------
  type Emit = (e: BattleEvent) => void;

  function check(s: LegacyState, emit: Emit): void {
    const before = s.phase;
    for (const c of def.checks) {
      let hit = false;
      if (c.type === 'unitDown') hit = (unit(s, c.unit)?.hp ?? 1) <= 0;
      else if (c.type === 'anyAllyDown') hit = s.units.some((u) => u.team === 'ally' && u.joined && u.hp <= 0);
      else if (c.type === 'enemyOnCell') hit = living(s, 'enemy').some((u) => u.x === c.cell.x && u.y === c.cell.y);
      else if (c.type === 'rout') hit = s.units.filter((u) => u.team === 'enemy').every((u) => u.joined && u.hp <= 0);
      if (hit) { s.outcome = c.outcome; s.phase = c.result; break; }
    }
    if ((before === 'ally' || before === 'enemy') && s.phase !== before) emit({ type: 'battleEnded', result: s.phase as BattleResult, outcome: s.outcome! });
  }

  function cancelMove(s: LegacyState, emit: Emit): boolean {
    if (!s.pendingMove) return false;
    const u = unit(s, s.pendingMove.id)!, to = { x: u.x, y: u.y };
    Object.assign(u, s.pendingMove.from);
    emit({ type: 'moveCancelled', unit: u.id, from: to, to: { ...s.pendingMove.from } });
    s.pendingMove = null;
    return true;
  }

  function provisionalMove(s: LegacyState, u: LegacyUnit, to: Pos, emit: Emit, provisional: boolean): void {
    const path = range(s, u).get(posKey(to));
    if (occupied(s, to) || !path) reject(`${u.id} は (${to.x},${to.y}) へ移動できない`);
    const from = { x: u.x, y: u.y };
    s.pendingMove = { id: u.id, from };
    u.x = to.x; u.y = to.y;
    emit({ type: 'moved', unit: u.id, from, to: { x: to.x, y: to.y }, path: path!, provisional });
  }

  function gainExp(s: LegacyState, a: LegacyUnit, amount: number, source: string, emit: Emit): void {
    const x = rules.exp!, g = a.growth!;
    g.exp += amount;
    const gains = { hp: 0, atk: 0, def: 0, speed: 0 };
    const ups: BattleEvent[] = [];
    while (g.exp >= x.perLevel) {
      g.exp -= x.perLevel; g.level++;
      const t = x.tables[a.id] ?? x.tables.default;
      const step = (v: number | number[]) => (Array.isArray(v) ? v[(g.level - 2) % v.length] : v);
      const one = { hp: t.hp, atk: step(t.atk), def: step(t.def), speed: step(t.speed) };
      gains.hp += one.hp; gains.atk += one.atk; gains.def += one.def; gains.speed += one.speed;
      ups.push({ type: 'levelUp', unit: a.id, level: g.level, gains: one });
    }
    a.hp += gains.hp; a.maxHp += gains.hp; a.atk += gains.atk; a.def += gains.def; g.speed += gains.speed;
    emit({ type: 'expGained', unit: a.id, amount, source, level: g.level, exp: g.exp });
    ups.forEach(emit);
  }

  function saveForUndo(s: LegacyState, u: LegacyUnit): void {
    s.lastAction = { unit: u.id, units: clone(s.units), pendingMove: clone(s.pendingMove), charges: clone(s.charges), flags: clone(s.flags), lastRetreat: s.lastRetreat };
  }

  function action(s: LegacyState, cmd: ActionCommand, emit: Emit): void {
    if (cmd.type === 'item' || cmd.type === 'seize' || cmd.type === 'art') reject(`このルールセットに ${cmd.type} はない`);
    const u = unit(s, cmd.unit);
    if (!canAct(s, u)) return reject(`${cmd.unit} は行動できない`);
    // 別のユニットが仮移動中なら戻す(旧画面で別のユニットを選んだ時と同じ)。移動先の指定があれば自分の仮移動もやり直す
    if (s.pendingMove && (cmd.to || s.pendingMove.id !== u.id)) cancelMove(s, emit);
    const origin = s.pendingMove ? s.pendingMove.from : { x: u.x, y: u.y };
    if (cmd.to && (cmd.to.x !== u.x || cmd.to.y !== u.y)) provisionalMove(s, u, cmd.to, emit, false);
    const moved = u.x !== origin.x || u.y !== origin.y;

    if (cmd.type === 'wait') {
      saveForUndo(s, u);
      u.acted = true; s.pendingMove = null;
      emit({ type: 'actionEnded', unit: u.id, action: 'wait', moved });
      return;
    }
    const kind = cmd.type === 'skill' ? 'skill' : 'attack';
    const sk = kind === 'skill' ? skillOf(u) : null;
    if (kind === 'skill' && (!sk || (sk.kind !== 'attack' && sk.kind !== 'heal'))) reject(`${u.id} に使えるスキルがない`);
    const target = cmd.target ? unit(s, cmd.target) : undefined;
    if (!target || !targets(s, u, kind).includes(target)) return reject(`${u.id} は ${cmd.target} を対象にできない`);
    saveForUndo(s, u);
    const p = prediction(u, target, kind);
    target.hp = p.remaining;
    if (p.heal) emit({ type: 'healed', unit: u.id, target: target.id, amount: p.amount, targetHp: target.hp, source: u.skill! });
    else {
      target.exposed = false;
      emit({ type: 'strike', attacker: u.id, target: target.id, role: 'active', skill: kind === 'skill' ? u.skill : null, hit: true, crit: false, shield: false, damage: p.amount, targetHp: target.hp, defeated: target.hp === 0, ...(p.bonus ? { bonus: p.bonus } : {}) });
    }
    if (rules.exp && u.growth && target.team === 'enemy') gainExp(s, u, target.hp === 0 ? rules.exp.kill : rules.exp.hit, target.hp === 0 ? 'kill' : 'hit', emit);
    u.acted = true; s.pendingMove = null;
    if (sk?.kind === 'heal' && sk.uses != null) s.charges[u.skill!]--;
    if (target.team === 'enemy' && target.hp === 0) { s.lastRetreat = target.id; emit({ type: 'unitDefeated', unit: target.id, by: u.id, side: 'enemy' }); }
    emit({ type: 'actionEnded', unit: u.id, action: cmd.type, moved });
    check(s, emit);
    if (s.phase !== 'ally') s.lastAction = null;
  }

  function enemyAttack(s: LegacyState, e: LegacyUnit, target: LegacyUnit, intercept: boolean, emit: Emit): void {
    if (intercept && canIntercept(s, e, target)) {
      const c = interceptor(s)!, sk = skillOf(c) as Extract<SkillDef, { kind: 'intercept' }>;
      s.charges[c.skill!]--;
      if (sk.expose) e.exposed = true;
      emit({ type: 'intercepted', by: c.id, attacker: e.id, target: target.id, skill: c.skill! });
    } else {
      const p = prediction(e, target, 'attack');
      target.hp = p.remaining; target.exposed = false;
      emit({ type: 'strike', attacker: e.id, target: target.id, role: 'active', skill: null, hit: true, crit: false, shield: false, damage: p.amount, targetHp: target.hp, defeated: target.hp === 0, ...(p.bonus ? { bonus: p.bonus } : {}) });
      if (target.hp === 0) emit({ type: 'unitDefeated', unit: target.id, by: e.id, side: 'ally' });
    }
    e.acted = true;
    emit({ type: 'actionEnded', unit: e.id, action: 'attack', moved: false });
    check(s, emit);
  }

  function finishEnemy(s: LegacyState, emit: Emit): void {
    s.enemyQueue = null;
    const hold = def.checks.find((c) => c.type === 'holdRounds' && s.round === c.rounds);
    if (hold) { s.outcome = hold.outcome; s.phase = hold.result; emit({ type: 'battleEnded', result: hold.result, outcome: hold.outcome }); return; }
    s.round++; s.phase = 'ally'; s.side = 'ally';
    emit({ type: 'roundStarted', round: s.round });
    const cap = rules.maxEnemiesOnField ?? null;
    for (const u of s.units) {
      u.acted = false;
      if (u.joined || u.joinRound > s.round) continue;
      if (u.team === 'enemy' && cap !== null && living(s, 'enemy').length >= cap) continue; // 上限に達している間は持ち越す
      const spawn = tiles.filter((t) => t.walk && !occupied(s, t)).sort((a, b) => manhattan(a, u) - manhattan(b, u))[0];
      if (!spawn) continue;
      u.x = spawn.x; u.y = spawn.y;
      if (cap !== null && u.team === 'enemy') u.joinRound = s.round; // 持ち越した増援も、出現したラウンドは行動しない
      u.joined = true;
      emit({ type: 'unitArrived', unit: u.id, side: u.team, at: { x: u.x, y: u.y }, restsThisRound: u.team === 'enemy' && resting(s, u) });
    }
    emit({ type: 'phaseStarted', side: 'ally', round: s.round });
  }

  /** 敵フェイズを、問い合わせが出るか終わるまで進める */
  function runEnemy(s: LegacyState, emit: Emit): void {
    const q = s.enemyQueue!;
    while (q.length) {
      if (s.phase !== 'enemy') break;
      const e = unit(s, q[0])!;
      if (resting(s, e)) { e.acted = true; emit({ type: 'unitRested', unit: e.id, reason: 'arrival' }); q.shift(); continue; }
      const plan = planEnemy(s, e), path = range(s, e).get(posKey(plan.to))!, from = { x: e.x, y: e.y };
      e.x = plan.to.x; e.y = plan.to.y;
      emit({ type: 'moved', unit: e.id, from, to: { x: e.x, y: e.y }, path, provisional: false });
      check(s, emit);
      if (s.phase !== 'enemy') break;
      if (plan.target) {
        if (canIntercept(s, e, plan.target)) {
          const c = interceptor(s)!;
          s.prompt = { type: 'intercept', by: c.id, attacker: e.id, target: plan.target.id, skill: c.skill! };
          emit({ type: 'promptOpened', prompt: { ...s.prompt } });
          return;
        }
        enemyAttack(s, e, plan.target, false, emit);
      } else { e.acted = true; emit({ type: 'actionEnded', unit: e.id, action: 'wait', moved: from.x !== e.x || from.y !== e.y }); }
      q.shift();
    }
    if (s.phase === 'enemy') finishEnemy(s, emit); else s.enemyQueue = null;
  }

  function exec(s: LegacyState, cmd: Command, emit: Emit): void {
    if (s.phase === 'victory' || s.phase === 'defeat') reject('戦闘は終了している');
    if (s.prompt) {
      if (cmd.type !== 'respond') reject('問い合わせに respond で答える必要がある');
      const pr = s.prompt, e = unit(s, pr.attacker)!, t = unit(s, pr.target)!;
      s.prompt = null;
      enemyAttack(s, e, t, (cmd as { accept: boolean }).accept, emit);
      s.enemyQueue!.shift();
      runEnemy(s, emit);
      return;
    }
    if (s.phase !== 'ally') reject('味方フェイズではない');
    switch (cmd.type) {
      case 'respond': return reject('問い合わせは出ていない');
      case 'canto': return reject('このルールセットに canto はない');
      case 'move': {
        const u = unit(s, cmd.unit);
        if (!canAct(s, u)) return reject(`${cmd.unit} は行動できない`);
        if (s.pendingMove) { if (s.pendingMove.id === u.id) reject(`${u.id} は仮移動中。先に cancelMove する`); cancelMove(s, emit); }
        provisionalMove(s, u, cmd.to, emit, true);
        return;
      }
      case 'cancelMove': if (!cancelMove(s, emit)) reject('仮移動中のユニットがいない'); return;
      case 'undo': {
        const saved = s.lastAction;
        if (!saved) return reject('取り消せる行動がない');
        s.lastAction = null;
        s.units = clone(saved.units); s.pendingMove = clone(saved.pendingMove); s.charges = clone(saved.charges); s.flags = clone(saved.flags); s.lastRetreat = saved.lastRetreat;
        const quiet: BattleEvent[] = [];
        cancelMove(s, (e) => quiet.push(e));
        emit({ type: 'undone', unit: saved.unit });
        return;
      }
      case 'clearUndo': s.lastAction = null; return;
      case 'endPhase':
        s.lastAction = null;
        cancelMove(s, emit);
        s.phase = 'enemy'; s.side = 'enemy';
        emit({ type: 'phaseStarted', side: 'enemy', round: s.round });
        s.enemyQueue = living(s, 'enemy').map((u) => u.id);
        runEnemy(s, emit);
        return;
      default: return action(s, cmd, emit);
    }
  }

  /** 複製した盤面で操作を試す。合法なら [新しい盤面, 出来事] を返す */
  function attempt(cmd: Command): { ok: true; next: LegacyState; events: BattleEvent[] } | { ok: false; reason: string } {
    const next = clone(st), events: BattleEvent[] = [];
    const emit: Emit = (e) => {
      events.push(e);
      for (const r of def.flags || []) {
        if (!Object.entries(r.when).every(([k, v]) => (e as unknown as Record<string, unknown>)[k] === v)) continue;
        const value = r.value ?? true;
        if (next.flags[r.flag] === value) continue;
        next.flags[r.flag] = value;
        events.push({ type: 'flagSet', flag: r.flag, value });
      }
    };
    try { exec(next, cmd, emit); } catch (err) { if (err instanceof Reject) return { ok: false, reason: err.message }; throw err; }
    return { ok: true, next, events };
  }

  function legalActions(): Command[] {
    if (st.phase === 'victory' || st.phase === 'defeat') return [];
    if (st.prompt) return [{ type: 'respond', accept: true }, { type: 'respond', accept: false }];
    if (st.phase !== 'ally') return [];
    const out: Command[] = [];
    // 仮移動を戻した盤面で数える(移動先を指定した行動は、仮移動をやり直すため)
    const s = clone(st);
    cancelMove(s, () => { });
    for (const u of s.units) {
      if (!canAct(s, u)) continue;
      const home = { x: u.x, y: u.y };
      for (const path of range(s, u).values()) {
        const to = path[path.length - 1];
        u.x = to.x; u.y = to.y;
        for (const t of targets(s, u, 'attack')) out.push({ type: 'attack', unit: u.id, to, target: t.id });
        const sk = skillOf(u);
        if (sk && (sk.kind === 'attack' || sk.kind === 'heal')) for (const t of targets(s, u, 'skill')) out.push({ type: 'skill', unit: u.id, to, target: t.id });
        out.push({ type: 'wait', unit: u.id, to });
        u.x = home.x; u.y = home.y;
      }
    }
    if (st.pendingMove) out.push({ type: 'cancelMove' });
    if (st.lastAction) out.push({ type: 'undo' });
    out.push({ type: 'endPhase' });
    return out;
  }

  function view(): BattleView {
    const ended = st.phase === 'victory' || st.phase === 'defeat';
    return deepFreeze({
      battleId: def.id, chapterId: def.chapter, ruleset: 'legacy-s01',
      round: st.round, phase: st.side, result: ended ? (st.phase as BattleResult) : null, outcome: st.outcome,
      width, height, tiles,
      units: st.units.map((u) => ({ id: u.id, side: u.team, name: u.name, x: u.x, y: u.y, hp: u.hp, maxHp: u.maxHp, onField: u.joined && u.hp > 0, acted: u.acted, detail: clone(u) as unknown as Record<string, unknown> })),
      pendingMove: st.pendingMove ? { unit: st.pendingMove.id, from: { ...st.pendingMove.from } } : null,
      prompt: st.prompt ? { ...st.prompt } : null,
      flags: { ...st.flags }, counters: { ...st.charges },
      canUndo: st.phase === 'ally' && !!st.lastAction && !st.prompt,
    });
  }

  return {
    battleId: def.id, chapterId: def.chapter, ruleset: 'legacy-s01',
    view, legalActions,
    check(cmd) { const r = attempt(cmd); return r.ok ? { ok: true } : { ok: false, reason: r.reason }; },
    apply(cmd): CommandResult { const r = attempt(cmd); if (!r.ok) return r; st = r.next; return { ok: true, events: r.events }; },
    reachable(id): ReachCell[] {
      const u = unit(st, id);
      if (!u || !u.joined || u.hp <= 0) return [];
      return [...range(st, u).values()].map((path) => ({ ...path[path.length - 1], path: path.map((p) => ({ ...p })) }));
    },
    predict(cmd) {
      if (cmd.type !== 'attack' && cmd.type !== 'skill') return null;
      if (!attempt(cmd).ok) return null; // 合法な操作にだけ予測を返す(行動済み・届かない移動先・対象外は null)
      const s = clone(st), u = unit(s, cmd.unit), t = cmd.target ? unit(s, cmd.target) : undefined;
      if (!u || !t) return null;
      if (cmd.to) { u.x = cmd.to.x; u.y = cmd.to.y; }
      const kind = cmd.type === 'skill' ? 'skill' : 'attack';
      return targets(s, u, kind).includes(t) ? prediction(u, t, kind) : null;
    },
    threatCells() {
      const out = new Set<string>();
      for (const e of living(st, 'enemy')) {
        if (resting(st, e)) continue;
        for (const path of range(st, e).values()) { const p = path[path.length - 1]; for (const t of tiles) if (manhattan(p, t) >= 1 && manhattan(p, t) <= e.range) out.add(posKey(t)); }
      }
      return [...out];
    },
    snapshot(): Snapshot { return { schema: 1, battleId: def.id, ruleset: 'legacy-s01', defHash, rng: { seed, state: rng.getState() }, state: clone(st) }; },
  };
}

/** 次の戦闘へ引き継ぐ値を、戦闘の盤面から取り出す(味方のみ。HPは最大値まで戻す) */
export function legacyParty(battle: Battle): NonNullable<LegacyOptions['party']> {
  const out: NonNullable<LegacyOptions['party']> = {};
  for (const u of battle.view().units) {
    if (u.side !== 'ally') continue;
    const d = u.detail as unknown as LegacyUnit;
    out[u.id] = { hp: d.maxHp, maxHp: d.maxHp, atk: d.atk, def: d.def, res: d.res, ...(d.growth ? { growth: structuredClone(d.growth) } : {}) };
  }
  return out;
}
