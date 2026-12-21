/**
 * 戦闘API(Phase 2)。ルールセットが違っても同じ形で戦闘を進めるための共通の型。
 *
 *   操作(Command)を渡す → 合法なら盤面が進み、起きた出来事(BattleEvent)の列が返る。
 *   非合法なら盤面は変わらず、理由が返る。
 *
 * 画面・ADV・自動プレイAIは、盤面を直接書き換えずにこのAPIだけを使う。
 * DOM・PixiJS・localStorage には依存しない。
 */

export interface Pos { x: number; y: number }
export type Side = 'ally' | 'enemy';
export type BattleResult = 'victory' | 'defeat' | 'timeout';

// ---------- 操作 ----------
/** 行動(攻撃・スキル・道具・制圧・待機)。to を付けると「移動してから行動」を1操作で行う */
export interface ActionCommand {
  /** supply は荷馬車からの補給(対応する戦闘のみ。隣接した荷馬車から受ける) */
  type: 'attack' | 'skill' | 'item' | 'seize' | 'wait' | 'supply' | 'art';
  /** 技のみ。合体技では未行動の相方を指定する */
  partner?: string;
  /** 改訂版の技(rules.art2 / combo2)の技ID(arts2.ts)。付けない art は旧版の技 */
  tech?: string;
  /** 改訂版の技で選ぶマス。省略時は target のいるマス(自分に使う技は、選べるものが1つならそれ) */
  pick?: Pos;
  unit: string;
  /** 移動先。省略時はいまの位置(仮移動中ならその位置)で行動する */
  to?: Pos;
  /** 攻撃・スキルの対象 */
  target?: string;
}
export type Command =
  | ActionCommand
  /** 仮移動(行動を決めるまで取り消せる)。旧本編の画面と同じ操作手順のためのもの */
  | { type: 'move'; unit: string; to: Pos }
  | { type: 'cancelMove' }
  /** 直前の味方の行動を取り消す(対応するルールセットのみ) */
  | { type: 'undo' }
  /** 取り消しの履歴を捨てる(ADVの挿入などで、もう戻せなくする時) */
  | { type: 'clearUndo' }
  /** 技の後の再移動(流星一閃など)。to が今の位置ならその場で終える。再移動が残っている間は他の操作はできない */
  | { type: 'canto'; unit: string; to: Pos }
  /** 味方フェイズを終える。敵フェイズは問い合わせ(prompt)が出るか、次の味方フェイズまで進む */
  | { type: 'endPhase' }
  /** 問い合わせへの回答 */
  | { type: 'respond'; accept: boolean };

// ---------- 出来事 ----------
/** link=連携攻撃(LAB の実験ルール rules.link。本編の設定では出ない) */
export type StrikeRole = 'active' | 'counter' | 'follow' | 'counterFollow' | 'link';
export type BattleEvent =
  | { type: 'artUsed'; unit: string; target: string; name: string; partner?: string }
  /** 改訂版の技の、ダメージ・回復以外の効果(かばう・再行動・再移動など)。text は画面にそのまま出せる文 */
  | { type: 'techNote'; unit: string; text: string }
  | { type: 'moved'; unit: string; from: Pos; to: Pos; path: Pos[]; provisional: boolean }
  | { type: 'moveCancelled'; unit: string; from: Pos; to: Pos }
  | { type: 'strike'; attacker: string; target: string; role: StrikeRole; skill: string | null; hit: boolean; crit: boolean; shield: boolean; damage: number; targetHp: number; defeated: boolean; bonus?: string }
  /** targetHp は回復直後の対象のHP */
  | { type: 'healed'; unit: string; target: string; amount: number; targetHp: number; source: string }
  | { type: 'itemUsed'; unit: string; item: string; amount: number }
  | { type: 'expGained'; unit: string; amount: number; source: string; level: number; exp: number }
  /** gains のキーは能力値の名前(legacy-s01: hp / atk / def / speed、lab: maxhp / pow / skl / spd / def / res) */
  | { type: 'levelUp'; unit: string; level: number; gains: Record<string, number> }
  | { type: 'unitDefeated'; unit: string; by: string | null; side: Side }
  | { type: 'intercepted'; by: string; attacker: string; target: string; skill: string }
  | { type: 'actionEnded'; unit: string; action: string; moved: boolean }
  | { type: 'phaseStarted'; side: Side; round: number }
  | { type: 'roundStarted'; round: number }
  | { type: 'unitArrived'; unit: string; side: Side; at: Pos; restsThisRound: boolean }
  | { type: 'unitRested'; unit: string; reason: string }
  | { type: 'promptOpened'; prompt: Prompt }
  | { type: 'flagSet'; flag: string; value: FlagValue }
  | { type: 'undone'; unit: string }
  | { type: 'battleEnded'; result: BattleResult; outcome: string };

export type FlagValue = boolean | number | string;

/** エンジンが操作側へ判断を求めている状態。respond で答えるまで他の操作はできない */
export interface Prompt { type: 'intercept'; by: string; attacker: string; target: string; skill: string }

export type CommandResult = { ok: true; events: BattleEvent[] } | { ok: false; reason: string };

// ---------- 読み取り専用の盤面 ----------
export interface ViewTile { x: number; y: number; kind: string; walk: boolean; h: number }
export interface ViewUnit {
  id: string; side: Side; name: string;
  x: number; y: number; hp: number; maxHp: number;
  /** 盤面にいて行動・対象にできる(未出現・戦闘不能は false) */
  onField: boolean;
  acted: boolean;
  /** ルールセットごとの能力値・状態(読み取り専用) */
  detail: Readonly<Record<string, unknown>>;
}
export interface BattleView {
  battleId: string;
  chapterId: string;
  ruleset: string;
  round: number;
  /** いま動く側。戦闘終了後は最後の側のまま */
  phase: Side;
  result: BattleResult | null;
  /** 結果の種類(例: held / withdrawn / breach / fallen)。ADVの分岐に使う */
  outcome: string | null;
  width: number; height: number;
  tiles: readonly ViewTile[];
  units: readonly ViewUnit[];
  pendingMove: { unit: string; from: Pos } | null;
  prompt: Prompt | null;
  /** 戦闘中に立ったフラグ(ADVへ渡す) */
  flags: Readonly<Record<string, FlagValue>>;
  /** 回数制スキルなどの残り回数 */
  counters: Readonly<Record<string, number>>;
  canUndo: boolean;
}

export interface Prediction { heal: boolean; amount: number; remaining: number; bonus: string | null; detail?: unknown }
export interface ReachCell { x: number; y: number; path: Pos[] }

// ---------- 保存 ----------
/** 戦闘の途中状態。JSON にそのまま保存できる。乱数の状態を含む */
export interface Snapshot {
  schema: 1;
  battleId: string;
  ruleset: string;
  /** 戦闘定義の内容から計算した識別値。定義が変わった保存データを見分ける */
  defHash: string;
  rng: { seed: number; state: number };
  state: unknown;
}

// ---------- 戦闘 ----------
export interface Battle {
  readonly battleId: string;
  readonly chapterId: string;
  readonly ruleset: string;
  /** 盤面の読み取り専用コピー(書き換えても戦闘には影響しない) */
  view(): BattleView;
  /** いま合法な操作の一覧。行動は「移動先+行動」の形で列挙する(仮移動 move は含めない) */
  legalActions(): Command[];
  /** 操作が合法か調べる(盤面は変えない) */
  check(cmd: Command): { ok: true } | { ok: false; reason: string };
  /** 操作を適用する。非合法なら盤面は変わらない */
  apply(cmd: Command): CommandResult;
  /** ユニットがいま移動できるマスと経路(自分の位置を含む) */
  reachable(unit: string): ReachCell[];
  /** 行動の結果予測(乱数を消費しない)。その操作がいま合法な時だけ返す。非合法なら null */
  predict(cmd: ActionCommand): Prediction | null;
  /** 敵の攻撃が届きうるマス("x,y") */
  threatCells(): string[];
  snapshot(): Snapshot;
}

export const posKey = (p: Pos): string => `${p.x},${p.y}`;
export const manhattan = (a: Pos, b: Pos): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** 定義の識別値(FNV-1a 32bit)。キーの並びに依存しないよう、キーを並べ替えてから計算する */
export function stableHash(value: unknown): string {
  const norm = (v: unknown): unknown => Array.isArray(v) ? v.map(norm)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, norm((v as Record<string, unknown>)[k])]))
    : v;
  const s = JSON.stringify(norm(value));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o as object)) deepFreeze(v); }
  return o;
}
