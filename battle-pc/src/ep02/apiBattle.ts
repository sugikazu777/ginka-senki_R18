/**
 * 第2話の戦闘を、共通エンジンの戦闘API(src/engine/battle)で進めるための窓口(Phase 3)。
 *
 * 画面(src/s01/main.ts・renderer.ts)は旧 HollowBattle と同じ形のオブジェクトを読むので、
 * 同じ形を保ったまま、ルールの判定と盤面の更新だけを戦闘APIへ任せる。
 *
 *   - 移動範囲・対象・予測・行動・取り消し・敵フェイズ・勝敗は、すべて戦闘APIの結果を使う。
 *   - このクラスが自分で持つのは、画面用の状態(選択中のユニット、選んだコマンド、ログの文)と、
 *     画面に見せる盤面の写し(units / round / phase など)だけ。
 *   - 敵フェイズは戦闘APIが一度に最後まで進める。画面は1体ずつ演出するので、返ってきた出来事を
 *     画面の進行(planStep → 移動 → check → resolveEnemyAttack → finishEnemy)に合わせて順に写しへ反映する。
 *   - 保存データの形は旧 HollowBattle.snapshot() と同じ(ginka.ep02.v1 の中身は変わらない)。
 *
 * HollowBattle を継承しているのは、画面が期待する形(型と読み取り用の補助)をそのまま使うため。
 * 継承元のルール処理(act / targets / prediction / planStep / check など)はすべて上書きしており、使わない。
 */
import { HollowBattle } from './battle';
import { key, type Pos, type Unit } from '../s01/data';
import { BATTLES, createBattle, restoreBattle, stableHash, type Battle, type BattleEvent, type Snapshot } from '../engine/battle/index';
import type { LegacyState } from '../engine/battle/legacy-s01';

const DEF = BATTLES['ep02-hollow'];
type OldSnapshot = ReturnType<HollowBattle['snapshot']>;
type OldLastAction = NonNullable<OldSnapshot['lastAction']> & { healed?: boolean; herbs?: number; lastRetreat?: string | null };
type EnemyStep = { id: string; path: Pos[]; to: Pos; events: BattleEvent[]; endedAfterMove: boolean };

export class HollowApiBattle extends HollowBattle {
  private engine: Battle = createBattle(DEF);
  /** 取り消し用に、行動の直前のログを取っておく */
  private logBefore: string[] | null = null;
  /** 敵フェイズの出来事(画面の進行に合わせて順に反映する) */
  private steps: EnemyStep[] = [];
  private tail: BattleEvent[] = [];
  private current: EnemyStep | null = null;
  private pathWanted = false;

  constructor() {
    super();
    // lastAction は「取り消せる行動があるか」を戦闘APIに問い合わせる。undefined を代入すると履歴を捨てる
    Object.defineProperty(this, 'lastAction', {
      configurable: true, enumerable: true,
      get: (): OldLastAction | undefined => this.oldLastAction(),
      set: (v: unknown) => { if (v === undefined && this.engine.view().canUndo) { this.engine.apply({ type: 'clearUndo' }); this.logBefore = null; } },
    });
    this.sync();
  }

  private state(): LegacyState { return this.engine.snapshot().state as LegacyState; }

  /** 戦闘APIの盤面を、画面に見せる写しへ反映する。ユニットのオブジェクトは作り直さない(画面が参照を持つため) */
  private sync(): void {
    const s = this.state();
    for (const src of s.units) {
      const u = this.units.find((x) => x.id === src.id);
      if (!u) continue;
      const growth = src.growth ? structuredClone(src.growth) : undefined;
      Object.assign(u, src, { skill: src.skill as Unit['skill'] });
      if (growth) u.growth = growth; else delete u.growth;
    }
    this.round = s.round;
    this.phase = s.phase;
    this.outcome = s.outcome as HollowBattle['outcome'];
    this.pendingMove = s.pendingMove ? { id: s.pendingMove.id, from: { ...s.pendingMove.from } } : null;
    this.herbs = s.charges.heal ?? 0;
    this.healed = s.flags.ch2_battle_healed === true;
    this.lastRetreat = s.lastRetreat;
  }

  private oldLastAction(): OldLastAction | undefined {
    const saved = this.state().lastAction;
    if (!saved) return undefined;
    return {
      units: saved.units as unknown as Unit[], log: this.logBefore ?? this.log, selectedUnitId: saved.unit, pendingMove: saved.pendingMove,
      healed: saved.flags.ch2_battle_healed === true, herbs: saved.charges.heal ?? 0, lastRetreat: saved.lastRetreat,
    };
  }

  private name(id: string): string { return this.units.find((u) => u.id === id)?.name ?? id; }
  /** 出来事 → ログの文(旧 HollowBattle が出していた文と同じ) */
  private write(events: BattleEvent[]): void {
    for (const e of events) {
      if (e.type === 'strike') this.say(`${this.name(e.attacker)} → ${this.name(e.target)}：ダメージ −${e.damage}`);
      else if (e.type === 'healed') this.say(`${this.name(e.unit)} → ${this.name(e.target)}：回復 +${e.amount}`);
      else if (e.type === 'unitDefeated' && e.side === 'enemy') this.say(this.name(e.unit) + 'はひるみ、森へ退いた。');
      else if (e.type === 'actionEnded' && e.action === 'wait' && this.units.find((u) => u.id === e.unit)?.team === 'ally') this.say(`${this.name(e.unit)}は待機。`);
      else if (e.type === 'phaseStarted') this.say(e.side === 'enemy' ? '敵フェイズ' : '第' + e.round + 'ターン・味方フェイズ');
    }
  }

  // ---------- 読み取り ----------
  override range(u: Unit): Map<string, Pos[]> {
    // 敵フェイズの演出中は、戦闘APIが実際に使った経路を返す(写しは1体ずつ遅れて進むため)
    // planStep の直後に画面が経路を取りに来る。その1回だけ、戦闘APIが実際に使った経路を返す
    if (this.current && this.current.id === u.id && this.pathWanted) { this.pathWanted = false; return new Map([[key(this.current.to), this.current.path]]); }
    // 敵フェイズの演出中、戦闘APIの盤面はすでに次のターンへ進んでいる。表示(危険範囲など)は、画面に見えている写しの位置から求める
    if (this.phase === 'enemy') return super.range(u);
    return new Map(this.engine.reachable(u.id).map((c) => [key(c), c.path]));
  }
  override targets(u: Unit, skill = false): Unit[] {
    const type = skill ? 'skill' : 'attack';
    const ids = this.engine.legalActions().flatMap((c) => (c.type === type && c.unit === u.id && c.to && c.to.x === u.x && c.to.y === u.y && c.target ? [c.target] : []));
    return this.units.filter((t) => ids.includes(t.id));
  }
  override prediction(a: Unit, b: Unit, skill = false) {
    const p = this.engine.predict({ type: skill ? 'skill' : 'attack', unit: a.id, target: b.id });
    if (!p) return { heal: false, amount: 0, remaining: b.hp, extra: '' };
    return { heal: p.heal, amount: p.amount, remaining: p.remaining, extra: p.bonus === 'exposed' ? '隙：ダメージ +4（今回消費）' : '' };
  }
  override threats(): Set<string> { return this.phase === 'enemy' ? super.threats() : new Set(this.engine.threatCells()); }
  override canIntercept(): boolean { return false; } // 第2話に迎撃はない(問い合わせは戦闘APIが出す)

  // ---------- 味方の操作 ----------
  override previewMove(to: Pos): boolean {
    const u = this.selected;
    if (!this.canAct(u) || this.pendingMove) return false;
    if (!this.engine.apply({ type: 'move', unit: u.id, to }).ok) return false;
    this.sync(); this.activeCommand = null;
    return true;
  }
  override cancelMove(): boolean {
    if (!this.engine.apply({ type: 'cancelMove' }).ok) return false;
    this.sync(); this.activeCommand = null;
    return true;
  }
  private action(cmd: { type: 'attack' | 'skill' | 'wait'; unit: string; target?: string }): boolean {
    const before = [...this.log];
    const r = this.engine.apply(cmd);
    if (!r.ok) return false;
    this.logBefore = before;
    this.sync(); this.write(r.events); this.activeCommand = null;
    if (!this.engine.view().canUndo) this.logBefore = null;
    return true;
  }
  override act(target: Unit, skill = false): boolean {
    const a = this.selected;
    return this.canAct(a) && this.action({ type: skill ? 'skill' : 'attack', unit: a.id, target: target.id });
  }
  override wait(): boolean {
    const a = this.selected;
    return this.canAct(a) && this.action({ type: 'wait', unit: a.id });
  }
  override undoLastAction(): boolean {
    const saved = this.state().lastAction;
    if (this.phase !== 'ally' || !saved || !this.engine.apply({ type: 'undo' }).ok) return false;
    if (this.logBefore) this.log = this.logBefore;
    this.logBefore = null;
    this.sync(); this.activeCommand = null;
    this.select(saved.unit);
    return true;
  }

  // ---------- 敵フェイズ ----------
  override beginEnemy(): boolean {
    if (this.phase !== 'ally') return false;
    const r = this.engine.apply({ type: 'endPhase' });
    if (!r.ok) return false;
    this.logBefore = null;
    // 仮移動は戦闘APIが戻している。写しも戻す
    for (const e of r.events) if (e.type === 'moveCancelled') Object.assign(this.units.find((u) => u.id === e.unit)!, e.to);
    this.pendingMove = null; this.phase = 'enemy'; this.activeCommand = null; this.selectedUnitId = null;
    this.say('敵フェイズ');
    // 出来事を、敵1体ぶんずつに分ける
    this.steps = []; this.tail = []; this.current = null;
    let step: EnemyStep | null = null;
    for (const e of r.events) {
      if (e.type === 'phaseStarted' && e.side === 'enemy' || e.type === 'moveCancelled') continue;
      if (e.type === 'moved') { step = { id: e.unit, path: e.path, to: e.to, events: [], endedAfterMove: false }; this.steps.push(step); continue; }
      if (e.type === 'roundStarted' || e.type === 'phaseStarted' || e.type === 'unitArrived') { step = null; this.tail.push(e); continue; }
      if (step) { if (e.type === 'battleEnded' && !step.events.length) step.endedAfterMove = true; step.events.push(e); }
      else this.tail.push(e);
    }
    return true;
  }
  /** 終了の出来事が来たら、写しを戦闘APIの最終状態に合わせる */
  private settle(): void { this.steps = []; this.tail = []; this.current = null; this.sync(); }

  override planStep(w: Unit) {
    const step = this.steps.find((s) => s.id === w.id);
    if (!step) return { to: { x: w.x, y: w.y }, target: undefined as unknown as Unit };
    this.current = step; this.pathWanted = true;
    const strike = step.events.find((e) => e.type === 'strike');
    return { to: { ...step.to }, target: (strike && strike.type === 'strike' ? this.units.find((u) => u.id === strike.target) : undefined) as Unit };
  }
  override check(): void {
    // 画面が敵を動かした直後に呼ぶ。移動で決着していれば(窪みへの侵入)、ここで結果を反映する
    if (this.current?.endedAfterMove) this.settle();
  }
  override resolveEnemyAttack(enemy: Unit, target: Unit): boolean {
    const step = this.current;
    if (this.phase !== 'enemy' || !step || step.id !== enemy.id) return false;
    const strike = step.events.find((e) => e.type === 'strike');
    if (!strike || strike.type !== 'strike' || strike.target !== target.id) return false;
    target.hp = strike.targetHp; target.exposed = false; enemy.acted = true;
    this.write([strike]);
    this.steps = this.steps.filter((s) => s !== step); this.current = null;
    if (step.events.some((e) => e.type === 'battleEnded')) this.settle();
    return true;
  }
  override finishEnemy(): boolean {
    if (this.phase !== 'enemy') return false;
    const tail = this.tail;
    this.settle();
    this.write(tail.filter((e) => e.type === 'phaseStarted'));
    return true;
  }

  // ---------- 保存 ----------
  /** 旧形式の保存データ(ginka.ep02.v1 の battle)から再開する。旧 HollowBattle が保存したデータもそのまま読める */
  override restore(snapshot: OldSnapshot): this {
    // 旧 restore の補正(通行できないマスにいるユニットを近くへ寄せる等)を、旧クラスにそのまま任せる
    const old = new HollowBattle().restore(structuredClone(snapshot));
    const last = old.lastAction as OldLastAction | undefined;
    const flags = (healed: boolean | undefined): Record<string, boolean> => (healed ? { ch2_battle_healed: true } : {});
    const state: LegacyState = {
      round: old.round, phase: old.phase, side: old.phase === 'enemy' ? 'enemy' : 'ally', outcome: old.outcome,
      units: structuredClone(old.units) as unknown as LegacyState['units'], pendingMove: structuredClone(old.pendingMove),
      charges: { heal: old.herbs }, flags: flags(old.healed), lastRetreat: old.lastRetreat,
      lastAction: last?.selectedUnitId
        ? { unit: last.selectedUnitId, units: structuredClone(last.units) as unknown as LegacyState['units'], pendingMove: structuredClone(last.pendingMove), charges: { heal: last.herbs ?? old.herbs }, flags: flags(last.healed), lastRetreat: last.lastRetreat ?? null }
        : null,
      enemyQueue: null, prompt: null,
    };
    // 敵フェイズの途中は保存されない(画面は味方フェイズと終了時だけ保存する)。念のため味方フェイズとして読む
    if (state.phase === 'enemy') { state.phase = 'ally'; state.side = 'ally'; }
    const snap: Snapshot = { schema: 1, battleId: DEF.id, ruleset: 'legacy-s01', defHash: stableHash(DEF), rng: { seed: 1, state: 1 }, state };
    this.engine = restoreBattle(DEF, snap);
    this.log = [...old.log];
    this.logBefore = last?.selectedUnitId ? [...last.log] : null;
    this.selectedUnitId = old.selectedUnitId; this.activeCommand = old.activeCommand;
    this.steps = []; this.tail = []; this.current = null;
    this.sync();
    return this;
  }
}
