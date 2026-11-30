/**
 * 戦闘定義・キャンペーン定義(JSON)の型と検査。
 *
 * - 章(chapter)と戦闘(battle)は別のIDを持つ。1章に戦闘がいくつあってもよい。
 * - マップの大きさ・地形・ユニット数・増援・勝敗条件・経験値は戦闘ごとにJSONで決める。
 * - ここで扱うのは legacy-s01 ルールセット(本編の現行ルール)の定義。
 *   LAB ルールセットは LAB の設定JSON(src/engine/config.ts)をそのまま使う。
 */
import type { FlagValue, Pos } from './api';

export interface TileKindDef { kind: string; walk: boolean; h: number }
export interface MapDef {
  /** 上の行から順。1文字が1マス。全行が同じ長さ */
  rows: string[];
  /** 文字 → 地形 */
  legend: Record<string, TileKindDef>;
}

export interface LegacyUnitDef {
  id: string; name: string; role: string; team: 'ally' | 'enemy';
  x: number; y: number;
  hp: number; maxHp?: number;
  atk: number; def: number; res?: number;
  move: number; range: number;
  /** 出現ラウンド(1 = 最初から盤面にいる)。2以上は増援・途中合流 */
  joinRound?: number;
  /** skills のキー */
  skill?: string | null;
  /** 経験値で成長するユニットの初期値 */
  growth?: { level: number; exp: number; speed: number };
}

export type SkillDef =
  /** 攻撃スキル。防御側のどの能力値で減らすかを変える(魔法 = res) */
  | { kind: 'attack'; defense: 'def' | 'res' }
  /** 回復スキル。uses を省くと回数無制限。uses は戦闘全体での残り回数 */
  | { kind: 'heal'; amount: number; range: [number, number]; uses?: number | null }
  /** 迎撃。隣の味方への近接攻撃を無効にし、攻撃側に「隙」を付ける。使うかどうかは操作側に問い合わせる */
  | { kind: 'intercept'; uses: number; expose: boolean };

/** レベルアップ1回ぶんの上昇量。配列は「レベル2で[0]、レベル3で[1]…」と順に使い、末尾まで行ったら先頭へ戻る */
export interface GrowthTable { hp: number; atk: number | number[]; def: number | number[]; speed: number | number[] }

export interface LegacyRules {
  /** 攻撃の最低ダメージ */
  minDamage: number;
  /** 「隙」のある相手への追加ダメージ(1回で消える) */
  exposedBonus: number;
  /** 出現したラウンドの敵は行動しない */
  arrivalRest: boolean;
  /** 盤面に同時にいられる敵の上限。超える増援は次のラウンド以降に持ち越す。null = 上限なし */
  maxEnemiesOnField?: number | null;
  /** 経験値。null = この戦闘では経験値なし */
  exp: null | { hit: number; kill: number; perLevel: number; tables: Record<string, GrowthTable> };
}

/** 勝敗の判定。上から順に調べ、最初に当てはまったものが結果になる */
export type CheckDef = ({
  /** 指定ユニットが戦闘不能 */
  type: 'unitDown'; unit: string;
} | {
  /** 味方のだれか1人でも戦闘不能 */
  type: 'anyAllyDown';
} | {
  /** 敵が指定マスに入った */
  type: 'enemyOnCell'; cell: Pos;
} | {
  /** 敵がすべて出現済みで、全員戦闘不能 */
  type: 'rout';
} | {
  /** 指定ラウンドの敵フェイズが終わるまで持ちこたえた */
  type: 'holdRounds'; rounds: number;
}) & { result: 'victory' | 'defeat'; outcome: string };

export type EnemyAiDef =
  /** 届く相手のうちHPの低い相手を狙う。届かなければ近づく(S01 の敵AI) */
  | { type: 'hunt'; focus?: { unit: string; bonus: number } }
  /** 指定マスへ最短で向かい、届く相手がいれば攻撃する(第2話の敵AI) */
  | { type: 'seekCell'; cell: Pos };

/** 出来事が条件に合ったらフラグを立てる。when の各項目が出来事の同名の項目と一致した時に成立 */
export interface FlagRule { flag: string; value?: FlagValue; when: { type: string } & Record<string, unknown> }

export interface BattleDef {
  schema: 1;
  id: string;
  /** 所属する章のID */
  chapter: string;
  ruleset: 'legacy-s01';
  title?: string;
  note?: string;
  map: MapDef;
  units: LegacyUnitDef[];
  skills: Record<string, SkillDef>;
  rules: LegacyRules;
  checks: CheckDef[];
  enemyAi: EnemyAiDef;
  flags?: FlagRule[];
  party?: PartyPolicy;
}

/**
 * 味方の能力値をどこから取るか(Phase 4)。省略時は stats: 'fixed'、hp: 'scripted'(この定義の値をそのまま使う)。
 *   stats: 'carry' … Lv・EXP・能力値をキャンペーンのロスターから受け取る
 *   hp: 'full' … 最大HPで始める / 'scripted' … 開始時HPはこの定義の値(最大HPを超える分は切り詰める)
 */
export interface PartyPolicy { stats?: 'fixed' | 'carry'; hp?: 'scripted' | 'full' }

/** 検証用の派生定義。元の定義を書き換えずに、敵数・能力値・ターン数・経験値などを個別に変える */
export interface BattleVariant {
  id: string;
  base: string;
  title?: string;
  note?: string;
  removeUnits?: string[];
  patchUnits?: Record<string, Partial<LegacyUnitDef>>;
  addUnits?: LegacyUnitDef[];
  rules?: Partial<Omit<LegacyRules, 'exp'>> & { exp?: Partial<NonNullable<LegacyRules['exp']>> | null };
  /** holdRounds の判定のラウンド数を変える */
  holdRounds?: number;
  /** 判定をまるごと差し替える */
  checks?: CheckDef[];
}

export interface CampaignDef {
  schema: 1;
  id: string;
  title?: string;
  chapters: {
    id: string; title?: string; battles: string[]; roster?: RosterEvent[];
    /** この章が所有するフラグと初期値(Phase 4)。1つのフラグを所有できるのは1つの章だけ */
    flagDefaults?: Record<string, FlagValue>;
  }[];
}

/** 在籍状態。active=仲間 / guest=一時同行 / away=不在(能力値は保持)/ left=離脱(能力値は保持) */
export type RosterStatus = 'active' | 'guest' | 'away' | 'left';
/** 起こる時点。章の開始 / 章のクリア / フラグが立った時 / 戦闘に初めて勝った時 */
export type RosterWhen = 'start' | 'clear' | { flag: string } | { battleWon: string };
/**
 * ロスターの出来事。char がロスターにいなければ初期値で加え、在籍状態を status にする。キャンペーン中に1回だけ起こる。
 * id は、キャンペーンの中で重複しない固有の名前。「起こし済み」の記録に使うので、一度決めたら変えない(並べ替えや追加をしても変わらない)。
 */
export interface RosterEvent { id: string; at: RosterWhen; char: string; status: RosterStatus }

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

export function mapSize(map: MapDef): { width: number; height: number } {
  return { width: map.rows[0]?.length ?? 0, height: map.rows.length };
}

/** 定義の誤りを列挙する。空配列なら問題なし */
export function validateBattleDef(d: BattleDef): string[] {
  const errs: string[] = [], E = (s: string) => errs.push(s);
  if (!d || typeof d !== 'object') return ['定義がオブジェクトではない'];
  if (d.schema !== 1) E('schema は 1');
  if (!d.id) E('id がない');
  if (!d.chapter) E('chapter がない');
  if (d.ruleset !== 'legacy-s01') E('ruleset は legacy-s01');
  if (d.party?.stats !== undefined && d.party.stats !== 'fixed' && d.party.stats !== 'carry') E('party.stats は fixed か carry');
  if (d.party?.hp !== undefined && d.party.hp !== 'scripted' && d.party.hp !== 'full') E('party.hp は scripted か full');
  const rows = d.map?.rows;
  if (!Array.isArray(rows) || !rows.length || !rows[0].length) { E('map.rows が空'); return errs; }
  const { width, height } = mapSize(d.map);
  rows.forEach((r, y) => {
    if (r.length !== width) E(`map.rows[${y}] の長さが ${width} ではない`);
    for (const ch of r) if (!d.map.legend[ch]) E(`map.rows[${y}] の文字 "${ch}" が legend にない`);
  });
  const inMap = (p: Pos) => Number.isInteger(p?.x) && Number.isInteger(p?.y) && p.x >= 0 && p.y >= 0 && p.x < width && p.y < height;
  const walk = (p: Pos) => inMap(p) && !!d.map.legend[rows[p.y][p.x]]?.walk;
  const ids = new Set<string>(), start = new Set<string>();
  if (!Array.isArray(d.units) || !d.units.length) E('units が空');
  for (const u of d.units || []) {
    const w = `units[${u.id}]`;
    if (!u.id) E('id のないユニットがある'); else if (ids.has(u.id)) E(`${w}: id が重複`); ids.add(u.id);
    if (u.team !== 'ally' && u.team !== 'enemy') E(`${w}: team は ally / enemy`);
    for (const k of ['hp', 'atk', 'def', 'move', 'range'] as const) if (!Number.isInteger(u[k]) || u[k] < 0) E(`${w}: ${k} は0以上の整数`);
    if (u.hp < 1) E(`${w}: hp は1以上`);
    if (u.maxHp !== undefined && (!Number.isInteger(u.maxHp) || u.maxHp < u.hp)) E(`${w}: maxHp は hp 以上の整数`);
    const jr = u.joinRound ?? 1;
    if (!Number.isInteger(jr) || jr < 1) E(`${w}: joinRound は1以上の整数`);
    if (!inMap(u)) E(`${w}: 位置 (${u.x},${u.y}) がマップ外`);
    else if (jr === 1) {
      if (!walk(u)) E(`${w}: 初期位置 (${u.x},${u.y}) が通行できない`);
      if (start.has(`${u.x},${u.y}`)) E(`${w}: 初期位置 (${u.x},${u.y}) が重複`); start.add(`${u.x},${u.y}`);
    }
    if (u.skill && !d.skills?.[u.skill]) E(`${w}: skill "${u.skill}" が skills にない`);
  }
  for (const [k, s] of Object.entries(d.skills || {})) {
    if (s.kind === 'heal') { if (!(s.amount > 0) || !Array.isArray(s.range) || s.range[0] < 1 || s.range[1] < s.range[0]) E(`skills.${k}: amount / range が不正`); }
    else if (s.kind === 'intercept') { if (!Number.isInteger(s.uses) || s.uses < 0) E(`skills.${k}: uses は0以上の整数`); }
    else if (s.kind !== 'attack') E(`skills.${k}: kind が不明`);
  }
  const r = d.rules;
  if (!r) E('rules がない');
  else {
    if (!Number.isInteger(r.minDamage) || r.minDamage < 0) E('rules.minDamage は0以上の整数');
    if (!Number.isInteger(r.exposedBonus) || r.exposedBonus < 0) E('rules.exposedBonus は0以上の整数');
    if (r.maxEnemiesOnField != null && (!Number.isInteger(r.maxEnemiesOnField) || r.maxEnemiesOnField < 1)) E('rules.maxEnemiesOnField は1以上の整数か null');
    if (r.exp) {
      for (const k of ['hit', 'kill'] as const) if (!Number.isInteger(r.exp[k]) || r.exp[k] < 0) E(`rules.exp.${k} は0以上の整数`);
      if (!Number.isInteger(r.exp.perLevel) || r.exp.perLevel < 1) E('rules.exp.perLevel は1以上の整数');
      if (!r.exp.tables?.default) E('rules.exp.tables.default がない');
    }
  }
  if (!Array.isArray(d.checks) || !d.checks.length) E('checks が空');
  for (const [i, c] of (d.checks || []).entries()) {
    if (c.result !== 'victory' && c.result !== 'defeat') E(`checks[${i}]: result は victory / defeat`);
    if (!c.outcome) E(`checks[${i}]: outcome がない`);
    if (c.type === 'unitDown' && !ids.has(c.unit)) E(`checks[${i}]: unit "${c.unit}" がいない`);
    if (c.type === 'enemyOnCell' && !inMap(c.cell)) E(`checks[${i}]: cell がマップ外`);
    if (c.type === 'holdRounds' && (!Number.isInteger(c.rounds) || c.rounds < 1)) E(`checks[${i}]: rounds は1以上の整数`);
  }
  if (!d.enemyAi) E('enemyAi がない');
  else if (d.enemyAi.type === 'seekCell') { if (!inMap(d.enemyAi.cell)) E('enemyAi.cell がマップ外'); }
  else if (d.enemyAi.type !== 'hunt') E('enemyAi.type が不明');
  return errs;
}

/** 派生定義を元の定義に重ねた、新しい戦闘定義を返す(元の定義は変えない) */
export function applyVariant(base: BattleDef, v: BattleVariant): BattleDef {
  if (v.base !== base.id) throw new Error(`派生 ${v.id} の base は ${v.base}(渡された定義は ${base.id})`);
  const d = clone(base);
  d.id = v.id;
  if (v.title) d.title = v.title;
  if (v.note) d.note = v.note;
  if (v.removeUnits) d.units = d.units.filter((u) => !v.removeUnits!.includes(u.id));
  for (const [id, patch] of Object.entries(v.patchUnits || {})) {
    const u = d.units.find((x) => x.id === id);
    if (!u) throw new Error(`派生 ${v.id}: patchUnits の "${id}" が元の定義にいない`);
    Object.assign(u, clone(patch));
  }
  if (v.addUnits) d.units.push(...clone(v.addUnits));
  if (v.rules) {
    const { exp, ...rest } = v.rules;
    Object.assign(d.rules, clone(rest));
    if (exp === null) d.rules.exp = null;
    else if (exp) d.rules.exp = Object.assign({ hit: 0, kill: 0, perLevel: 100, tables: { default: { hp: 0, atk: 0, def: 0, speed: 0 } } }, d.rules.exp || {}, clone(exp));
  }
  if (v.checks) d.checks = clone(v.checks);
  if (v.holdRounds !== undefined) {
    const c = d.checks.find((x) => x.type === 'holdRounds');
    if (!c || c.type !== 'holdRounds') throw new Error(`派生 ${v.id}: 元の定義に holdRounds の判定がない`);
    c.rounds = v.holdRounds;
  }
  const errs = validateBattleDef(d);
  if (errs.length) throw new Error(`派生 ${v.id} の定義に問題があります:\n` + errs.join('\n'));
  return d;
}

/** キャンペーンの誤りを列挙する。battles は戦闘ID → 戦闘の所属章 */
export function validateCampaign(c: CampaignDef, battleChapters: Record<string, string>): string[] {
  const errs: string[] = [], seenCh = new Set<string>(), seenB = new Set<string>();
  if (c.schema !== 1) errs.push('schema は 1');
  for (const ch of c.chapters || []) {
    if (seenCh.has(ch.id)) errs.push(`章 ${ch.id} が重複`); seenCh.add(ch.id);
    for (const b of ch.battles) {
      if (seenB.has(b)) errs.push(`戦闘 ${b} が複数の章にある`); seenB.add(b);
      if (!(b in battleChapters)) errs.push(`戦闘 ${b} の定義がない`);
      else if (battleChapters[b] !== ch.id) errs.push(`戦闘 ${b} の chapter は ${battleChapters[b]}(章 ${ch.id} に置かれている)`);
    }
  }
  return errs;
}

export interface BattleSlot { chapter: string; battle: string; indexInChapter: number; index: number }
/** キャンペーン内の戦闘を、進行順に並べる */
export function battleOrder(c: CampaignDef): BattleSlot[] {
  const out: BattleSlot[] = [];
  for (const ch of c.chapters) ch.battles.forEach((battle, i) => out.push({ chapter: ch.id, battle, indexInChapter: i, index: out.length }));
  return out;
}
export const nextBattle = (c: CampaignDef, battleId: string): BattleSlot | null => {
  const order = battleOrder(c), i = order.findIndex((s) => s.battle === battleId);
  return i >= 0 && i + 1 < order.length ? order[i + 1] : null;
};
