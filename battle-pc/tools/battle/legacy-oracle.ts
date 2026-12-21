/**
 * 旧本編の戦闘コードを「比較の基準」として動かすための道具(検証専用。製品のビルドには含めない)。
 *
 * - OldDriver: 新しい戦闘APIと同じ操作(Command)を、旧クラス(StageOne / HollowBattle)の操作列に直して適用する。
 *   敵フェイズは、旧画面 src/s01/main.ts の endPhase() にあるループを、演出を除いてそのまま写したもの。
 * - legacyLog: 新しいAPIが返す出来事の列から、旧コードが出していたログの文を組み立てる。
 *   出来事だけで旧ログを再現できれば、画面に必要な情報が出来事に含まれていることの確認になる。
 * - 旧クラスから見た盤面・合法手の一覧を、新しいAPIと比べられる形で取り出す。
 */
import { StageOne } from '../../src/s01/battle.ts';
import { planEnemy } from '../../src/s01/ai.ts';
import { key, type Unit } from '../../src/s01/data.ts';
import { HollowBattle } from '../../src/ep02/battle.ts';
import { oldEpisodeBattle } from '../../src/ep01/combat.ts';
import type { BattleEvent, BattleView, Command } from '../../src/engine/battle/api.ts';

export type LegacyKind = 's01' | 'ep01' | 'ep02';
export const BATTLE_OF: Record<LegacyKind, string> = { s01: 's01-six', ep01: 'ep01-east-farm', ep02: 'ep02-hollow' };

export function newOld(kind: LegacyKind): StageOne {
  return kind === 's01' ? new StageOne() : kind === 'ep01' ? oldEpisodeBattle(false) : new HollowBattle();
}
/** 旧クラスのインスタンスを複製する(試しに操作して結果だけ見る時に使う) */
export function cloneOld<T extends StageOne>(b: T): T {
  return Object.assign(Object.create(Object.getPrototypeOf(b)), structuredClone({ ...b }));
}

export class OldDriver {
  b: StageOne;
  private queue: Unit[] = [];
  private waiting: { e: Unit; target: Unit } | null = null;
  constructor(readonly kind: LegacyKind, b?: StageOne) { this.b = b ?? newOld(kind); }
  get prompt() { return this.waiting ? { attacker: this.waiting.e.id, target: this.waiting.target.id } : null; }
  private unit(id: string) { return this.b.units.find((u) => u.id === id)!; }

  apply(cmd: Command): boolean {
    const b = this.b;
    if (this.waiting) {
      if (cmd.type !== 'respond') return false;
      const { e, target } = this.waiting; this.waiting = null;
      b.resolveEnemyAttack(e, target, cmd.accept);
      this.queue.shift();
      this.runEnemy();
      return true;
    }
    switch (cmd.type) {
      case 'respond': return false;
      case 'move': return b.select(cmd.unit) && b.previewMove(cmd.to);
      case 'cancelMove': return b.cancelMove();
      case 'undo': return b.undoLastAction();
      case 'clearUndo': if (b.phase !== 'ally') return false; b.lastAction = undefined; return true;
      case 'endPhase':
        if (b.pendingMove) b.cancelMove();
        if (!b.beginEnemy()) return false;
        this.queue = [...b.living('enemy')];
        this.runEnemy();
        return true;
      case 'item': case 'seize': case 'canto': return false;
      default: {
        if (!b.select(cmd.unit)) return false;
        const u = b.selected!;
        if (!b.canAct(u)) return false;
        if (cmd.to) {
          if (b.pendingMove) b.cancelMove();
          if (key(u) !== key(cmd.to) && !b.previewMove(cmd.to)) return false;
        }
        if (cmd.type === 'wait') return b.wait();
        const t = this.unit(cmd.target!);
        return !!t && b.act(t, cmd.type === 'skill');
      }
    }
  }

  /** 旧画面の敵フェイズのループ(src/s01/main.ts endPhase)。迎撃の問い合わせで止まる */
  private runEnemy(): void {
    const b = this.b, ep02 = this.kind === 'ep02';
    while (this.queue.length) {
      const e = this.queue[0];
      if (b.phase !== 'enemy') break;
      if (e.joinRound === b.round && b.round > 1) { e.acted = true; this.queue.shift(); continue; }
      const plan = ep02 ? (b as HollowBattle).planStep(e) : planEnemy(b, e);
      Object.assign(e, plan.to);
      if (ep02) { b.check(); if (b.phase !== 'enemy') break; }
      if (plan.target) {
        if (b.canIntercept(e, plan.target)) { this.waiting = { e, target: plan.target }; return; }
        b.resolveEnemyAttack(e, plan.target, false);
      } else e.acted = true;
      this.queue.shift();
    }
    this.queue = [];
    if (b.phase === 'enemy') b.finishEnemy();
  }

  /** 新しいAPIの盤面と比べるための形 */
  state() {
    const b = this.b, h = b as Partial<HollowBattle>;
    return {
      round: b.round, phase: b.phase, units: structuredClone(b.units), pendingMove: structuredClone(b.pendingMove),
      canUndo: b.phase === 'ally' && !!b.lastAction && !this.waiting,
      ...(this.kind === 'ep02' ? { outcome: h.outcome ?? null, heal: h.herbs, healed: h.healed, lastRetreat: h.lastRetreat ?? null } : { rose: b.skillUses.silverRoseForesight }),
    };
  }

  /** 旧クラスの判定だけで数えた合法手(新しいAPIの legalActions と同じ並び) */
  legal(): Command[] {
    if (this.waiting) return [{ type: 'respond', accept: true }, { type: 'respond', accept: false }];
    const live = this.b;
    if (live.phase !== 'ally') return [];
    const b = cloneOld(live), out: Command[] = [];
    b.cancelMove();
    for (const u of b.units) {
      if (!b.canAct(u)) continue;
      const home = { x: u.x, y: u.y };
      for (const path of b.range(u).values()) {
        const to = path[path.length - 1];
        Object.assign(u, to);
        for (const t of b.targets(u, false)) out.push({ type: 'attack', unit: u.id, to, target: t.id });
        if (['magic', 'heal'].includes(u.skill || '')) for (const t of b.targets(u, true)) out.push({ type: 'skill', unit: u.id, to, target: t.id });
        out.push({ type: 'wait', unit: u.id, to });
        Object.assign(u, home);
      }
    }
    if (live.pendingMove) out.push({ type: 'cancelMove' });
    if (live.lastAction) out.push({ type: 'undo' });
    out.push({ type: 'endPhase' });
    return out;
  }
}

/** 新しいAPIの保存データ(state)を、OldDriver.state() と同じ形にする */
export function newState(kind: LegacyKind, snap: { state: unknown }, view: BattleView) {
  const s = snap.state as { round: number; phase: string; units: unknown; pendingMove: unknown; outcome: string | null; charges: Record<string, number>; flags: Record<string, unknown>; lastRetreat: string | null };
  return {
    round: s.round, phase: s.phase, units: s.units, pendingMove: s.pendingMove, canUndo: view.canUndo,
    ...(kind === 'ep02' ? { outcome: s.outcome, heal: s.charges.heal, healed: s.flags.ch2_battle_healed === true, lastRetreat: s.lastRetreat } : { rose: s.charges.rose ?? 1 }),
  };
}

/** 出来事の列 → 旧コードのログの文。view は出来事が起きた後の盤面(名前の参照用) */
export function legacyLog(kind: LegacyKind, events: BattleEvent[], view: BattleView): string[] {
  const name = (id: string) => view.units.find((u) => u.id === id)!.name;
  const side = (id: string) => view.units.find((u) => u.id === id)!.side;
  const out: string[] = [];
  for (const e of events) {
    switch (e.type) {
      case 'strike': out.push(`${name(e.attacker)} → ${name(e.target)}：ダメージ −${e.damage}`); break;
      case 'healed': out.push(`${name(e.unit)} → ${name(e.target)}：回復 +${e.amount}`); break;
      case 'expGained': out.push(`${name(e.unit)} EXP +${e.amount}`); break;
      case 'levelUp': out.push(`${name(e.unit)} Lv.${e.level} に成長！`); break;
      case 'unitDefeated': if (kind === 'ep02' && e.side === 'enemy') out.push(name(e.unit) + 'はひるみ、森へ退いた。'); break;
      case 'actionEnded': if (e.action === 'wait' && side(e.unit) === 'ally') out.push(`${name(e.unit)}は待機。`); break;
      case 'intercepted': out.push(`銀薔薇の先読み：${name(e.target)}への攻撃を阻止。${name(e.attacker)}に「隙」。`); break;
      case 'unitArrived': out.push(`${name(e.unit)}が合流・出現${e.side === 'enemy' ? '（今ラウンドは攻撃しません）' : ''}`); break;
      case 'phaseStarted':
        if (e.side === 'enemy') out.push('敵フェイズ');
        else if (kind === 'ep02') out.push('第' + e.round + 'ターン・味方フェイズ');
        else out.push(`R${e.round} 味方フェイズ${kind === 'ep01' ? '' : e.round === 2 ? '：回復と魔法が使用可能。' : e.round === 3 ? '：ローザの隣接味方を一度だけ迎撃で守れます。' : ''}`);
        break;
      default: break;
    }
  }
  return out;
}
