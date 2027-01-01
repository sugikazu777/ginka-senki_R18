/**
 * 共通戦闘エンジンの型定義。
 * Phase 1: SLG LAB v0.2.0 の js/data.js・config.js・core.js・lab.js のデータ形をそのまま型にしたもの。
 * DOM・PixiJS・localStorage には依存しない。
 */

/** [HP, 力/魔力, 技, 速さ, 守備, 魔防] */
import type { ArtId } from './arts';
import type { Tech2Id } from './arts2';

export type Stat6 = number[];
export type Team = 'player' | 'enemy';
/** 盤面のユニットの陣営。neutral は戦わない味方(第1話の荷馬車)。行動順に入らず、勝敗判定にも数えない */
export type UnitTeam = Team | 'neutral';
/** fang(牙)は追加の敵(魔狼)だけが使う。味方の武器には使えない(設定の検証で止める) */
export type WeaponType = 'sword' | 'lance' | 'axe' | 'bow' | 'magic' | 'staff' | 'fang';
export type Objective = 'rout' | 'boss' | 'survive' | 'seize';
export type EnemyAiCode = 'c' | 'g' | 'b';
export type EnemyAi = 'charge' | 'guard' | 'boss';
export type PassiveId = 'banner' | 'shield' | 'prayer' | 'snipeCrit' | 'evade' | 'snipe' | 'crit' | 'focus';
export type StatKey = 'maxhp' | 'pow' | 'skl' | 'spd' | 'def' | 'res';

export interface Terrain { id: string; name: string; cost: number; def: number; avo: number; heal?: number; noArmor?: boolean }

/** data.js の武器(敵と原版プリセットが使う) */
export interface BaseWeapon { name: string; type: WeaponType; mt: number; hit: number; crit: number; rmin: number; rmax: number; magic: boolean }
/** 戦闘中のユニットが持つ武器。反撃射程 crmin〜crmax は能動射程と別に持つ */
export interface Weapon extends BaseWeapon { crmin: number; crmax: number }

// magicChance: 大盾(shield)が魔法の攻撃を受けた時の発動率%。省くと chance と同じ(今までどおり)
// adjDef / adjRes: 大盾(shield)を持つユニットに隣接する味方の守備 / 魔防への加算。省くと 0(今までどおり)
export interface Passive { id: PassiveId; name?: string; range?: number; value?: number; chance?: number; magicChance?: number; adjDef?: number; adjRes?: number; reduce?: number; heal?: number }

// ---------- 設定(JSON) ----------
export interface Rules {
  weaponMight?: 'equip' | 'milestone';
  doubleMode: 'both' | 'active' | 'none';
  doubleSpd: number;
  playerDouble: boolean;
  enemyDouble: boolean;
  playerSureHit: boolean;
  playerEvade: boolean;
  playerCrit: boolean;
  enemyCrit: boolean;
  critMult: number;
  critOrder: 'after' | 'before';
  triangle: boolean;
  growth: 'random' | 'fixed';
  autoWeapon: boolean;
  healPassive: boolean;
  shieldPassive: boolean;
  lose: 'lord' | 'all';
  potionCount: number[];
  potionHeal: number;
  story: 'orig' | 'none';
  fionaZoc: boolean;
  selfHeal: boolean;
  /** 奥義(LAB の実験ルール。arts.ts)。省くと false */
  art?: boolean;
  /** 連携・支援(LAB の実験ルール。arts.ts)。省くと false。combo は art も ON の時だけ働く */
  flank?: boolean; link?: boolean; support?: boolean; combo?: boolean; guardSwap?: boolean;
  /** 奥義・合体奥義の改訂版(ART2。arts2.ts)。art2 は art、combo2 は art も ON の時だけ働く。省くと false(旧版のまま) */
  art2?: boolean; combo2?: boolean;
  /** 紅椿(改訂版・構え)の確定回避の上限。0 か省略 = 敵フェイズ中は無制限(R3)、1 = R1、2 = R2 */
  camelliaCap?: number;
}
export interface ExpRules {
  killBase: number; killLvCoef: number; killMin: number; killMax: number; bossBonus: number;
  hitBase: number; hitLvCoef: number; hitMin: number; hitMax: number;
  miss: number; heal: number; activeRate: number; counterRate: number; maxLv: number;
}
export interface ConfigWeapon { name: string; type: WeaponType; mt: number; hit: number; crit: number; magic: boolean; range?: [number, number]; counter?: [number, number] }
export interface ConfigChar {
  name: string; cls: string; asset: string; origId?: string; lord: boolean; armor: boolean; zoc: boolean;
  powBonus?: number[]; levelStats?: Record<string, number[]>; joinStage: number; joinLv: number; joinExp: number; baseLv: number;
  base: Stat6; grow: Stat6; mov: number;
  range: [number, number]; counter: [number, number];
  weapons: ConfigWeapon[];
  passive?: Passive | null;
}
/** [兵種 or ボスID, Lv, x, y, AI] */
export type EnemySpec = [string, number, number, number, EnemyAiCode];
export interface ReinforceSpec { turn: number; units: EnemySpec[] }
export interface TestRosterEntry extends Partial<Record<StatKey, number>> { id: string; lv?: number; exp?: number }
export interface ConfigStage {
  objective: Objective; turns?: number; stdLv: number;
  players: Record<string, [number, number]>;
  enemies: EnemySpec[]; reinforce: ReinforceSpec[];
  testRoster?: TestRosterEntry[];
  /** 地形の差し替え(LAB の実験)。省くと原版の地形 */
  map?: string[];
  /** 通常の敵と増援のレベルの加算(LAB の実験)。能力だけ上がり、経験値は元のレベルで計算する。省くと 0 */
  enemyLvUp?: number;
}
export interface ConfigBoss { lv: number; stats: Stat6; mov: number; weapon: string }
export interface ConfigEnemyClass { powBonus?: number[]; base: Stat6; grow: Stat6; mov: number; weapons: string[] }
export interface Config {
  schema: number; preset: string; label?: string; title?: string; basedOn?: string;
  order: string[];
  chars: Record<string, ConfigChar>;
  rules: Rules; exp: ExpRules;
  stages: ConfigStage[];
  bosses: Record<string, ConfigBoss>;
  enemyClasses: Record<string, ConfigEnemyClass>;
}

// ---------- 基礎データ(data.js) ----------
export interface BaseChar { name: string; cls: string; lv: number; base: Stat6; grow: Stat6; mov: number; weapons: string[]; skill: PassiveId; skillName: string; skillDesc: string; lord?: boolean; armor?: boolean }
export interface BaseEnemyClass { name: string; sprite: string; base: Stat6; grow: Stat6; mov: number; weapons: string[]; armor?: boolean }
export interface BaseBoss { name: string; cls: string; lv: number; stats: Stat6; mov: number; weapon: string; armor?: boolean; /** 表示に使う絵(追加のボスは既存の絵を流用)。無ければボスID */ sprite?: string }
export interface BaseStage {
  title: string; objective: Objective; turns?: number; bg: string; map: string[];
  /** 原版の初期位置(加入順の配列) */
  players: [number, number][];
  join: string[];
  enemies: EnemySpec[]; reinforce: ReinforceSpec[];
  /** false なら一枚絵のマップを敷かない(追加の話。LAB の画面だけが使う) */
  paint?: boolean;
}

// ---------- 実行時データ(config.js の K.apply が組み立てるもの) ----------
export interface CharDef extends Omit<ConfigChar, 'weapons'> { lv: number; skill: PassiveId | null; skillName: string; skillDesc: string; weapons: Weapon[] }
export interface BossDef extends BaseBoss { }
export interface EnemyClassDef extends BaseEnemyClass { powBonus?: number[] }
export interface StageDef extends Omit<BaseStage, 'players' | 'objective' | 'turns' | 'enemies' | 'reinforce' | 'map'>, Omit<ConfigStage, 'map'> { map: string[]; join: string[]; enemyBlock?: {x:number;y:number} }

export interface GameData {
  CFG: Config;
  MAP_W: number; MAP_H: number;
  TERRAIN: Record<string, Terrain>;
  WEAPONS: Record<string, BaseWeapon>;
  STAT_NAMES: string[];
  STAT_KEYS: StatKey[];
  CHAR_ORDER: string[];
  CHARS: Record<string, CharDef>;
  BOSSES: Record<string, BossDef>;
  ENEMY_CLASSES: Record<string, EnemyClassDef>;
  STAGES: StageDef[];
}

// ---------- 戦闘 ----------
export interface RosterEntry extends Record<StatKey, number> { id: string; lv: number; exp: number }

export interface Unit extends Record<StatKey, number> {
  /** A staged arrival waits through this enemy phase, but can defend itself. */
  waitThroughTurn?: number;
  uid: string; id: string; team: UnitTeam; name: string; cls: string; sprite: string; portrait: string | null;
  lv: number; exp: number; hp: number;
  bonus?: number; mov: number; weapon: Weapon; armor: boolean;
  x: number; y: number; acted: boolean; alive: boolean;
  // 味方だけ
  skill?: PassiveId | null; passive?: Passive | null; lord?: boolean; zoc?: boolean; potions?: number;
  // 敵だけ
  boss?: boolean; ai?: EnemyAi;
  // 荷馬車だけ: 残りの補給回数と、1回の回復量
  supplies?: number; supplyHeal?: number;
  // 奥義(rules.art): 使ったか / 不落の大盾の効果中か(次の味方フェイズの始めに消える)
  /** 経験値の計算に使うレベル(stages[].enemyLvUp で能力だけ上げた敵)。省くと lv */
  expLv?: number;
  artUsed?: boolean; bulwark?: boolean;
  // 改訂版(rules.art2 / combo2)の効果。どれも次の味方フェイズの始めに消える(canto は行動の終わりに消える)
  /** 不落の白百合を、この味方(uid)だけのために発動している(白銀の誓剣)。省くと隣の全員 */
  bulwarkOnly?: string[];
  /** 不落の白百合の反撃を、別の味方(by)が受け持つ(紅蓮の城壁=magic・白百合と紅椿=crit) */
  bulwarkCounter?: { by: string; mode: 'magic' | 'crit' };
  /** 紅椿の構え: left=確定回避の残り(null=無制限)、crit=最初の反撃が必ず必殺になる(まだ使っていない) */
  stance?: { left: number | null; crit: boolean };
  /** 椿の見守る庭: この味方(uid)への敵の攻撃を代わりに受け、必ず回避する */
  coverFor?: string;
  /** 再移動できる残りの移動力(流星一閃・風舞う紅椿の直後だけ) */
  canto?: number;
}

/** 0以上1未満の乱数を返す。getState / setState で途中状態を保存・復元できる */
export interface Rng { (): number; getState(): number; setState(state: number): void }

export type LogEntry =
  | { type: 'milestone'; t: number; unit: string; bonus: number }
  | { type: 'weapon'; t: number; unit: string; weapon: string }
  | { type: 'turn'; t: number; alive: string[] }
  | { type: 'enemyPhase'; t: number }
  | { type: 'strike'; t: number; ph: Team; att: string; tgt: string; role: StrikeRole; hit: boolean; crit: boolean; shield: boolean; dmg: number; hp: number; kill: boolean }
  | { type: 'retreat'; t: number; unit: string; by: string }
  | { type: 'exp'; t: number; unit: string; amt: number; src: 'combat' | 'heal'; lv: number; exp: number }
  | { type: 'levelup'; t: number; unit: string; lv: number; gains: number[] }
  | { type: 'heal'; t: number; unit: string; tgt: string; amt: number; src: 'staff' | 'terrain' | 'passive' | 'art' }
  | { type: 'potion'; t: number; unit: string; amt: number }
  /** 荷馬車からの補給(unit=受けた味方、from=荷馬車) */
  | { type: 'supply'; t: number; unit: string; from: string; amt: number }
  | { type: 'action'; t: number; unit: string; kind: ActionKind; moved: boolean }
  | { type: 'reinforce'; t: number; units: string[] }
  /** 奥義を使った(tgt=選んだ相手。自分が対象の奥義では自分) */
  | { type: 'art'; t: number; unit: string; art: ArtId; tgt: string }
  /** 不落の大盾(unit)が、隣の味方(for)への敵(by)の攻撃を代わりに受けた。swap=守りの交代(rules.guardSwap)で受けた */
  | { type: 'cover'; t: number; unit: string; for: string; by: string; swap?: boolean; art?: string }
  /** 合体奥義(unit と partner) */
  | { type: 'combo'; t: number; unit: string; partner: string; tgt: string }
  /** 改訂版の技(rules.art2 / combo2)。unit=操作した人、x,y=選んだマス、tgt=選んだユニット(いれば) */
  | { type: 'tech'; t: number; unit: string; partner?: string; id: Tech2Id; x: number; y: number; tgt?: string }
  /** 改訂版: 踏み込み(銀花流星のリリア) */
  | { type: 'leap'; t: number; unit: string; from: [number, number]; to: [number, number] }
  /** 改訂版: 再移動(stay=その場で終えた) */
  | { type: 'canto'; t: number; unit: string; from: [number, number]; to: [number, number]; stay: boolean }
  /** 改訂版: 確定回避(紅椿の構え=stance / 椿の見守る庭=cover) */
  | { type: 'evade'; t: number; unit: string; by: string; why: 'stance' | 'cover' }
  /** 改訂版: 特殊反撃(紅蓮の城壁・白百合と紅椿)。unit=反撃した人、for=受け止めたフィオナ */
  | { type: 'artCounter'; t: number; unit: string; for: string; by: string }
  /** LAB の画面の「1手戻す」で、unit(名前)の行動を取り消した(エンジンは出さない。画面が書く) */
  | { type: 'undo'; t: number; unit: string }
  /** 支援: a と b の絆が rank に上がった */
  | { type: 'support'; t: number; a: string; b: string; rank: number }
  | { type: 'end'; t: number; result: string };

/** link=連携攻撃(rules.link)の追い打ち */
export type StrikeRole = 'active' | 'counter' | 'follow' | 'counterFollow' | 'link';
export type ActionKind = 'attack' | 'heal' | 'potion' | 'wait' | 'seize' | 'supply' | 'art';

export interface BattleMeta { mode: string; startedAt: string; startRoster: RosterEntry[]; enemies: unknown[] }

export interface BattleState {
  stageIdx: number; stage: StageDef; turn: number; phase: Team;
  units: Unit[]; bossDefeated: boolean; w: number; h: number;
  seed: number; rng: Rng; log: LogEntry[]; eseq: number;
  /** 制圧した(操作側が立てる) */
  seized?: boolean;
  result?: string;
  /** 支援(rules.support)の絆。キーは2人のIDを並べ替えて | でつないだもの */
  bonds?: Record<string, { rank: number; pts: number }>;
  meta?: BattleMeta;
}

export interface ReachNode { x: number; y: number; cost: number; prev: string | null }
export type ReachMap = Map<string, ReachNode>;
export interface ReachOptions { unlimited?: boolean; ignoreUnits?: boolean }
/** 移動範囲の計算に必要な項目だけ(距離場の計算では仮のユニットを渡す) */
export type Mover = Pick<Unit, 'x' | 'y' | 'mov' | 'team'> & { armor?: boolean };

export interface StrikeForecast { dmg: number; critDmg: number; hit: number; crit: number; double: boolean; tri: number }
export interface Forecast { a: StrikeForecast; d: StrikeForecast | null }
export interface LevelUp { lv: number; gains: number[] }
export interface StrikeEvent { att: Unit; tgt: Unit; role: StrikeRole; hit: boolean; crit: boolean; dmg: number; shield: boolean; kill?: boolean; tgtHp?: number }
export interface ExpResult { unit: Unit; amt: number; before: { lv: number; exp: number }; ups: LevelUp[] }
/** defender=実際に受けた相手(不落の大盾・守りの交代で替わることがある) */
export interface CombatResult { forecast: Forecast; events: StrikeEvent[]; exp: ExpResult | null; defender?: Unit }
export interface HealEvent { unit: Unit; amt: number }
/** 奥義の結果。events=攻撃(紅椿は反撃も含む)、heals=回復、exp=使った味方の経験値 */
export interface ArtResult { art: ArtId | 'combo'; user: Unit; partner?: Unit; target: Unit; events: StrikeEvent[]; heals: HealEvent[]; exp: ExpResult | null }
export interface EnemyPlan { x: number; y: number; target: Unit | null; path: { x: number; y: number }[]; score?: number }

// ---------- 改訂版の技(rules.art2 / combo2。arts2.ts) ----------
/** 技で選ぶもの(マスと、そこにいるユニット)。self の技では起点の人のマス */
export interface TechPick { x: number; y: number; unit?: Unit }
/** 使える技1つ。picks=選べるもの(1つ以上)。partner=合体奥義の相方 */
export interface TechOption { def: import('./arts2').Tech2Def; partner?: Unit; picks: TechPick[] }
/** 技の処理の1段階(演出はこの順に見せる)。strike=攻撃 / heal=回復 / move=踏み込み / effect=続く効果 / react=再行動 / canto=再移動できる */
export type TechStep =
  | { k: 'strike'; att: Unit; tgt: Unit; dmg: number; crit: boolean; kill: boolean; hp: number; rate: number }
  | { k: 'heal'; by: Unit; unit: Unit; amt: number }
  | { k: 'move'; unit: Unit; from: { x: number; y: number }; to: { x: number; y: number } }
  | { k: 'effect'; unit: Unit; text: string; until: 'enemyPhaseEnd' }
  | { k: 'react'; unit: Unit }
  | { k: 'canto'; unit: Unit; mov: number };
/** 技の結果。user=操作した人、origin=射程の起点の人、area=範囲のマス、react=もう一度行動できる人、canto=再移動できる人 */
export interface TechResult {
  id: import('./arts2').Tech2Id; name: string; user: Unit; partner?: Unit; origin: Unit; pick: TechPick;
  steps: TechStep[]; events: StrikeEvent[]; heals: HealEvent[]; exp: ExpResult | null;
  area: { x: number; y: number }[]; react?: Unit; canto?: Unit;
}
