/**
 * 設定(ルール・経験値・キャラ・敵・配置)の既定値、プリセット、入力検証、実行時データの組み立て。
 * SLG LAB v0.2.0 の js/config.js の移植。原本との違いは次の2点だけ:
 *  - グローバルな S を書き換えず、buildGameData(cfg) が実行時データを返す
 *  - ブラウザ保存(loadStored / store)は持たない
 */
import { BASE, EXT } from './base-data';
import type { BaseStage, BaseWeapon, CharDef, Config, ConfigBoss, ConfigChar, ConfigEnemyClass, ConfigStage, ExpRules, GameData, Passive, PassiveId, Rules, StageDef } from './types';

export const APP_VERSION = '0.2.0';
export const SCHEMA = 1;

export const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o));
const NSTAGE = BASE.STAGES.length;
// LAB v0.4.0: 追加の話(第7話〜)と追加の敵(base-data.ts の EXT)。設定の stages が NSTAGE 個を超える時だけ使う。
// NSTAGE 個の設定は、追加データの有無にかかわらず従来(LAB v0.2.0 / v0.3.1)と同じ結果・同じ検証メッセージになる
export const NSTAGE_MAX = NSTAGE + EXT.STAGES.length;
const ALL_WEAPONS: Record<string, BaseWeapon> = Object.assign({}, BASE.WEAPONS, EXT.WEAPONS);
/** 追加の話を含む設定か(stages が NSTAGE 個を超え、NSTAGE_MAX 個以下) */
export const extended = (cfg: unknown): boolean => { const st = (cfg as { stages?: unknown } | null)?.stages; return Array.isArray(st) && st.length > NSTAGE && st.length <= NSTAGE_MAX; };
/** 第 i+1 話の地形・題名・背景 */
/** 差し替える地形(stages[].map)の縦横の上限 */
export const MAP_MAX = 40;
export const baseStage = (i: number): Omit<BaseStage, 'join'> & { join?: string[]; stdLv?: number } => (i < NSTAGE ? BASE.STAGES[i] : EXT.STAGES[i - NSTAGE]);

// ---------- 既定値 ----------
export const DEFAULT_RULES: Rules = {
  doubleMode: 'both',      // 二回攻撃: both=能動・反撃双方 / active=能動のみ / none=なし
  doubleSpd: 4,            // 追撃に必要な速さの差
  playerDouble: true,      // 味方の追撃
  enemyDouble: true,       // 敵の追撃
  playerSureHit: false,    // 味方必中
  playerEvade: true,       // 味方回避(OFF=敵の攻撃は必ず当たる)
  playerCrit: true,        // 味方必殺
  enemyCrit: true,         // 敵必殺
  critMult: 3,             // 必殺倍率
  critOrder: 'after',      // 必殺計算順: after=防御減算後に倍率 / before=減算前に倍率
  triangle: true,          // 三すくみ
  growth: 'random',        // 成長方式: random=原版ランダム / fixed=固定
  autoWeapon: true,        // 自動武器更新(第3話・第5話で武器が1段階上がる)
  healPassive: true,       // 回復パッシブ(prayer)
  shieldPassive: true,     // 盾パッシブ(shield)
  lose: 'lord',            // 敗北条件: lord=主人公離脱 / all=味方全員戦闘不能
  potionCount: [3, 3, 3, 3, 3, 3], // 章別の傷薬所持数(1人あたり)
  potionHeal: 12,          // 傷薬の回復量
  story: 'orig',           // ADV: orig=原版の会話を再生 / none=再生しない
  fionaZoc: false,         // フィオナ(chars の zoc: true のキャラ)の常時ZOC。項目が無い旧JSONは false
  selfHeal: false,         // 杖持ち(エリス)が自分自身を回復できる。項目が無い旧JSONは false
};
export const DEFAULT_EXP: ExpRules = {
  killBase: 40, killLvCoef: 5, killMin: 12, killMax: 80, bossBonus: 30, // 撃破時
  hitBase: 12, hitLvCoef: 2, hitMin: 4, hitMax: 30,                     // ダメージを与えた時
  miss: 1,                                                              // ダメージを与えられなかった時
  heal: 22,                                                             // 杖で回復した時
  activeRate: 100, counterRate: 100,                                    // 能動攻撃時・反撃時の倍率(%)
  maxLv: 20,
};
const legacyPassives = {
  banner: { range: 2, value: 10 }, shield: { chance: 30, reduce: 50 }, prayer: { heal: 3 },
  snipe: { value: 15 }, crit: { value: 15 }, focus: { value: 3 },
};
const PASSIVE_DEFAULTS: Record<PassiveId, Record<string, number>> = {
  ...legacyPassives, snipeCrit: { value: 15 }, evade: { value: 15 },
};
export function passiveDesc(p: Passive | null | undefined): string {
  if (!p) return '';
  switch (p.id) {
    case 'banner': return `周囲${p.range}マスの味方の命中・回避+${p.value}`;
    case 'shield': return `${p.chance}%の確率${p.magicChance !== undefined ? `(魔法は${p.magicChance}%)` : ''}で受けるダメージを${p.reduce}%軽減${p.adjDef || p.adjRes ? `。隣接する味方の${[p.adjDef ? `守備+${p.adjDef}` : '', p.adjRes ? `魔防+${p.adjRes}` : ''].filter(Boolean).join('・')}` : ''}`;
    case 'prayer': return `自軍ターン開始時、隣接する味方のHPを${p.heal}回復`;
    case 'snipeCrit': return `自分から攻撃した時、必殺+${p.value}`;
    case 'evade': return `敵から攻撃された時、敵の命中−${p.value}`;
    case 'snipe': return `自分から攻撃した時、命中+${p.value}`;
    case 'crit': return `必殺率+${p.value}`;
    case 'focus': return `自分から攻撃した時、ダメージ+${p.value}`;
    default: return '';
  }
}

// ---------- 原版プリセット(基礎データから機械的に組み立てる) ----------
const ORIG_ORDER = ['liese', 'brigitte', 'fiona', 'sylvie', 'tsubaki', 'noelle'];
function origChars(): Record<string, ConfigChar> {
  const out: Record<string, ConfigChar> = {};
  const joinStage: Record<string, number> = {};
  BASE.STAGES.forEach((s, i) => s.join.forEach((id) => { joinStage[id] = i + 1; }));
  for (const id of ORIG_ORDER) {
    const c = BASE.CHARS[id], ws = c.weapons.map((k) => BASE.WEAPONS[k]);
    const range: [number, number] = [ws[0].rmin, ws[0].rmax];
    out[id] = {
      name: c.name, cls: c.cls, asset: id, origId: id, lord: !!c.lord, armor: !!c.armor, zoc: id === 'brigitte',
      joinStage: joinStage[id], joinLv: c.lv, joinExp: 0, baseLv: c.lv,
      base: c.base.slice(), grow: c.grow.slice(), mov: c.mov,
      range, counter: range.slice() as [number, number],
      weapons: ws.map((w) => {
        const o: ConfigChar['weapons'][number] = { name: w.name, type: w.type, mt: w.mt, hit: w.hit, crit: w.crit, magic: w.magic };
        if (w.rmin !== range[0] || w.rmax !== range[1]) { o.range = [w.rmin, w.rmax]; o.counter = [w.rmin, w.rmax]; }
        return o;
      }),
      passive: Object.assign({ id: c.skill, name: c.skillName }, PASSIVE_DEFAULTS[c.skill]),
    };
  }
  return out;
}
function origStages(): ConfigStage[] {
  const roster: string[] = [];
  return BASE.STAGES.map((s, i) => {
    s.join.forEach((id) => roster.push(id));
    const players: Record<string, [number, number]> = {};
    roster.forEach((id, k) => { if (s.players[k]) players[id] = s.players[k].slice() as [number, number]; });
    const o: ConfigStage = { objective: s.objective, players, enemies: clone(s.enemies), reinforce: clone(s.reinforce || []), stdLv: [1, 3, 5, 7, 9, 11][i] };
    if (s.turns) o.turns = s.turns;
    return o;
  });
}
function origBosses(): Record<string, ConfigBoss> { const o: Record<string, ConfigBoss> = {}; for (const [id, b] of Object.entries(BASE.BOSSES)) o[id] = { lv: b.lv, stats: b.stats.slice(), mov: b.mov, weapon: b.weapon }; return o; }
function extBosses(): Record<string, ConfigBoss> { const o: Record<string, ConfigBoss> = {}; for (const [id, b] of Object.entries(EXT.BOSSES)) o[id] = { lv: b.lv, stats: b.stats.slice() as ConfigBoss['stats'], mov: b.mov, weapon: b.weapon }; return o; }
function extClasses(): Record<string, ConfigEnemyClass> { const o: Record<string, ConfigEnemyClass> = {}; for (const [id, c] of Object.entries(EXT.ENEMY_CLASSES)) o[id] = { base: c.base.slice() as ConfigEnemyClass['base'], grow: c.grow.slice() as ConfigEnemyClass['grow'], mov: c.mov, weapons: c.weapons.slice() }; return o; }
function origClasses(): Record<string, ConfigEnemyClass> { const o: Record<string, ConfigEnemyClass> = {}; for (const [id, c] of Object.entries(BASE.ENEMY_CLASSES)) o[id] = { base: c.base.slice(), grow: c.grow.slice(), mov: c.mov, weapons: c.weapons.slice() }; return o; }

function presetOrig(): Config {
  return {
    schema: SCHEMA, preset: 'orig_fable', label: 'Fable版原本(比較基準)', title: 'リリウム・サーガ',
    order: ORIG_ORDER.slice(), chars: origChars(),
    rules: clone(DEFAULT_RULES), exp: clone(DEFAULT_EXP),
    stages: origStages(), bosses: origBosses(), enemyClasses: origClasses(),
  };
}

// ---------- 銀花戦記プリセット ----------
// 原版ID → 銀花戦記ID。原版 fiona(回復役)は eris、銀花戦記の fiona は盾役(原版 brigitte)なので注意。
export const ORIG_TO_GINKA: Record<string, string> = { liese: 'lilia', sylvie: 'mina', fiona: 'eris', brigitte: 'fiona', noelle: 'serena', tsubaki: 'celia' };
const GINKA_ORDER = ['lilia', 'mina', 'eris', 'fiona', 'serena', 'celia'];
const GINKA_META: Record<string, { name: string; cls: string; joinStage: number; joinLv: number; passiveName: string }> = {
  lilia: { name: 'リリア', cls: '剣士', joinStage: 1, joinLv: 1, passiveName: '指揮' },
  mina: { name: 'ミーナ', cls: '弓使い', joinStage: 1, joinLv: 1, passiveName: '狙撃' },
  eris: { name: 'エリス', cls: '癒し手', joinStage: 2, joinLv: 2, passiveName: '祈り' },
  fiona: { name: 'フィオナ', cls: '盾騎士', joinStage: 3, joinLv: 4, passiveName: '大盾' },
  serena: { name: 'セレナ', cls: '魔道士', joinStage: 4, joinLv: 6, passiveName: '魔力集中' },
  celia: { name: 'セリア', cls: '技巧剣士', joinStage: 5, joinLv: 8, passiveName: '見切り' },
};
function presetGinka(): Config {
  const o = presetOrig(), oc = o.chars, chars: Record<string, ConfigChar> = {};
  for (const [oid, gid] of Object.entries(ORIG_TO_GINKA)) {
    const c = oc[oid], m = GINKA_META[gid];
    chars[gid] = Object.assign(c, { name: m.name, cls: m.cls, joinStage: m.joinStage, joinLv: m.joinLv, joinExp: 0 });
    c.passive!.name = m.passiveName;
  }
  const P = (i: number, players: ConfigStage['players'], enemies?: ConfigStage['enemies'], reinforce?: ConfigStage['reinforce']) => { o.stages[i].players = players; if (enemies) o.stages[i].enemies = enemies; if (reinforce) o.stages[i].reinforce = reinforce; };
  // 第1話: リリア・ミーナの2人。敵を減らし、突撃してくるのは1体だけにして段階的に接敵させる
  P(0, { lilia: [2, 5], mina: [1, 5] },
    [['bandit', 1, 7, 3, 'c'], ['bandit', 1, 10, 8, 'g'], ['archer', 1, 12, 6, 'g'], ['bandit', 1, 12, 2, 'g'], ['garda', 0, 14, 2, 'b']], []);
  // 第2話: エリス加入の3人
  P(1, { lilia: [1, 5], mina: [0, 4], eris: [0, 5] },
    [['merc', 2, 6, 3, 'c'], ['bandit', 2, 8, 5, 'g'], ['archer', 2, 9, 2, 'g'], ['merc', 3, 11, 6, 'g'], ['bandit', 3, 12, 3, 'g'], ['archer', 3, 13, 5, 'g'], ['vera', 0, 14, 1, 'b']],
    [{ turn: 5, units: [['bandit', 2, 4, 10, 'c']] }]);
  // 第3話: フィオナ加入の4人。門(7,4)を盾役で塞いで8ターン守る
  P(2, { lilia: [5, 4], fiona: [6, 4], mina: [5, 3], eris: [4, 4] },
    [['soldier', 4, 11, 4, 'c'], ['soldier', 4, 12, 3, 'c'], ['archer', 4, 13, 4, 'c'], ['merc', 4, 10, 9, 'c']],
    [{ turn: 2, units: [['soldier', 4, 15, 4, 'c'], ['armor', 4, 15, 5, 'c']] }, { turn: 4, units: [['merc', 4, 15, 10, 'c'], ['mage', 4, 15, 3, 'c']] },
      { turn: 5, units: [['ceres', 0, 15, 4, 'c'], ['soldier', 5, 15, 5, 'c']] }, { turn: 7, units: [['soldier', 5, 15, 4, 'c']] }]);
  // 第4話: セレナ加入の5人。重装兵3体は残し、奥の2体を減らす
  P(3, { lilia: [1, 4], fiona: [2, 4], mina: [1, 5], eris: [0, 4], serena: [1, 3] },
    [['armor', 6, 8, 2, 'g'], ['armor', 6, 9, 7, 'g'], ['archer', 6, 9, 3, 'g'], ['soldier', 6, 9, 4, 'c'], ['mage', 6, 10, 5, 'g'], ['soldier', 7, 11, 4, 'g'], ['merc', 6, 12, 7, 'c'], ['merc', 7, 13, 5, 'g'], ['mage', 7, 11, 1, 'g'], ['armor', 7, 14, 4, 'g'], ['morgana', 0, 14, 1, 'b']]);
  // 第5話・第6話: 6人。敵配置は原版のまま
  P(4, { lilia: [1, 4], fiona: [2, 4], eris: [0, 4], mina: [1, 5], serena: [1, 3], celia: [0, 3] });
  P(5, { lilia: [7, 8], fiona: [8, 8], eris: [7, 9], mina: [6, 9], celia: [6, 8], serena: [8, 9] });
  o.preset = 'ginka_base'; o.label = '銀花戦記 基準版'; o.title = '銀花戦記 第一部';
  o.order = GINKA_ORDER.slice(); o.chars = {}; GINKA_ORDER.forEach((id) => { o.chars[id] = chars[id]; });
  // 少人数の第2話向けにボスを仮調整(原版: Lv6 [34,9,10,11,6,3])。リリア・ミーナが追撃されない速さにしている
  o.bosses.vera = { lv: 5, stats: [30, 8, 9, 9, 5, 3], mov: 5, weapon: 'sword1' };
  o.rules.story = 'none';
  o.rules.fionaZoc = true; o.rules.selfHeal = true; // v0.2.0: フィオナの常時ZOC・エリスの自己回復
  return o;
}
function presetGinkaPatch(): Config {
  const o = presetGinka();
  o.preset = 'ginka_patch_v1'; o.label = '銀花戦記 検証候補 v1(味方必中・敵必殺なし・能動のみ追撃)';
  Object.assign(o.rules, { playerSureHit: true, enemyCrit: false, doubleMode: 'active' });
  return o;
}
export const PRESETS: Record<string, () => Config> = { orig_fable: presetOrig, ginka_base: presetGinka, ginka_patch_v1: presetGinkaPatch };
export const PRESET_LABELS: Record<string, string> = { orig_fable: 'orig_fable — Fable版原本', ginka_base: 'ginka_base — 銀花戦記 基準版', ginka_patch_v1: 'ginka_patch_v1 — 検証候補', custom: 'custom — 自由編集' };
export const preset = (name: string): Config => PRESETS[name]();

// ---------- 検証 ----------
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export interface ValidateResult { ok: boolean; errors: string[]; cfg: Config | null }
type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** 設定を既定値で補い、問題点の一覧とともに返す。errors が空なら使用可能。 */
export function validate(input: unknown): ValidateResult {
  const errors: string[] = [];
  const E = (m: string) => errors.push(m);
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: ['設定がオブジェクトではありません'], cfg: null };
  let src = input as Loose;
  if (src.config && src.kind) src = src.config; // レビュー用データをそのまま渡された場合
  const cfg = clone(src) as Loose;
  if (cfg.schema === undefined) E('schema(設定スキーマのバージョン)がありません');
  else if (cfg.schema > SCHEMA) E(`schema ${cfg.schema} はこのアプリ(schema ${SCHEMA})より新しい設定です`);
  cfg.schema = SCHEMA; // 旧バージョンからの移行が必要になったらここで変換する
  cfg.preset = typeof cfg.preset === 'string' ? cfg.preset : 'custom';
  cfg.rules = Object.assign(clone(DEFAULT_RULES), cfg.rules || {});
  cfg.exp = Object.assign(clone(DEFAULT_EXP), cfg.exp || {});
  const r = cfg.rules as Loose, x = cfg.exp as Loose;
  const oneOf = (obj: Loose, k: string, list: string[], where: string) => { if (!list.includes(obj[k])) E(`${where}.${k} は ${list.join(' / ')} のいずれか(現在: ${JSON.stringify(obj[k])})`); };
  const bool = (obj: Loose, k: string, where: string) => { if (typeof obj[k] !== 'boolean') E(`${where}.${k} は true / false`); };
  const int = (obj: Loose, k: string, lo: number, hi: number, where: string) => { if (!isInt(obj[k]) || obj[k] < lo || obj[k] > hi) E(`${where}.${k} は ${lo}〜${hi} の整数(現在: ${JSON.stringify(obj[k])})`); };
  const num = (obj: Loose, k: string, lo: number, hi: number, where: string) => { if (!isNum(obj[k]) || obj[k] < lo || obj[k] > hi) E(`${where}.${k} は ${lo}〜${hi} の数値(現在: ${JSON.stringify(obj[k])})`); };
  if (r.weaponMight !== undefined) oneOf(r, 'weaponMight', ['equip', 'milestone'], 'rules');
  const bonusList = (obj: Loose, n: number, where: string) => {
    if (obj.powBonus !== undefined && (!Array.isArray(obj.powBonus) || obj.powBonus.length !== n || obj.powBonus.some((v: unknown) => typeof v !== 'number' || !isInt(v) || v < 0 || v > 99)))
      E(`${where}.powBonus は 0〜99 の整数 ${n} 個(節目ごとの攻撃力の加算)`);
  };
  oneOf(r, 'doubleMode', ['both', 'active', 'none'], 'rules'); int(r, 'doubleSpd', 1, 99, 'rules');
  ['playerDouble', 'enemyDouble', 'playerSureHit', 'playerEvade', 'playerCrit', 'enemyCrit', 'triangle', 'autoWeapon', 'healPassive', 'shieldPassive', 'fionaZoc', 'selfHeal'].forEach((k) => bool(r, k, 'rules'));
  for (const k of ['art', 'flank', 'link', 'support', 'combo', 'guardSwap', 'art2', 'combo2']) if (r[k] !== undefined) bool(r, k, 'rules'); // 奥義(LAB の実験ルール)。既定値に入れないのは、今までの設定の出力を変えないため
  // 紅椿(改訂版)の確定回避の上限。0 = 無制限。設定画面で空欄にした時(null)は項目を消す
  if (r.camelliaCap === null) delete r.camelliaCap; else if (r.camelliaCap !== undefined) int(r, 'camelliaCap', 0, 9, 'rules');
  num(r, 'critMult', 1, 10, 'rules'); oneOf(r, 'critOrder', ['after', 'before'], 'rules');
  oneOf(r, 'growth', ['random', 'fixed'], 'rules'); oneOf(r, 'lose', ['lord', 'all'], 'rules'); oneOf(r, 'story', ['orig', 'none'], 'rules');
  int(r, 'potionHeal', 0, 99, 'rules');
  const ext = extended(cfg), N = ext ? cfg.stages.length : NSTAGE, WP = ext ? ALL_WEAPONS : BASE.WEAPONS; // LAB v0.4.0: 話数と使える武器
  if (!Array.isArray(r.potionCount) || r.potionCount.length !== N) E(`rules.potionCount は ${N} 個の配列`);
  else r.potionCount.forEach((v: unknown, i: number) => { if (!isInt(v) || v < 0 || v > 9) E(`rules.potionCount[${i}] は 0〜9 の整数`); });
  ['killBase', 'killMin', 'killMax', 'bossBonus', 'hitBase', 'hitMin', 'hitMax', 'miss', 'heal'].forEach((k) => int(x, k, 0, 999, 'exp'));
  ['killLvCoef', 'hitLvCoef'].forEach((k) => num(x, k, 0, 50, 'exp'));
  ['activeRate', 'counterRate'].forEach((k) => num(x, k, 0, 500, 'exp'));
  int(x, 'maxLv', 1, 99, 'exp');
  if (x.killMin > x.killMax) E('exp.killMin が killMax を超えています');
  if (x.hitMin > x.hitMax) E('exp.hitMin が hitMax を超えています');

  // キャラクター
  const range = (a: unknown, where: string) => { if (!Array.isArray(a) || a.length !== 2 || !isInt(a[0]) || !isInt(a[1]) || a[0] < 1 || a[1] > 9 || a[0] > a[1]) { E(`${where} は [最小, 最大](1〜9、最小≦最大)`); return false; } return true; };
  if (!cfg.chars || typeof cfg.chars !== 'object') E('chars がありません');
  else {
    const ids = Object.keys(cfg.chars);
    if (!Array.isArray(cfg.order)) cfg.order = ids;
    cfg.order = cfg.order.filter((id: string) => cfg.chars[id]); ids.forEach((id) => { if (!cfg.order.includes(id)) cfg.order.push(id); });
    let lords = 0;
    for (const id of ids) {
      const c = cfg.chars[id] as Loose, w = `chars.${id}`;
      if (!c || typeof c !== 'object') { E(`${w} が不正`); continue; }
      if (typeof c.name !== 'string' || !c.name) E(`${w}.name がありません`);
      bonusList(c, 3, w);
      c.cls = c.cls || ''; c.asset = c.asset || id; c.lord = !!c.lord; c.armor = !!c.armor; if (c.lord) lords++;
      c.zoc = c.zoc === undefined ? c.origId === 'brigitte' : !!c.zoc; // ZOC の持ち主。旧JSONでは盾役(原版 brigitte=銀花戦記 fiona)
      if (c.joinExp === undefined) c.joinExp = 0; if (c.baseLv === undefined) c.baseLv = c.joinLv;
      int(c, 'joinStage', 1, N, w); int(c, 'joinLv', 1, x.maxLv, w); int(c, 'joinExp', 0, 99, w); int(c, 'baseLv', 1, x.maxLv, w); int(c, 'mov', 1, 15, w);
      if (isInt(c.joinLv) && isInt(c.baseLv) && c.baseLv > c.joinLv) E(`${w}.baseLv(能力値の基準レベル)が joinLv(加入時レベル)を超えています`);
      if (c.levelStats !== undefined) { // LAB v0.3.1: レベル別の能力値(固定成長の式の代わり)
        if (!c.levelStats || typeof c.levelStats !== 'object' || Array.isArray(c.levelStats)) E(`${w}.levelStats は { "Lv": [HP, 攻撃, 技, 速さ, 防御, 魔防] } の形`);
        else for (const [k, v] of Object.entries(c.levelStats as Record<string, unknown>)) {
          const L = Number(k);
          if (!isInt(L) || String(L) !== k || L <= c.baseLv || L > x.maxLv) E(`${w}.levelStats のレベル ${k} は、基準レベル(baseLv)より上で最大レベル以下の整数`);
          if (!Array.isArray(v) || v.length !== 6 || v.some((n: unknown, i: number) => !isInt(n) || n < (i === 0 ? 1 : 0) || n > (i === 0 ? 999 : 99))) E(`${w}.levelStats[${k}] は [HP, 攻撃, 技, 速さ, 防御, 魔防] の整数6個`);
        }
      }
      for (const k of ['base', 'grow']) {
        if (!Array.isArray(c[k]) || c[k].length !== 6) { E(`${w}.${k} は [HP, 攻撃, 技, 速さ, 防御, 魔防] の6個`); continue; }
        c[k].forEach((v: unknown, i: number) => { const hi = k === 'grow' ? 300 : i === 0 ? 999 : 99, lo = k === 'base' && i === 0 ? 1 : 0; if (!isInt(v) || v < lo || v > hi) E(`${w}.${k}[${i}](${BASE.STAT_NAMES[i]})は ${lo}〜${hi} の整数`); });
      }
      range(c.range, `${w}.range(能動射程)`); if (!c.counter && c.range) c.counter = c.range.slice(); range(c.counter, `${w}.counter(反撃射程)`);
      if (!Array.isArray(c.weapons) || c.weapons.length !== 3) E(`${w}.weapons は3段階ぶんの配列`);
      else c.weapons.forEach((wp: Loose, i: number) => {
        const ww = `${w}.weapons[${i}]`;
        if (!wp || typeof wp.name !== 'string') { E(`${ww}.name がありません`); return; }
        oneOf(wp, 'type', ['sword', 'lance', 'axe', 'bow', 'magic', 'staff'], ww); int(wp, 'mt', 0, 99, ww); int(wp, 'hit', 0, 200, ww); int(wp, 'crit', 0, 100, ww); wp.magic = !!wp.magic;
        if (wp.range) range(wp.range, `${ww}.range`); if (wp.counter) range(wp.counter, `${ww}.counter`);
      });
      if (c.passive) { const pd = PASSIVE_DEFAULTS[c.passive.id as PassiveId]; if (!pd) E(`${w}.passive.id は ${Object.keys(r.weaponMight === undefined ? legacyPassives : PASSIVE_DEFAULTS).join(' / ')} のいずれか`); else { c.passive = Object.assign({}, pd, c.passive); Object.keys(pd).forEach((k) => num(c.passive, k, 0, 100, `${w}.passive`)); if (c.passive.id === 'shield' && c.passive.magicChance !== undefined) num(c.passive, 'magicChance', 0, 100, `${w}.passive`); for (const k of ['adjDef', 'adjRes']) if (c.passive.id === 'shield' && c.passive[k] !== undefined) num(c.passive, k, 0, 99, `${w}.passive`); } }
    }
    if (lords !== 1) E(`主人公(lord: true)は1人だけにしてください(現在 ${lords} 人)`);
    const lord = ids.find((id) => cfg.chars[id] && cfg.chars[id].lord);
    if (lord && cfg.chars[lord].joinStage !== 1) E('主人公の joinStage は 1 にしてください');
  }

  // 敵データ
  cfg.bosses = Object.assign(origBosses(), ext ? extBosses() : {}, cfg.bosses || {});
  cfg.enemyClasses = Object.assign(origClasses(), ext ? extClasses() : {}, cfg.enemyClasses || {});
  const stat6 = (a: unknown, where: string) => { if (!Array.isArray(a) || a.length !== 6 || a.some((v) => !isNum(v) || v < 0)) E(`${where} は6個の数値`); };
  for (const [id, b] of Object.entries(cfg.bosses as Record<string, Loose>)) {
    if (!BASE.BOSSES[id] && !(ext && EXT.BOSSES[id])) { E(`bosses.${id}: 未知のボスID`); continue; }
    stat6(b.stats, `bosses.${id}.stats`); int(b, 'lv', 1, 99, `bosses.${id}`); int(b, 'mov', 0, 15, `bosses.${id}`);
    if (!WP[b.weapon]) E(`bosses.${id}.weapon: 未知の武器 ${b.weapon}`);
  }
  for (const [id, c] of Object.entries(cfg.enemyClasses as Record<string, Loose>)) {
    bonusList(c, 2, `enemyClasses.${id}`);
    if (!BASE.ENEMY_CLASSES[id] && !(ext && EXT.ENEMY_CLASSES[id])) { E(`enemyClasses.${id}: 未知の兵種`); continue; }
    stat6(c.base, `enemyClasses.${id}.base`); stat6(c.grow, `enemyClasses.${id}.grow`); int(c, 'mov', 0, 15, `enemyClasses.${id}`);
    if (!Array.isArray(c.weapons) || c.weapons.length !== 2 || c.weapons.some((k: string) => !WP[k])) E(`enemyClasses.${id}.weapons は既存の武器ID 2個`);
  }

  // ステージ(地形・背景は原版固定。配置と条件だけ設定できる)
  if (!Array.isArray(cfg.stages) || (cfg.stages.length !== NSTAGE && !ext)) E(Array.isArray(cfg.stages) && cfg.stages.length > NSTAGE_MAX ? `stages は ${NSTAGE_MAX} 個までの配列` : `stages は ${NSTAGE} 個の配列`);
  else if (cfg.chars) cfg.stages.forEach((sc: Loose, i: number) => {
    const w = `stages[${i}](第${i + 1}話)`;
    if (!sc || typeof sc !== 'object') { E(`${w} が不正`); return; }
    // LAB の実験(2026-12-20): 話ごとに地形を差し替えられる(map)。省くと原版の地形
    let map = baseStage(i).map;
    if (sc.map !== undefined) {
      const ok = Array.isArray(sc.map) && sc.map.length >= 4 && sc.map.length <= MAP_MAX && sc.map.every((r: unknown) => typeof r === 'string' && r.length === sc.map[0].length && r.length >= 4 && r.length <= MAP_MAX && [...r].every((ch) => BASE.TERRAIN[ch]));
      if (ok) map = sc.map; else E(`${w}.map は、同じ長さの文字列の配列(縦横4〜${MAP_MAX}マス、既知の地形の文字だけ)`);
    }
    const MW = map[0].length, MH = map.length;
    if (sc.enemyLvUp !== undefined) int(sc, 'enemyLvUp', 0, 30, w);
    oneOf(sc, 'objective', ['rout', 'boss', 'survive', 'seize'], w);
    if (sc.objective === 'survive') int(sc, 'turns', 1, 99, w);
    if (sc.stdLv === undefined) sc.stdLv = i < NSTAGE ? [1, 3, 5, 7, 9, 11][i] : baseStage(i).stdLv; int(sc, 'stdLv', 1, x.maxLv, w);
    sc.reinforce = sc.reinforce || [];
    const seen = new Set<string>();
    const pos = (px: unknown, py: unknown, what: string, unique: boolean) => {
      if (!isInt(px) || !isInt(py) || px < 0 || py < 0 || px >= MW || py >= MH) { E(`${w}: ${what} の座標 (${px},${py}) がマップ外`); return; }
      if (BASE.TERRAIN[map[py][px]].cost >= 99) E(`${w}: ${what} (${px},${py}) は進入できない地形`);
      if (unique) { const k = px + ',' + py; if (seen.has(k)) E(`${w}: (${px},${py}) に複数のユニットが重なっています`); seen.add(k); }
    };
    if (!sc.players || typeof sc.players !== 'object') E(`${w}.players がありません`);
    else for (const id of Object.keys(cfg.chars)) {
      const c = cfg.chars[id]; if (!c || !(c.joinStage <= i + 1)) continue;
      const p = sc.players[id];
      if (!Array.isArray(p)) E(`${w}.players に ${id} の初期位置がありません`); else pos(p[0], p[1], id, true);
    }
    const enemy = (e: unknown, what: string, unique: boolean) => {
      if (!Array.isArray(e) || e.length < 5) { E(`${w}: ${what} は [兵種, Lv, x, y, AI]`); return false; }
      if (!cfg.bosses[e[0]] && !cfg.enemyClasses[e[0]]) E(`${w}: ${what} の兵種 ${e[0]} は未定義`);
      if (!cfg.bosses[e[0]] && (!isInt(e[1]) || e[1] < 1 || e[1] > 99)) E(`${w}: ${what} の Lv が不正`);
      if (!['c', 'g', 'b'].includes(e[4])) E(`${w}: ${what} の AI は c(突撃)/ g(待ち伏せ)/ b(不動)`);
      pos(e[2], e[3], what, unique); return true;
    };
    if (!Array.isArray(sc.enemies)) E(`${w}.enemies がありません`); else sc.enemies.forEach((e: unknown, k: number) => enemy(e, `enemies[${k}]`, true));
    sc.reinforce.forEach((rf: Loose, k: number) => { if (!rf || !isInt(rf.turn) || !Array.isArray(rf.units)) { E(`${w}.reinforce[${k}] は {turn, units}`); return; } rf.units.forEach((e: unknown, j: number) => enemy(e, `reinforce[${k}].units[${j}]`, false)); });
    if ((sc.objective === 'boss' || sc.objective === 'seize') && Array.isArray(sc.enemies) && !sc.enemies.concat(...sc.reinforce.map((rf: Loose) => rf.units || [])).some((e: Loose) => cfg.bosses[e[0]])) E(`${w}: 勝利条件が ${sc.objective} なのにボスが配置されていません`);
    if (sc.objective === 'seize' && !map.some((row) => row.includes('T'))) E(`${w}: このマップには玉座がないため seize は使えません`);
    if (sc.testRoster && !Array.isArray(sc.testRoster)) E(`${w}.testRoster は配列`);
  });
  return { ok: !errors.length, errors, cfg: cfg as Config };
}

// ---------- 適用 ----------
/** 設定から実行時データ(CHARS / STAGES / BOSSES / ENEMY_CLASSES)を組み立てる。原本の K.apply に相当するが、グローバルは書き換えない。 */
export function buildGameData(input: unknown): GameData {
  const v = validate(input);
  if (!v.ok || !v.cfg) throw new Error('設定に問題があります:\n' + v.errors.join('\n'));
  const cfg = v.cfg;
  const CHARS: Record<string, CharDef> = {};
  for (const id of cfg.order) {
    const c = cfg.chars[id], p = c.passive || null;
    CHARS[id] = Object.assign({}, c, {
      lv: c.joinLv, skill: p ? p.id : null, skillName: p ? p.name || p.id : '', skillDesc: passiveDesc(p),
      weapons: c.weapons.map((w) => { const r = w.range || c.range, cr = w.counter || c.counter; return { name: w.name, type: w.type, mt: w.mt, hit: w.hit, crit: w.crit, magic: !!w.magic, rmin: r[0], rmax: r[1], crmin: cr[0], crmax: cr[1] }; }),
    });
  }
  const ext = extended(cfg); // LAB v0.4.0: 追加の話を含む設定だけ、追加の兵種・ボス・武器を使う
  const BOSSES: GameData['BOSSES'] = {}; for (const [id, b] of Object.entries(BASE.BOSSES)) BOSSES[id] = Object.assign({}, b, cfg.bosses[id]);
  if (ext) for (const [id, b] of Object.entries(EXT.BOSSES)) BOSSES[id] = Object.assign({}, clone(b), cfg.bosses[id]);
  const ENEMY_CLASSES: GameData['ENEMY_CLASSES'] = {}; for (const [id, c] of Object.entries(BASE.ENEMY_CLASSES)) ENEMY_CLASSES[id] = Object.assign({}, c, cfg.enemyClasses[id]);
  if (ext) for (const [id, c] of Object.entries(EXT.ENEMY_CLASSES)) ENEMY_CLASSES[id] = Object.assign({}, clone(c), cfg.enemyClasses[id]);
  // 地形を差し替えた話(map あり)は、原版の一枚絵が合わないので、地形をタイルで描く(paint: false)
  const STAGES = cfg.stages.map((sc, i) => Object.assign({}, baseStage(i), sc, sc.map ? { paint: false } : {}, { join: cfg.order.filter((id) => cfg.chars[id].joinStage === i + 1) })) as StageDef[];
  return {
    CFG: cfg, MAP_W: BASE.MAP_W, MAP_H: BASE.MAP_H, TERRAIN: BASE.TERRAIN, WEAPONS: ext ? ALL_WEAPONS : BASE.WEAPONS,
    STAT_NAMES: BASE.STAT_NAMES, STAT_KEYS: BASE.STAT_KEYS,
    CHAR_ORDER: cfg.order.slice(), CHARS, BOSSES, ENEMY_CLASSES, STAGES,
  };
}
