/**
 * キャンペーン状態(Phase 4-1)。
 *
 * ロスター(Lv・EXP・能力値・在籍状態)、フラグ、章ごとの ADV と戦闘の進行を1つにまとめて持つ。
 * DOM・localStorage・画面には依存しない。どの関数も引数の状態を書き換えず、新しい状態を返す。
 * 設計: docs/ENGINE-PHASE4-DESIGN.md
 *
 * 規則(レビューで決定済み):
 *   - 成長をロスターへ書くのは、戦闘に初めて勝った時だけ(敗北・再挑戦の途中の分は持ち越さない)。
 *   - クリア済みの章をもう一度遊ぶこと(再プレイ)は、正規の記録とは別の領域 state.replay の中だけで進む。
 *     再プレイ中の setFlag・advanceAdv・startBattle・saveBattle・commitBattle・clearChapter は、すべて replay 側へ向かう。
 *     正規のロスター・フラグ・ADV の位置・戦闘の記録・current は変わらない。同時に進められる再プレイは1つ。
 *   - クリア済みの章に対する操作は、再プレイを始めていなければ受け付けない(例外を投げる)。
 *   - フラグは、キャンペーン定義の各章の flagDefaults で「所有する章」と初期値を決める。
 *     読み書きは getFlag / chapterFlags / setFlag を通す。画面側は state.flags を直接読まない。
 *   - 最初からやり直すのは newCampaign だけ。
 *   - 章の解放制御はしない(どの章も最初から open)。
 *   - 既存の戦闘定義は party.stats が fixed(既定)なので、ロスターの値は戦闘へ渡らない。
 */
import { stableHash, type Battle, type FlagValue } from '../battle/api';
import type { BattleDef, CampaignDef, GrowthTable, RosterEvent, RosterStatus } from '../battle/defs';
import type { LegacyOptions } from '../battle/legacy-s01';

export const CAMPAIGN_SCHEMA = 1;

export interface CharacterStats { skill?: number; maxHp: number; atk: number; def: number; res: number; speed: number }
export interface CharacterDef { name: string; role?: string; initial: CharacterStats & { level: number; exp: number }; growth?: GrowthTable }
export interface CharactersDef { schema: 1; note?: string; defaultGrowth: GrowthTable; characters: Record<string, CharacterDef> }

export interface RosterEntry {
  status: RosterStatus;
  level: number; exp: number;
  stats: CharacterStats;
  /** 加わった章 */
  joinedAt: string;
  /** 最後に成長を記録した戦闘(まだ無ければ null) */
  source: string | null;
}
export type BattleStatus = 'pending' | 'inProgress' | 'won' | 'lost';
export interface BattleProgress {
  status: BattleStatus;
  /** 一度でも勝ったか */
  cleared: boolean;
  /** 初回勝利の成長をロスターへ記録済みか(二重計上の防止) */
  rewarded: boolean;
  firstGrowth?: Record<string,GrowthRecord>;
  /** 初回勝利の時の結果の種類とラウンド数 */
  outcome: string | null; rounds: number | null;
  wins: number; attempts: number;
  /** 戦闘中の盤面(形は呼び出し側が決める) */
  save: unknown | null;
}
export interface ChapterState {
  status: 'open' | 'cleared';
  /** その話の進行(場面番号・行など)。形は話ごと */
  adv: Record<string, unknown>;
  battles: Record<string, BattleProgress>;
  /** 起こし済みのロスターの出来事(キャンペーン定義の roster の id) */
  rosterApplied: string[];
}
/** 再プレイ中の戦闘。ADV の分岐に使う結果の種類・ラウンド数も持つ */
export interface ReplayBattle { status: BattleStatus; outcome: string | null; rounds: number | null; save: unknown | null }
/** 再プレイ用の領域。正規の記録とは別。再プレイが終わると捨てる */
export interface ReplayState {
  chapter: string;
  adv: Record<string, unknown>;
  /** その章が所有するフラグ(初期値から始まる) */
  flags: Record<string, FlagValue>;
  battles: Record<string, ReplayBattle>;
}
/** いま実行しているもの。campaign=正規の進行 / replay=再プレイ */
export interface Session { mode: 'campaign' | 'replay'; chapter: string }
export interface CampaignState {
  schema: 1;
  campaign: string;
  /** キャンペーン定義とキャラクター定義の識別値 */
  defHash: string;
  playerName: string;
  roster: Record<string, RosterEntry>;
  /** 正規のフラグ。読む時は getFlag / chapterFlags を使う */
  flags: Record<string, FlagValue>;
  chapters: Record<string, ChapterState>;
  /** 正規の進行で最後に遊んでいた章。再プレイでは変わらない */
  current: { chapter: string } | null;
  /** 再プレイ用の領域(同時に1つ)。再プレイしていなければ null */
  replay: ReplayState | null;
  /** いまの実行セッション。current とは別に持つ */
  session: Session | null;
  /** 書き込みごとに +1(保存の管理用。進行の内容ではない) */
  revision: number;
}

/** 戦闘の終わりに渡す、味方1人ぶんの成長 */
export interface GrowthRecord { level: number; exp: number; stats: CharacterStats }
export interface BattleOutcome {
  result: 'victory' | 'defeat';
  outcome?: string | null;
  rounds?: number | null;
  /** 戦闘中に立ったフラグ */
  flags?: Record<string, FlagValue>;
  /** 戦闘後の味方(成長の仕組みがある味方だけ) */
  growth?: Record<string, GrowthRecord>;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const sameWhen = (a: RosterEvent['at'], b: RosterEvent['at']) => JSON.stringify(a) === JSON.stringify(b);

export const campaignDefHash = (def: CampaignDef, chars: CharactersDef): string => stableHash({ def, chars });

function chapterOf(def: CampaignDef, id: string) {
  const ch = def.chapters.find((c) => c.id === id);
  if (!ch) throw new Error(`章 ${id} がキャンペーン ${def.id} にない`);
  return ch;
}
function battleChapter(def: CampaignDef, battleId: string) {
  const ch = def.chapters.find((c) => c.battles.includes(battleId));
  if (!ch) throw new Error(`戦闘 ${battleId} がキャンペーン ${def.id} にない`);
  return ch;
}
/** フラグを所有する章。どの章も所有していなければ null */
export function flagOwner(def: CampaignDef, flag: string): string | null {
  return def.chapters.find((c) => c.flagDefaults && flag in c.flagDefaults)?.id ?? null;
}
const emptyBattle = (): BattleProgress => ({ status: 'pending', cleared: false, rewarded: false, outcome: null, rounds: null, wins: 0, attempts: 0, save: null });
const emptyReplayBattle = (): ReplayBattle => ({ status: 'pending', outcome: null, rounds: null, save: null });
const bump = (next: CampaignState) => { next.revision++; return next; };

/**
 * 章への書き込み先を決める。
 *   - その章の再プレイが進行中 → 再プレイ用の領域
 *   - 未クリアの章 → 正規の記録
 *   - クリア済みで再プレイを始めていない → 受け付けない
 */
function target(next: CampaignState, def: CampaignDef, chapterId: string): { replay: ReplayState | null } {
  chapterOf(def, chapterId);
  if (next.replay?.chapter === chapterId) return { replay: next.replay };
  if (next.chapters[chapterId].status === 'cleared') throw new Error(`章 ${chapterId} はクリア済み。もう一度遊ぶ時は beginReplay で再プレイを始める`);
  return { replay: null };
}

/** 新しいキャンペーンを最初から作る。再プレイとは別の、明示的な操作 */
export function newCampaign(def: CampaignDef, chars: CharactersDef, opts: { playerName?: string } = {}): CampaignState {
  const chapters: Record<string, ChapterState> = {}, flags: Record<string, FlagValue> = {};
  for (const ch of def.chapters) {
    chapters[ch.id] = { status: 'open', adv: {}, battles: Object.fromEntries(ch.battles.map((b) => [b, emptyBattle()])), rosterApplied: [] };
    Object.assign(flags, clone(ch.flagDefaults ?? {}));
  }
  return { schema: CAMPAIGN_SCHEMA, campaign: def.id, defHash: campaignDefHash(def, chars), playerName: opts.playerName ?? '', roster: {}, flags, chapters, current: null, replay: null, session: null, revision: 0 };
}

/** まだ起こしていないロスターの出来事のうち、条件に合うものを起こす(next を書き換える)。正規の進行だけが呼ぶ */
function fireRoster(next: CampaignState, def: CampaignDef, chars: CharactersDef, chapterId: string, match: (at: RosterEvent['at']) => boolean) {
  const ch = chapterOf(def, chapterId), cs = next.chapters[chapterId];
  (ch.roster ?? []).forEach((ev) => {
    if (cs.rosterApplied.includes(ev.id) || !match(ev.at)) return;
    cs.rosterApplied.push(ev.id);
    const cur = next.roster[ev.char];
    if (cur) { cur.status = ev.status; return; }
    const c = chars.characters[ev.char];
    if (!c) throw new Error(`キャラクター ${ev.char} の定義がない`);
    const { level, exp, ...stats } = c.initial;
    next.roster[ev.char] = { status: ev.status, level, exp, stats: { ...stats }, joinedAt: chapterId, source: null };
  });
}

// ---------- 章と再プレイ ----------

/**
 * 未クリアの章を、正規の進行として始める(または続きから開く)。初めての時だけ、章の開始時のロスターの出来事を起こす。
 * クリア済みの章には使えない(beginReplay / resumeReplay を使う)。進行中の再プレイがあっても、そのまま残る。
 */
export function startChapter(state: CampaignState, def: CampaignDef, chars: CharactersDef, chapterId: string): CampaignState {
  const next = clone(state);
  chapterOf(def, chapterId);
  if (next.chapters[chapterId].status === 'cleared') throw new Error(`章 ${chapterId} はクリア済み。もう一度遊ぶ時は beginReplay で再プレイを始める`);
  fireRoster(next, def, chars, chapterId, (at) => at === 'start');
  next.current = { chapter: chapterId };
  next.session = { mode: 'campaign', chapter: chapterId };
  return bump(next);
}

/**
 * クリア済みの章の再プレイを、最初から始める。再プレイ用の領域を新しく作る(フラグはその章の初期値)。
 * 進行中の再プレイがある時は、discard: true を付けた時だけ、それを捨てて始める。
 */
export function beginReplay(state: CampaignState, def: CampaignDef, chapterId: string, opts: { discard?: boolean } = {}): CampaignState {
  const next = clone(state), ch = chapterOf(def, chapterId);
  if (next.chapters[chapterId].status !== 'cleared') throw new Error(`章 ${chapterId} は未クリア。再プレイできるのはクリア済みの章だけ`);
  if (next.replay && !opts.discard) throw new Error(`章 ${next.replay.chapter} の再プレイが進行中。続きは resumeReplay、捨てて始めるなら discard を付ける`);
  next.replay = { chapter: chapterId, adv: {}, flags: clone(ch.flagDefaults ?? {}), battles: Object.fromEntries(ch.battles.map((b) => [b, emptyReplayBattle()])) };
  next.session = { mode: 'replay', chapter: chapterId };
  return bump(next);
}

/** 進行中の再プレイを、途中から再開する。再プレイ用の領域はそのまま */
export function resumeReplay(state: CampaignState, chapterId: string): CampaignState {
  const next = clone(state);
  if (next.replay?.chapter !== chapterId) throw new Error(`章 ${chapterId} の再プレイは進行中ではない`);
  next.session = { mode: 'replay', chapter: chapterId };
  return bump(next);
}

/** 再プレイを終える(最後まで遊んだ時も、途中でやめる時も)。再プレイ用の領域を捨て、正規の進行へ戻る */
export function endReplay(state: CampaignState): CampaignState {
  const next = clone(state);
  if (!next.replay) throw new Error('再プレイは進行中ではない');
  next.replay = null;
  next.session = next.current ? { mode: 'campaign', chapter: next.current.chapter } : null;
  return bump(next);
}

/** 章をクリアにする。初めての時だけ、クリア時のロスターの出来事を起こす。再プレイ中の章なら、再プレイを終える */
export function clearChapter(state: CampaignState, def: CampaignDef, chars: CharactersDef, chapterId: string): CampaignState {
  chapterOf(def, chapterId);
  if (state.replay?.chapter === chapterId) return endReplay(state);
  const next = clone(state);
  target(next, def, chapterId);
  next.chapters[chapterId].status = 'cleared';
  fireRoster(next, def, chars, chapterId, (at) => at === 'clear');
  return bump(next);
}

// ---------- ADV とフラグ ----------

/** ADV の進行(場面番号・行など)を書く。再プレイ中の章なら再プレイ用の領域へ書く */
export function advanceAdv(state: CampaignState, def: CampaignDef, chapterId: string, patch: Record<string, unknown>): CampaignState {
  const next = clone(state), t = target(next, def, chapterId);
  Object.assign(t.replay ? t.replay.adv : next.chapters[chapterId].adv, clone(patch));
  return bump(next);
}

/** ADV の進行をまるごと置き換える(消えた項目を残さない)。書き込み先の決め方は advanceAdv と同じ */
export function replaceAdv(state: CampaignState, def: CampaignDef, chapterId: string, adv: Record<string, unknown>): CampaignState {
  const next = clone(state), t = target(next, def, chapterId);
  if (t.replay) t.replay.adv = clone(adv); else next.chapters[chapterId].adv = clone(adv);
  return bump(next);
}

/** ADV の進行を読む。再プレイ中の章なら再プレイ用の値 */
export function chapterAdv(state: CampaignState, chapterId: string): Readonly<Record<string, unknown>> {
  if (state.replay?.chapter === chapterId) return clone(state.replay.adv);
  if (!state.chapters[chapterId]) throw new Error(`章 ${chapterId} がない`);
  return clone(state.chapters[chapterId].adv);
}

/**
 * フラグを読む。所有する章が再プレイ中なら再プレイ用の値(正規の値へは戻らない)。それ以外は正規の値。
 * 定義にないフラグは例外。
 */
export function getFlag(state: CampaignState, def: CampaignDef, flag: string): FlagValue {
  const owner = flagOwner(def, flag);
  if (!owner) throw new Error(`フラグ ${flag} は、どの章の flagDefaults にもない`);
  const defaults = chapterOf(def, owner).flagDefaults!;
  if (state.replay?.chapter === owner) return flag in state.replay.flags ? state.replay.flags[flag] : defaults[flag];
  return flag in state.flags ? state.flags[flag] : defaults[flag];
}

/** その章が所有するフラグをまとめて読む */
export function chapterFlags(state: CampaignState, def: CampaignDef, chapterId: string): Record<string, FlagValue> {
  return Object.fromEntries(Object.keys(chapterOf(def, chapterId).flagDefaults ?? {}).map((f) => [f, getFlag(state, def, f)]));
}

/** フラグを書く先を決めて書く(next を書き換える)。そのフラグを所有する章でしか書けない */
function writeFlag(next: CampaignState, def: CampaignDef, chars: CharactersDef, chapterId: string, flag: string, value: FlagValue) {
  const owner = flagOwner(def, flag);
  if (!owner) throw new Error(`フラグ ${flag} は、どの章の flagDefaults にもない`);
  if (owner !== chapterId) throw new Error(`フラグ ${flag} を所有するのは章 ${owner}(章 ${chapterId} からは書けない)`);
  const t = target(next, def, chapterId);
  if (t.replay) { t.replay.flags[flag] = value; return; }
  next.flags[flag] = value;
  if (value !== false) fireRoster(next, def, chars, chapterId, (at) => sameWhen(at, { flag }));
}

/**
 * フラグを立てる。chapterId は、そのフラグを所有する章。
 * 正規の進行では、そのフラグを条件にしたロスターの出来事があれば起こす。
 * 再プレイ中の章なら再プレイ用の領域へ書く(正規のフラグもロスターも変わらない)。
 */
export function setFlag(state: CampaignState, def: CampaignDef, chars: CharactersDef, chapterId: string, flag: string, value: FlagValue = true): CampaignState {
  const next = clone(state);
  writeFlag(next, def, chars, chapterId, flag, value);
  return bump(next);
}

// ---------- 戦闘 ----------

/** 戦闘を始める(再挑戦を含む)。再プレイ中の章なら再プレイ用の領域へ書く */
export function startBattle(state: CampaignState, def: CampaignDef, battleId: string): CampaignState {
  const next = clone(state), ch = battleChapter(def, battleId), t = target(next, def, ch.id);
  if (t.replay) { t.replay.battles[battleId] = { ...emptyReplayBattle(), status: 'inProgress' }; return bump(next); }
  const b = next.chapters[ch.id].battles[battleId];
  b.attempts++; b.save = null;
  if (!b.cleared) b.status = 'inProgress';
  next.current = { chapter: ch.id };
  next.session = { mode: 'campaign', chapter: ch.id };
  return bump(next);
}

/** 戦闘中の盤面を保存する。再プレイ中の章なら再プレイ用の領域へ書く */
export function saveBattle(state: CampaignState, def: CampaignDef, battleId: string, save: unknown): CampaignState {
  const next = clone(state), ch = battleChapter(def, battleId), t = target(next, def, ch.id);
  const b = t.replay ? t.replay.battles[battleId] : next.chapters[ch.id].battles[battleId];
  b.save = clone(save); if (b.status === 'pending') b.status = 'inProgress';
  return bump(next);
}

/**
 * 戦闘の結果を確定する。結果・フラグ・成長を、1回でまとめて反映する。
 *   - 敗北: 状態を lost にするだけ。成長もフラグも書かない。
 *   - 初めての勝利: 結果の種類・ラウンド数・フラグを書き、成長をロスターへ書いて rewarded を立てる。
 *   - 未クリアの章の中で、勝ったことのある戦闘をもう一度戦った時: 回数だけ数える。
 *   - 再プレイ中の章: 結果の種類・ラウンド数・フラグを再プレイ用の領域へ書く。成長は記録しない。正規の記録は変わらない。
 */
export function commitBattle(state: CampaignState, def: CampaignDef, chars: CharactersDef, battleId: string, out: BattleOutcome): CampaignState {
  const next = clone(state), ch = battleChapter(def, battleId), t = target(next, def, ch.id), won = out.result === 'victory';
  if (t.replay) {
    t.replay.battles[battleId] = { status: won ? 'won' : 'lost', outcome: won ? out.outcome ?? null : null, rounds: won ? out.rounds ?? null : null, save: null };
    if (won) for (const [flag, value] of Object.entries(out.flags ?? {})) writeFlag(next, def, chars, ch.id, flag, value);
    return bump(next);
  }
  const b = next.chapters[ch.id].battles[battleId];
  b.save = null;
  if (won) b.wins++;
  if (b.cleared) { b.status = 'won'; return bump(next); }
  if (!won) { b.status = 'lost'; return bump(next); }
  b.status = 'won'; b.cleared = true; b.outcome = out.outcome ?? null; b.rounds = out.rounds ?? null;
  for (const [flag, value] of Object.entries(out.flags ?? {})) writeFlag(next, def, chars, ch.id, flag, value);
  if (!b.rewarded) {
    for (const [id, g] of Object.entries(out.growth ?? {})) {
      const r = next.roster[id];
      if (!r) continue; // ロスターにいない味方(戦闘定義だけの出撃)は記録しない
      r.level = g.level; r.exp = g.exp; r.stats = { ...g.stats }; r.source = battleId;
    }
    if(out.growth && Object.keys(out.growth).length)b.firstGrowth=clone(out.growth);
    b.rewarded = true;
  }
  fireRoster(next, def, chars, ch.id, (at) => sameWhen(at, { battleWon: battleId }));
  return bump(next);
}

/** 戦闘の状態を読む。その章が再プレイ中なら再プレイ用の値 */
export function battleInfo(state: CampaignState, def: CampaignDef, battleId: string): ReplayBattle & { replay: boolean } {
  const ch = battleChapter(def, battleId);
  if (state.replay?.chapter === ch.id) return { ...clone(state.replay.battles[battleId]), replay: true };
  const b = state.chapters[ch.id].battles[battleId];
  return { status: b.status, outcome: b.outcome, rounds: b.rounds, save: clone(b.save), replay: false };
}

/** 戦闘の盤面から、味方の成長を取り出す(成長の仕組みを持つ味方だけ) */
export function growthFromBattle(battle: Battle): Record<string, GrowthRecord> {
  const out: Record<string, GrowthRecord> = {};
  for (const u of battle.view().units) {
    if (u.side !== 'ally') continue;
    const d = u.detail as unknown as { maxHp: number; atk: number; def: number; res: number; growth?: { level: number; exp: number; speed: number } };
    if (!d.growth) continue;
    out[u.id] = { level: d.growth.level, exp: d.growth.exp, stats: { maxHp: d.maxHp, atk: d.atk, def: d.def, res: d.res, speed: d.growth.speed } };
  }
  return out;
}

/** 終わった戦闘から、commitBattle へ渡す値を作る */
export function outcomeFromBattle(battle: Battle): BattleOutcome {
  const v = battle.view();
  if (v.result !== 'victory' && v.result !== 'defeat') throw new Error('戦闘がまだ終わっていない');
  return { result: v.result, outcome: v.outcome, rounds: v.round, flags: { ...v.flags }, growth: growthFromBattle(battle) };
}

/**
 * 戦闘を始める時に味方へ渡す値を作る。戦闘定義の party の宣言に従う。
 * 既定(stats: fixed、hp: scripted)では undefined を返す=戦闘定義の値がそのまま使われる(現行どおり)。
 */
export function partyFor(state: CampaignState, battle: BattleDef): LegacyOptions['party'] | undefined {
  const stats = battle.party?.stats ?? 'fixed', hp = battle.party?.hp ?? 'scripted';
  if (stats === 'fixed' && hp === 'scripted') return undefined;
  const out: NonNullable<LegacyOptions['party']> = {};
  for (const u of battle.units) {
    if (u.team !== 'ally') continue;
    const r = stats === 'carry' ? state.roster[u.id] : undefined;
    const maxHp = r ? r.stats.maxHp : u.maxHp ?? u.hp;
    const entry: NonNullable<LegacyOptions['party']>[string] = { hp: hp === 'full' ? maxHp : Math.min(u.hp, maxHp) };
    if (r) Object.assign(entry, { maxHp, atk: r.stats.atk, def: r.stats.def, res: r.stats.res, growth: { name: u.name, level: r.level, exp: r.exp, speed: r.stats.speed } });
    out[u.id] = entry;
  }
  return out;
}

// ---------- 検査 ----------

/** キャンペーン定義・キャラクター定義・戦闘定義のつじつまを調べる */
export function validateCampaignRoster(def: CampaignDef, chars: CharactersDef, battles: Readonly<Record<string, BattleDef>>): string[] {
  const errs: string[] = [], statuses = ['active', 'guest', 'away', 'left'];
  if (chars.schema !== 1) errs.push('characters の schema は 1');
  for (const [id, c] of Object.entries(chars.characters)) {
    const i = c.initial;
    if (!c.name) errs.push(`キャラクター ${id} の name がない`);
    for (const k of ['level', 'exp', 'maxHp', 'atk', 'def', 'res', 'speed'] as const) if (!Number.isInteger(i?.[k]) || i[k] < 0) errs.push(`キャラクター ${id} の initial.${k} が整数でない`);
    if (i && i.level < 1) errs.push(`キャラクター ${id} の initial.level は 1 以上`);
  }
  // フラグ: 1つのフラグを所有できるのは1つの章だけ
  const owners: Record<string, string> = {};
  for (const ch of def.chapters) for (const [flag, value] of Object.entries(ch.flagDefaults ?? {})) {
    if (flag in owners) errs.push(`フラグ ${flag} を、章 ${owners[flag]} と章 ${ch.id} の両方が所有している`); else owners[flag] = ch.id;
    if (!['boolean', 'number', 'string'].includes(typeof value)) errs.push(`章 ${ch.id}: フラグ ${flag} の初期値が真偽・数・文字列でない`);
  }
  const owned = (ch: string, flag: string, where: string) => {
    if (!(flag in owners)) errs.push(`${where}: フラグ ${flag} が、どの章の flagDefaults にもない`);
    else if (owners[flag] !== ch) errs.push(`${where}: フラグ ${flag} を所有するのは章 ${owners[flag]}`);
  };
  const eventIds = new Set<string>();
  for (const ch of def.chapters) for (const ev of ch.roster ?? []) {
    if (typeof ev.id !== 'string' || !ev.id) errs.push(`章 ${ch.id}: ロスターの出来事に id がない(${JSON.stringify(ev)})`);
    else if (eventIds.has(ev.id)) errs.push(`ロスターの出来事の id ${ev.id} が重複`);
    else eventIds.add(ev.id);
  }
  const growthIn: Record<string, string[]> = {};
  for (const ch of def.chapters) {
    for (const ev of ch.roster ?? []) {
      if (!chars.characters[ev.char]) errs.push(`章 ${ch.id}: キャラクター ${ev.char} の定義がない`);
      if (!statuses.includes(ev.status)) errs.push(`章 ${ch.id}: 在籍状態 ${ev.status} は使えない`);
      const at = ev.at as unknown;
      const ok = at === 'start' || at === 'clear' || (!!at && typeof at === 'object' && (typeof (at as { flag?: unknown }).flag === 'string' || typeof (at as { battleWon?: unknown }).battleWon === 'string'));
      if (!ok) errs.push(`章 ${ch.id}: at の書き方が正しくない(${JSON.stringify(at)})`);
      else if (typeof at === 'object' && 'battleWon' in (at as object) && !ch.battles.includes((at as { battleWon: string }).battleWon)) errs.push(`章 ${ch.id}: battleWon の戦闘 ${(at as { battleWon: string }).battleWon} がこの章にない`);
      else if (typeof at === 'object' && 'flag' in (at as object)) owned(ch.id, (at as { flag: string }).flag, `章 ${ch.id} のロスターの出来事`);
    }
    for (const b of ch.battles) {
      const d = battles[b]; if (!d) continue;
      for (const f of d.flags ?? []) owned(ch.id, f.flag, `戦闘 ${b}`);
      for (const u of d.units) {
        if (u.team !== 'ally') continue;
        const c = chars.characters[u.id];
        if (c && c.name !== u.name) errs.push(`戦闘 ${b}: ${u.id} の名前(${u.name})がキャラクター定義(${c.name})と違う`);
        if ((d.party?.stats ?? 'fixed') === 'carry' && !c) errs.push(`戦闘 ${b}: carry なのに ${u.id} のキャラクター定義がない`);
        if (u.growth && d.rules.exp && (d.party?.stats ?? 'fixed') === 'fixed') (growthIn[u.id] ??= []).push(b);
      }
    }
  }
  // fixed の戦闘は成長を「その戦闘の結果の値」で記録する。同じ味方が fixed の戦闘2つで成長すると、後の記録が前の成長を上書きしてしまう
  for (const [id, list] of Object.entries(growthIn)) if (list.length > 1) errs.push(`${id} が、能力値を引き継がない(fixed)戦闘 ${list.join('・')} の両方で成長する。後の戦闘を carry にする必要がある`);
  return errs;
}

/**
 * 定義が変わった後の状態を、いまの定義に合わせる(章・戦闘・フラグが増えた時に、足りない分を初期値で足す)。
 * 既存の進行・ロスター・フラグの値は変えない。定義から消えたものには触れない(検査で誤りとして報告される)。
 */
export function reconcileCampaignState(state: CampaignState, def: CampaignDef, chars: CharactersDef): CampaignState {
  const next = clone(state);
  for (const ch of def.chapters) {
    const cs = (next.chapters[ch.id] ??= { status: 'open', adv: {}, battles: {}, rosterApplied: [] });
    for (const b of ch.battles) cs.battles[b] ??= emptyBattle();
    for (const [flag, value] of Object.entries(ch.flagDefaults ?? {})) {
      if (!(flag in next.flags)) next.flags[flag] = value;
      if (next.replay?.chapter === ch.id && !(flag in next.replay.flags)) next.replay.flags[flag] = value;
    }
    if (next.replay?.chapter === ch.id) for (const b of ch.battles) next.replay.battles[b] ??= emptyReplayBattle();
  }
  next.defHash = campaignDefHash(def, chars);
  return next;
}

/**
 * 保存されていた状態が、この版・この定義で読める形で、中身のつじつまが合っているかを調べる(保存の層が使う)。
 * 誤りがなければ空の配列を返す。
 */
export function validateCampaignState(state: unknown, def: CampaignDef, chars: CharactersDef): string[] {
  const errs: string[] = [], s = state as CampaignState, battleStatuses = ['pending', 'inProgress', 'won', 'lost'];
  const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  const isFlag = (v: unknown) => ['boolean', 'number', 'string'].includes(typeof v);
  const count = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;
  if (!isObj(s)) return ['状態がオブジェクトではない'];
  if (s.schema !== CAMPAIGN_SCHEMA) errs.push(`schema が ${CAMPAIGN_SCHEMA} ではない`);
  if (s.campaign !== def.id) errs.push(`campaign が ${def.id} ではない`);
  for (const k of ['roster', 'flags', 'chapters'] as const) if (!isObj(s[k])) errs.push(`${k} がない`);
  for (const k of ['current', 'replay', 'session'] as const) if (s[k] === undefined) errs.push(`${k} がない`);
  if (errs.length) return errs;
  // 定義
  if (s.defHash !== campaignDefHash(def, chars)) errs.push('defHash が、いまのキャンペーン定義・キャラクター定義と違う');
  if (!count(s.revision)) errs.push('revision が 0 以上の整数でない');
  if (typeof s.playerName !== 'string') errs.push('playerName が文字列でない');
  const chapterIds = new Set(def.chapters.map((c) => c.id)), battleIds = new Set(def.chapters.flatMap((c) => c.battles));
  // ロスター
  for (const [id, r] of Object.entries(s.roster)) {
    if (!chars.characters[id]) errs.push(`ロスター ${id} のキャラクター定義がない`);
    if (!['active', 'guest', 'away', 'left'].includes(r?.status)) errs.push(`ロスター ${id} の status が正しくない`);
    if (!Number.isInteger(r?.level) || r.level < 1 || !count(r?.exp)) errs.push(`ロスター ${id} の level・exp が正しくない`);
    for (const k of ['maxHp', 'atk', 'def', 'res', 'speed'] as const) if (!count(r?.stats?.[k])) errs.push(`ロスター ${id} の stats.${k} が 0 以上の整数でない`);
    if (!chapterIds.has(r?.joinedAt)) errs.push(`ロスター ${id} の joinedAt の章がない`);
    if (r?.source !== null && !battleIds.has(r?.source as string)) errs.push(`ロスター ${id} の source の戦闘がない`);
  }
  // フラグ: 定義にあるものだけ。所有されているフラグはすべて値を持つ
  for (const [flag, value] of Object.entries(s.flags)) {
    if (!flagOwner(def, flag)) errs.push(`フラグ ${flag} は、どの章の flagDefaults にもない`);
    if (!isFlag(value)) errs.push(`フラグ ${flag} の値が真偽・数・文字列でない`);
  }
  for (const ch of def.chapters) for (const flag of Object.keys(ch.flagDefaults ?? {})) if (!(flag in s.flags)) errs.push(`フラグ ${flag} の値がない`);
  // 章と戦闘
  for (const id of Object.keys(s.chapters)) if (!chapterIds.has(id)) errs.push(`章 ${id} がキャンペーン定義にない`);
  for (const ch of def.chapters) {
    const cs = s.chapters[ch.id];
    if (!isObj(cs)) { errs.push(`章 ${ch.id} がない`); continue; }
    if (cs.status !== 'open' && cs.status !== 'cleared') errs.push(`章 ${ch.id} の status が正しくない`);
    if (!isObj(cs.adv)) errs.push(`章 ${ch.id} の adv がない`);
    const eventIds = new Set((ch.roster ?? []).map((e) => e.id));
    if (!Array.isArray(cs.rosterApplied)) errs.push(`章 ${ch.id} の rosterApplied が配列でない`);
    else {
      for (const id of cs.rosterApplied) if (!eventIds.has(id)) errs.push(`章 ${ch.id}: 起こし済みの出来事 ${JSON.stringify(id)} が定義にない`);
      if (new Set(cs.rosterApplied).size !== cs.rosterApplied.length) errs.push(`章 ${ch.id}: 起こし済みの出来事が重複`);
      for (const ev of ch.roster ?? []) if (cs.rosterApplied.includes(ev.id) && !s.roster[ev.char]) errs.push(`章 ${ch.id}: 出来事 ${ev.id} は起こし済みなのに ${ev.char} がロスターにいない`);
    }
    for (const id of Object.keys(isObj(cs.battles) ? cs.battles : {})) if (!ch.battles.includes(id)) errs.push(`章 ${ch.id}: 戦闘 ${id} がキャンペーン定義にない`);
    for (const b of ch.battles) {
      const bp = cs.battles?.[b];
      if (!isObj(bp)) { errs.push(`戦闘 ${b} がない`); continue; }
      if (!battleStatuses.includes(bp.status)) errs.push(`戦闘 ${b} の status が正しくない`);
      if (typeof bp.cleared !== 'boolean' || typeof bp.rewarded !== 'boolean') errs.push(`戦闘 ${b} の cleared・rewarded が真偽でない`);
      if (!count(bp.wins) || !count(bp.attempts)) errs.push(`戦闘 ${b} の wins・attempts が 0 以上の整数でない`);
      if (bp.rewarded && !bp.cleared) errs.push(`戦闘 ${b}: 未クリアなのに成長が記録済みになっている`);
      if (bp.cleared && !bp.rewarded) errs.push(`戦闘 ${b}: クリア済みなのに成長が未記録になっている`);
      if (bp.cleared && bp.status !== 'won') errs.push(`戦闘 ${b}: クリア済みなのに status が won でない`);
      if (!bp.cleared && bp.status === 'won') errs.push(`戦闘 ${b}: 未クリアなのに status が won になっている`);
      if (bp.cleared && !(bp.wins >= 1)) errs.push(`戦闘 ${b}: クリア済みなのに wins が 0`);
      if (!bp.cleared && bp.wins > 0) errs.push(`戦闘 ${b}: 未クリアなのに wins がある`);
      if (bp.cleared === false && (bp.outcome !== null || bp.rounds !== null)) errs.push(`戦闘 ${b}: 未クリアなのに初回の結果がある`);
    }
  }
  for (const [id, r] of Object.entries(s.roster)) {
    if (r?.source && battleIds.has(r.source) && !Object.values(s.chapters).some((c) => c?.battles?.[r.source as string]?.rewarded)) errs.push(`ロスター ${id}: 成長の記録元の戦闘 ${r.source} が記録済みになっていない`);
  }
  // 正規の進行で最後に遊んでいた章
  if (s.current !== null && !(isObj(s.current) && chapterIds.has(s.current.chapter))) errs.push('current の章が正しくない');
  // 再プレイ用の領域
  if (s.replay !== null) {
    const r = s.replay, ch = isObj(r) ? def.chapters.find((c) => c.id === r.chapter) : undefined;
    if (!ch) errs.push('replay の章が正しくない');
    else {
      if (s.chapters[ch.id]?.status !== 'cleared') errs.push(`replay: 章 ${ch.id} は未クリアなのに再プレイ中になっている`);
      if (!isObj(r.adv) || !isObj(r.flags) || !isObj(r.battles)) errs.push('replay の adv・flags・battles がない');
      else {
        for (const [flag, value] of Object.entries(r.flags)) {
          if (flagOwner(def, flag) !== ch.id) errs.push(`replay: フラグ ${flag} は章 ${ch.id} のものではない`);
          if (!isFlag(value)) errs.push(`replay: フラグ ${flag} の値が真偽・数・文字列でない`);
        }
        for (const flag of Object.keys(ch.flagDefaults ?? {})) if (!(flag in r.flags)) errs.push(`replay: フラグ ${flag} の値がない`);
        for (const id of Object.keys(r.battles)) if (!ch.battles.includes(id)) errs.push(`replay: 戦闘 ${id} は章 ${ch.id} のものではない`);
        for (const b of ch.battles) {
          const rb = r.battles[b];
          if (!isObj(rb) || !battleStatuses.includes(rb.status)) { errs.push(`replay: 戦闘 ${b} の status が正しくない`); continue; }
          if (rb.status !== 'won' && (rb.outcome !== null || rb.rounds !== null)) errs.push(`replay: 戦闘 ${b} は勝っていないのに結果がある`);
        }
      }
    }
  }
  // 実行セッション
  if (s.session !== null) {
    const se = s.session;
    if (!isObj(se) || (se.mode !== 'campaign' && se.mode !== 'replay') || !chapterIds.has(se.chapter)) errs.push('session が正しくない');
    else if (se.mode === 'replay' && s.replay?.chapter !== se.chapter) errs.push('session が再プレイなのに、その章の replay がない');
    else if (se.mode === 'campaign' && s.current?.chapter !== se.chapter) errs.push('session が正規の進行なのに、current の章と違う');
  }
  return errs;
}
