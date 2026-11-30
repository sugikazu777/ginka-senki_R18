/**
 * StageOne と同じ形のまま、戦闘を共通エンジンの戦闘API(src/engine/battle)で進める窓口(Phase 3)。
 * 第1話(ep01-east-farm)と S01 の6人戦(s01-six)が使う。考え方は第2話の src/ep02/apiBattle.ts と同じ。
 *
 *   - 移動範囲・対象・予測・行動・経験値と成長・取り消し・敵の動き・勝敗は、すべて戦闘APIの結果を使う。
 *   - このクラスが自分で持つのは、画面用の状態(選択中のユニット、選んだコマンド、ログの文)と、
 *     画面に見せる盤面の写し(units / round / phase)だけ。
 *   - 敵フェイズは戦闘APIが一度に最後まで進める。画面は1体ずつ演出するので、返ってきた出来事を
 *     画面の進行(planStep → 移動 → resolveEnemyAttack → finishEnemy)に合わせて順に写しへ反映する。
 *   - 迎撃(セリアの銀薔薇の先読み)は、戦闘APIが問い合わせを出した所で敵フェイズが止まる。画面が使うかどうかを
 *     決めたら(canIntercept → resolveEnemyAttack)、その答えを戦闘APIへ渡し、続きの出来事を受け取る。
 *   - 保存データの形は旧実装と同じ(ginka.ep01.v1 の battle。src/ep01/progress.ts の CombatSave)。
 *
 * StageOne を継承しているのは、画面が期待する形(型と読み取り用の補助)をそのまま使うため。
 * 継承元のルール処理(act / targets / prediction / range / check など)はすべて上書きしており、使わない。
 */
import { StageOne } from './battle';
import { key, type Pos, type Unit } from './data';
import { createBattle, restoreBattle, stableHash, type Battle, type BattleDef, type BattleEvent, type Prompt, type Snapshot } from '../engine/battle/index';
import type { LegacyState } from '../engine/battle/legacy-s01';

/** 旧実装の保存データ(CombatSave)のうち、この窓口が読む項目 */
export interface StageSave {
  round: number; phase: StageOne['phase']; units: Unit[];
  selectedUnitId: string | null; activeCommand: StageOne['activeCommand'];
  pendingMove: { id: string; from: Pos } | null; log: string[];
  skillUses?: { silverRoseForesight: number };
  lastAction?: { units: Unit[]; log: string[]; selectedUnitId: string | null; pendingMove: { id: string; from: Pos } | null };
}
type EnemyStep = { id: string; path: Pos[]; to: Pos; events: BattleEvent[]; prompt?: Prompt };

export class ApiStage extends StageOne {
  private engine: Battle;
  /** 取り消し用に、行動の直前のログを取っておく */
  private logBefore: string[] | null = null;
  private steps: EnemyStep[] = [];
  private tail: BattleEvent[] = [];
  private current: EnemyStep | null = null;
  private pathWanted = false;

  /**
   * @param def 戦闘定義
   * @param firstMeeting 旧 StageOne の firstMeeting(第1話の戦闘)。ターン開始の文の出し方が変わる
   * @param firstLog 最初に表示する案内文
   */
  constructor(private readonly def: BattleDef, firstMeeting: boolean, firstLog: string) {
    super(firstMeeting);
    this.engine = createBattle(def);
    this.map = this.engine.view().tiles.map((t) => ({ x: t.x, y: t.y, walk: t.walk, h: t.h, kind: t.kind as StageOne['map'][number]['kind'] }));
    this.units = structuredClone((this.engine.snapshot().state as LegacyState).units) as unknown as Unit[];
    this.log = [firstLog];
    // lastAction は「取り消せる行動があるか」を戦闘APIに問い合わせる。undefined を代入すると履歴を捨てる
    Object.defineProperty(this, 'lastAction', {
      configurable: true, enumerable: true,
      get: () => this.oldLastAction(),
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
    this.pendingMove = s.pendingMove ? { id: s.pendingMove.id, from: { ...s.pendingMove.from } } : null;
    if (s.charges.rose !== undefined) this.skillUses.silverRoseForesight = s.charges.rose;
  }

  private oldLastAction(): StageSave['lastAction'] {
    const saved = this.state().lastAction;
    if (!saved) return undefined;
    return { units: saved.units as unknown as Unit[], log: this.logBefore ?? this.log, selectedUnitId: saved.unit, pendingMove: saved.pendingMove };
  }

  private name(id: string): string { return this.units.find((u) => u.id === id)?.name ?? id; }
  /** 出来事 → ログの文(旧 StageOne が出していた文と同じ) */
  private write(events: BattleEvent[]): void {
    for (const e of events) {
      if (e.type === 'strike') this.say(`${this.name(e.attacker)} → ${this.name(e.target)}：ダメージ −${e.damage}`);
      else if (e.type === 'healed') this.say(`${this.name(e.unit)} → ${this.name(e.target)}：回復 +${e.amount}`);
      else if (e.type === 'expGained') this.say(`${this.name(e.unit)} EXP +${e.amount}`);
      else if (e.type === 'levelUp') this.say(`${this.name(e.unit)} Lv.${e.level} に成長！`);
      else if (e.type === 'actionEnded' && e.action === 'wait' && this.units.find((u) => u.id === e.unit)?.team === 'ally') this.say(`${this.name(e.unit)}は待機。`);
      else if (e.type === 'intercepted') this.say(`銀薔薇の先読み：${this.name(e.target)}への攻撃を阻止。${this.name(e.attacker)}に「隙」。`);
      else if (e.type === 'unitArrived') this.say(`${this.name(e.unit)}が合流・出現${e.side === 'enemy' ? '（今ラウンドは攻撃しません）' : ''}`);
      else if (e.type === 'phaseStarted' && e.side === 'enemy') this.say('敵フェイズ');
      else if (e.type === 'phaseStarted') this.say(`R${e.round} 味方フェイズ${this.firstMeeting ? '' : e.round === 2 ? '：回復と魔法が使用可能。' : e.round === 3 ? '：セリアの隣接味方を一度だけ迎撃で守れます。' : ''}`);
    }
  }

  // ---------- 読み取り ----------
  override range(u: Unit): Map<string, Pos[]> {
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
  /** 戦闘APIがこの攻撃について迎撃の問い合わせを出しているか */
  override canIntercept(enemy: Unit, target: Unit): boolean {
    const p = this.current?.prompt;
    return this.phase === 'enemy' && !!p && this.current!.id === enemy.id && p.attacker === enemy.id && p.target === target.id;
  }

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
    for (const e of r.events) if (e.type === 'moveCancelled') Object.assign(this.units.find((u) => u.id === e.unit)!, e.to);
    this.pendingMove = null; this.phase = 'enemy'; this.activeCommand = null; this.selectedUnitId = null;
    this.say('敵フェイズ');
    this.steps = []; this.tail = []; this.current = null;
    this.ingest(r.events, null);
    return true;
  }
  /** 出来事を、敵1体ぶんずつに分けて積む。step は続きを受け取る敵(迎撃の問い合わせに答えた直後) */
  private ingest(events: BattleEvent[], step: EnemyStep | null): void {
    for (const e of events) {
      if (e.type === 'phaseStarted' && e.side === 'enemy' || e.type === 'moveCancelled' || e.type === 'unitRested') continue; // 出現直後の敵は画面側が飛ばす
      if (e.type === 'promptOpened') { if (step) step.prompt = e.prompt; continue; }
      if (e.type === 'moved') { step = { id: e.unit, path: e.path, to: e.to, events: [] }; this.steps.push(step); continue; }
      if (e.type === 'roundStarted' || e.type === 'phaseStarted' || e.type === 'unitArrived') { step = null; this.tail.push(e); continue; }
      if (step) step.events.push(e); else this.tail.push(e);
    }
  }
  private settle(): void { this.steps = []; this.tail = []; this.current = null; this.sync(); }

  /** 敵1体の移動先と標的(戦闘APIが決めたもの)。画面は旧 planEnemy の代わりにこれを使う */
  planStep(e: Unit): { to: Pos; target?: Unit } {
    const step = this.steps.find((s) => s.id === e.id);
    if (!step) return { to: { x: e.x, y: e.y } };
    this.current = step; this.pathWanted = true;
    const strike = step.events.find((x) => x.type === 'strike');
    const targetId = strike && strike.type === 'strike' ? strike.target : step.prompt?.target;
    return { to: { ...step.to }, target: targetId ? this.units.find((u) => u.id === targetId) : undefined };
  }
  override check(): void { /* 勝敗は戦闘APIが決める。写しへの反映は resolveEnemyAttack / finishEnemy / 行動の後で行う */ }
  override resolveEnemyAttack(enemy: Unit, target: Unit, intercept = false): boolean {
    const step = this.current;
    if (this.phase !== 'enemy' || !step || step.id !== enemy.id) return false;
    if (step.prompt) {
      // 迎撃の問い合わせに答える。この敵の結果に続けて、残りの敵フェイズの出来事が返る
      if (step.prompt.target !== target.id) return false;
      const r = this.engine.apply({ type: 'respond', accept: intercept });
      if (!r.ok) return false;
      step.prompt = undefined;
      this.ingest(r.events, step);
    }
    const blocked = step.events.find((e) => e.type === 'intercepted');
    if (blocked && blocked.type === 'intercepted') {
      this.skillUses.silverRoseForesight--; enemy.exposed = true; enemy.acted = true;
      this.write([blocked]);
      this.steps = this.steps.filter((s) => s !== step); this.current = null;
      return true;
    }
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
    this.write(tail.filter((e) => e.type === 'unitArrived' || e.type === 'phaseStarted'));
    return true;
  }

  // ---------- 保存 ----------
  /** 旧形式の保存データから再開する。旧実装が保存したデータもそのまま読める */
  restoreSave(save: StageSave): this {
    const s = structuredClone(save), last = s.lastAction;
    const outcome = s.phase === 'victory' ? 'rout' : s.phase === 'defeat' ? 'leaderDown' : null;
    const state: LegacyState = {
      round: s.round, phase: s.phase === 'enemy' ? 'ally' : s.phase, side: 'ally', outcome,
      units: s.units as unknown as LegacyState['units'], pendingMove: s.pendingMove ?? null,
      charges: s.skillUses ? { rose: s.skillUses.silverRoseForesight } : {}, flags: Object.fromEntries((this.def.flags ?? []).filter((f) => f.when.type === 'battleEnded' && f.when.result === s.phase).map((f) => [f.flag, f.value ?? true])),
      lastRetreat: null,
      lastAction: last?.selectedUnitId ? { unit: last.selectedUnitId, units: last.units as unknown as LegacyState['units'], pendingMove: last.pendingMove ?? null, charges: {}, flags: {}, lastRetreat: null } : null,
      enemyQueue: null, prompt: null,
    };
    const snap: Snapshot = { schema: 1, battleId: this.def.id, ruleset: 'legacy-s01', defHash: stableHash(this.def), rng: { seed: 1, state: 1 }, state };
    this.engine = restoreBattle(this.def, snap);
    this.units = structuredClone(s.units);
    this.log = [...s.log];
    this.logBefore = last?.selectedUnitId ? [...last.log] : null;
    this.selectedUnitId = s.selectedUnitId; this.activeCommand = s.activeCommand;
    this.steps = []; this.tail = []; this.current = null;
    this.sync();
    return this;
  }
}
