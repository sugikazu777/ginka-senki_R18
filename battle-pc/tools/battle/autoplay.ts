/**
 * 戦闘APIだけを使う検証用の自動プレイ(製品の敵AIではない。製品のビルドには含めない)。
 *
 * - 味方の操作は legalActions() から選ぶ。盤面は view() で読むだけで、直接は書き換えない。
 * - 記録は apply() が返す出来事だけから集計する(行動回数・与ダメージ・経験値・レベルアップなど)。
 * - ここにある方針は、構造を確かめるための仮のもの。難易度の評価には、別途共有される検証用AIを
 *   同じAPI(legalActions / apply)につないで使う。
 */
import type { ActionCommand, Battle, BattleEvent, BattleView, Command } from '../../src/engine/battle/api.ts';

export type Policy = (battle: Battle, view: BattleView, legal: Command[], rnd: () => number) => Command;

const any = <T>(a: T[], rnd: () => number): T => a[Math.floor(rnd() * a.length)];
const isAct = (c: Command): c is ActionCommand => c.type === 'attack' || c.type === 'skill' || c.type === 'wait' || c.type === 'item' || c.type === 'seize';

/** でたらめに選ぶ(問い合わせにも乱数で答える) */
export const randomPolicy: Policy = (_b, view, legal, rnd) => {
  if (view.prompt) return any(legal, rnd);
  const acts = legal.filter(isAct);
  return !acts.length || rnd() < 0.08 ? { type: 'endPhase' } : any(acts, rnd);
};

/**
 * 攻める方針: 倒せる相手 > 与ダメージの大きい相手 > 傷ついた味方の回復 > いちばん近い敵へ寄る。
 * 迎撃は必ず使う。
 */
export const aggressivePolicy: Policy = (battle, view, legal) => {
  if (view.prompt) return { type: 'respond', accept: true };
  const acts = legal.filter(isAct);
  if (!acts.length) return { type: 'endPhase' };
  const unit = acts[0].unit, mine = acts.filter((c) => c.unit === unit);
  let best: ActionCommand | null = null, bestScore = -Infinity;
  for (const c of mine) {
    if (c.type !== 'attack' && c.type !== 'skill') continue;
    const p = battle.predict(c); if (!p) continue;
    const score = p.heal ? p.amount * 0.8 : p.amount + (p.remaining <= 0 ? 100 : 0);
    if (score > bestScore) { bestScore = score; best = c; }
  }
  if (best && bestScore > 0) return best;
  const foes = view.units.filter((u) => u.side === 'enemy' && u.onField);
  const d = (c: ActionCommand) => Math.min(99, ...foes.map((f) => Math.abs(f.x - c.to!.x) + Math.abs(f.y - c.to!.y)));
  return mine.filter((c) => c.type === 'wait').reduce((a, b) => (d(b) < d(a) ? b : a));
};

/** 動かない方針: 届く相手は攻撃するが、移動はしない。防衛戦の対照用 */
export const holdPolicy: Policy = (battle, view, legal) => {
  if (view.prompt) return { type: 'respond', accept: true };
  const acts = legal.filter(isAct);
  if (!acts.length) return { type: 'endPhase' };
  const unit = acts[0].unit, me = view.units.find((u) => u.id === unit)!;
  const here = acts.filter((c) => c.unit === unit && c.to!.x === me.x && c.to!.y === me.y);
  let best = here.find((c) => c.type === 'wait')!, bestScore = 0;
  for (const c of here) { const p = c.type === 'attack' || c.type === 'skill' ? battle.predict(c) : null; if (p && p.amount > bestScore) { bestScore = p.amount; best = c; } }
  return best;
};

export const POLICIES: Record<string, Policy> = { random: randomPolicy, aggressive: aggressivePolicy, hold: holdPolicy };

export interface UnitRecord {
  id: string; side: 'ally' | 'enemy';
  actions: Record<string, number>;
  /** 行動できる状態で迎えた味方フェイズの数(役割別の活躍機会の分母) */
  turns: number;
  damageDealt: number; damageTaken: number; kills: number; healing: number;
  exp: number; levelUps: number; defeated: boolean;
}
export interface PlayRecord {
  battleId: string; chapterId: string;
  result: string; outcome: string | null; rounds: number; commands: number;
  flags: Record<string, unknown>;
  /** 盤面に同時にいた敵の最大数 */
  maxEnemiesOnField: number;
  enemiesArrived: number;
  units: Record<string, UnitRecord>;
  events: BattleEvent[];
}

/** 1戦闘を最後まで自動で進め、出来事から記録を作る。maxCommands を超えたら unfinished */
export function autoplay(battle: Battle, policy: Policy, rnd: () => number, maxCommands = 5000): PlayRecord {
  const units: Record<string, UnitRecord> = {};
  const rec = (id: string): UnitRecord => units[id] ??= { id, side: battle.view().units.find((u) => u.id === id)!.side, actions: {}, turns: 0, damageDealt: 0, damageTaken: 0, kills: 0, healing: 0, exp: 0, levelUps: 0, defeated: false };
  const events: BattleEvent[] = [];
  let commands = 0, maxEnemies = 0, arrived = 0;
  const countField = (v: BattleView) => { maxEnemies = Math.max(maxEnemies, v.units.filter((u) => u.side === 'enemy' && u.onField).length); };
  const countTurns = (v: BattleView) => { for (const u of v.units) if (u.side === 'ally' && u.onField) rec(u.id).turns++; };
  let view = battle.view();
  for (const u of view.units) rec(u.id);
  countField(view); countTurns(view);
  while (view.result === null && commands < maxCommands) {
    const cmd = policy(battle, view, battle.legalActions(), rnd);
    const r = battle.apply(cmd);
    if (!r.ok) throw new Error(`方針が非合法な操作を返した: ${JSON.stringify(cmd)} (${r.reason})`);
    commands++;
    for (const e of r.events) {
      events.push(e);
      if (e.type === 'strike') { rec(e.attacker).damageDealt += e.damage; rec(e.target).damageTaken += e.damage; if (e.defeated) { rec(e.attacker).kills++; rec(e.target).defeated = true; } }
      else if (e.type === 'healed') rec(e.unit).healing += e.amount;
      else if (e.type === 'expGained') rec(e.unit).exp += e.amount;
      else if (e.type === 'levelUp') rec(e.unit).levelUps++;
      else if (e.type === 'actionEnded') { const a = rec(e.unit).actions; a[e.action] = (a[e.action] || 0) + 1; }
      else if (e.type === 'unitArrived' && e.side === 'enemy') arrived++;
    }
    view = battle.view();
    countField(view);
    if (r.events.some((e) => e.type === 'phaseStarted' && e.side === 'ally')) countTurns(view);
  }
  return {
    battleId: battle.battleId, chapterId: battle.chapterId, result: view.result ?? 'unfinished', outcome: view.outcome, rounds: view.round, commands,
    flags: { ...view.flags }, maxEnemiesOnField: maxEnemies, enemiesArrived: arrived, units, events,
  };
}
