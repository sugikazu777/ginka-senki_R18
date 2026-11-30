/**
 * キャンペーン状態(Phase 4-1)。
 *
 * ロスター(Lv・EXP・能力値・在籍状態)、フラグ、章ごとの ADV と戦闘の進行を1つにまとめて持つ。
 * DOM・localStorage・画面には依存しない。どの関数も引数の状態を書き換えず、新しい状態を返す。
 * 設計: docs/ENGINE-PHASE4-DESIGN.md
 *
 * 規則(レビューで決定済み):
 *   - 成長をロスターへ書くのは、戦闘に初めて勝った時だけ(敗北・再挑戦の途中の分は持ち越さない)。
 *   - クリア済みの戦闘をもう一度遊んでも(再プレイ)、ロスター・フラグ・クリアの記録は変えない。
 *     二重計上は、戦闘ごとの rewarded で防ぐ。最初からやり直すのは newCampaign だけ。
 *   - 章の解放制御はしない(どの章も最初から open)。
 *   - 既存の戦闘定義は party.stats が fixed(既定)なので、ロスターの値は戦闘へ渡らない。
 */
import { stableHash, type Battle, type FlagValue } from '../battle/api';
import type { BattleDef, CampaignDef, GrowthTable, RosterEvent, RosterStatus } from '../battle/defs';
import type { LegacyOptions } from '../battle/legacy-s01';

export const CAMPAIGN_SCHEMA = 1;

export interface CharacterStats { maxHp: number; atk: number; def: number; res: number; speed: number }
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
export interface BattleProgress {
  status: 'pending' | 'inProgress' | 'won' | 'lost';
  /** 一度でも勝ったか。再プレイで負けても true のまま */
  cleared: boolean;
  /** 初回勝利の成長をロスターへ記録済みか(二重計上の防止) */
  rewarded: boolean;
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
  /** 起こし済みのロスターの出来事(キャンペーン定義の roster の添字) */
  rosterApplied: number[];
}
export interface CampaignState {
  schema: 1;
  campaign: string;
  /** キャンペーン定義とキャラクター定義の識別値 */
  defHash: string;
  playerName: string;
  roster: Record<string, RosterEntry>;
  flags: Record<string, FlagValue>;
  chapters: Record<string, ChapterState>;
  current: { chapter: string } | null;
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
const emptyBattle = (): BattleProgress => ({ status: 'pending', cleared: false, rewarded: false, outcome: null, rounds: null, wins: 0, attempts: 0, save: null });

/** 新しいキャンペーンを最初から作る。再プレイとは別の、明示的な操作 */
export function newCampaign(def: CampaignDef, chars: CharactersDef, opts: { playerName?: string } = {}): CampaignState {
  const chapters: Record<string, ChapterState> = {};
  for (const ch of def.chapters) chapters[ch.id] = { status: 'open', adv: {}, battles: Object.fromEntries(ch.battles.map((b) => [b, emptyBattle()])), rosterApplied: [] };
  return { schema: CAMPAIGN_SCHEMA, campaign: def.id, defHash: campaignDefHash(def, chars), playerName: opts.playerName ?? '', roster: {}, flags: {}, chapters, current: null, revision: 0 };
}

/** まだ起こしていないロスターの出来事のうち、条件に合うものを起こす(next を書き換える) */
function fireRoster(next: CampaignState, def: CampaignDef, chars: CharactersDef, chapterId: string, match: (at: RosterEvent['at']) => boolean) {
  const ch = chapterOf(def, chapterId), cs = next.chapters[chapterId];
  (ch.roster ?? []).forEach((ev, i) => {
    if (cs.rosterApplied.includes(i) || !match(ev.at)) return;
    cs.rosterApplied.push(i);
    const cur = next.roster[ev.char];
    if (cur) { cur.status = ev.status; return; }
    const c = chars.characters[ev.char];
    if (!c) throw new Error(`キャラクター ${ev.char} の定義がない`);
    const { level, exp, ...stats } = c.initial;
    next.roster[ev.char] = { status: ev.status, level, exp, stats: { ...stats }, joinedAt: chapterId, source: null };
  });
}
const bump = (next: CampaignState) => { next.revision++; return next; };

/**
 * 章を始める(または続きから開く)。初めての時だけ、章の開始時のロスターの出来事を起こす。
 * クリア済みの章をもう一度開いても(再プレイ)、ロスターとクリアの記録は変わらない。
 */
export function startChapter(state: CampaignState, def: CampaignDef, chars: CharactersDef, chapterId: string): CampaignState {
  const next = clone(state);
  chapterOf(def, chapterId);
  if (next.chapters[chapterId].status !== 'cleared') fireRoster(next, def, chars, chapterId, (at) => at === 'start');
  next.current = { chapter: chapterId };
  return bump(next);
}

/** ADV の進行(場面番号・行など)を書く。章の status は変えない */
export function advanceAdv(state: CampaignState, chapterId: string, patch: Record<string, unknown>): CampaignState {
  const next = clone(state);
  if (!next.chapters[chapterId]) throw new Error(`章 ${chapterId} がない`);
  Object.assign(next.chapters[chapterId].adv, clone(patch));
  return bump(next);
}

/**
 * フラグを立てる。そのフラグを条件にしたロスターの出来事があれば起こす(その章が未クリアの時だけ)。
 * chapterId は、フラグが立った章。
 */
export function setFlag(state: CampaignState, def: CampaignDef, chars: CharactersDef, chapterId: string, flag: string, value: FlagValue = true): CampaignState {
  const next = clone(state);
  chapterOf(def, chapterId);
  next.flags[flag] = value;
  if (value !== false && next.chapters[chapterId].status !== 'cleared') fireRoster(next, def, chars, chapterId, (at) => sameWhen(at, { flag }));
  return bump(next);
}

/** 戦闘を始める(再挑戦・再プレイを含む)。クリアの記録は変えない */
export function startBattle(state: CampaignState, def: CampaignDef, battleId: string): CampaignState {
  const next = clone(state), ch = battleChapter(def, battleId), b = next.chapters[ch.id].battles[battleId];
  b.attempts++; b.status = 'inProgress'; b.save = null;
  next.current = { chapter: ch.id };
  return bump(next);
}

/** 戦闘中の盤面を保存する */
export function saveBattle(state: CampaignState, def: CampaignDef, battleId: string, save: unknown): CampaignState {
  const next = clone(state), ch = battleChapter(def, battleId), b = next.chapters[ch.id].battles[battleId];
  b.save = clone(save); if (b.status === 'pending') b.status = 'inProgress';
  return bump(next);
}

/**
 * 戦闘の結果を確定する。結果・フラグ・成長を、1回でまとめて反映する。
 *   - 敗北: 状態を lost にするだけ。成長もフラグも書かない。
 *   - 初めての勝利: 結果の種類・ラウンド数・フラグを書き、成長をロスターへ書いて rewarded を立てる。
 *   - クリア済みの戦闘の勝敗(再プレイ): 回数だけ数える。ロスター・フラグ・初回の記録は変えない。
 */
export function commitBattle(state: CampaignState, def: CampaignDef, chars: CharactersDef, battleId: string, out: BattleOutcome): CampaignState {
  const next = clone(state), ch = battleChapter(def, battleId), b = next.chapters[ch.id].battles[battleId];
  const replay = b.cleared;
  b.save = null;
  if (out.result === 'victory') b.wins++;
  if (replay) { b.status = 'won'; return bump(next); }
  if (out.result !== 'victory') { b.status = 'lost'; return bump(next); }
  b.status = 'won'; b.cleared = true; b.outcome = out.outcome ?? null; b.rounds = out.rounds ?? null;
  for (const [flag, value] of Object.entries(out.flags ?? {})) {
    next.flags[flag] = value;
    if (value !== false) fireRoster(next, def, chars, ch.id, (at) => sameWhen(at, { flag }));
  }
  if (!b.rewarded) {
    for (const [id, g] of Object.entries(out.growth ?? {})) {
      const r = next.roster[id];
      if (!r) continue; // ロスターにいない味方(戦闘定義だけの出撃)は記録しない
      r.level = g.level; r.exp = g.exp; r.stats = { ...g.stats }; r.source = battleId;
    }
    b.rewarded = true;
  }
  fireRoster(next, def, chars, ch.id, (at) => sameWhen(at, { battleWon: battleId }));
  return bump(next);
}

/** 章をクリアにする。初めての時だけ、章のクリア時のロスターの出来事を起こす */
export function clearChapter(state: CampaignState, def: CampaignDef, chars: CharactersDef, chapterId: string): CampaignState {
  const next = clone(state);
  chapterOf(def, chapterId);
  if (next.chapters[chapterId].status === 'cleared') return next;
  next.chapters[chapterId].status = 'cleared';
  fireRoster(next, def, chars, chapterId, (at) => at === 'clear');
  return bump(next);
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
  const growthIn: Record<string, string[]> = {};
  for (const ch of def.chapters) {
    for (const ev of ch.roster ?? []) {
      if (!chars.characters[ev.char]) errs.push(`章 ${ch.id}: キャラクター ${ev.char} の定義がない`);
      if (!statuses.includes(ev.status)) errs.push(`章 ${ch.id}: 在籍状態 ${ev.status} は使えない`);
      const at = ev.at as unknown;
      const ok = at === 'start' || at === 'clear' || (!!at && typeof at === 'object' && (typeof (at as { flag?: unknown }).flag === 'string' || typeof (at as { battleWon?: unknown }).battleWon === 'string'));
      if (!ok) errs.push(`章 ${ch.id}: at の書き方が正しくない(${JSON.stringify(at)})`);
      else if (typeof at === 'object' && 'battleWon' in (at as object) && !ch.battles.includes((at as { battleWon: string }).battleWon)) errs.push(`章 ${ch.id}: battleWon の戦闘 ${(at as { battleWon: string }).battleWon} がこの章にない`);
    }
    for (const b of ch.battles) {
      const d = battles[b]; if (!d) continue;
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

/** 保存されていた状態が、この版で読める形かを調べる(保存の層=4-2 が使う) */
export function validateCampaignState(state: unknown, def: CampaignDef): string[] {
  const errs: string[] = [], s = state as CampaignState;
  if (!s || typeof s !== 'object') return ['状態がオブジェクトではない'];
  if (s.schema !== CAMPAIGN_SCHEMA) errs.push(`schema が ${CAMPAIGN_SCHEMA} ではない`);
  if (s.campaign !== def.id) errs.push(`campaign が ${def.id} ではない`);
  for (const k of ['roster', 'flags', 'chapters'] as const) if (!s[k] || typeof s[k] !== 'object') errs.push(`${k} がない`);
  if (errs.length) return errs;
  if (!Number.isInteger(s.revision)) errs.push('revision が整数でない');
  for (const [id, r] of Object.entries(s.roster)) {
    if (!['active', 'guest', 'away', 'left'].includes(r?.status)) errs.push(`ロスター ${id} の status が正しくない`);
    if (!Number.isInteger(r?.level) || r.level < 1 || !Number.isInteger(r?.exp) || r.exp < 0) errs.push(`ロスター ${id} の level・exp が正しくない`);
    for (const k of ['maxHp', 'atk', 'def', 'res', 'speed'] as const) if (!Number.isInteger(r?.stats?.[k])) errs.push(`ロスター ${id} の stats.${k} が整数でない`);
  }
  for (const ch of def.chapters) {
    const cs = s.chapters[ch.id];
    if (!cs) { errs.push(`章 ${ch.id} がない`); continue; }
    if (cs.status !== 'open' && cs.status !== 'cleared') errs.push(`章 ${ch.id} の status が正しくない`);
    for (const b of ch.battles) {
      const bp = cs.battles?.[b];
      if (!bp) { errs.push(`戦闘 ${b} がない`); continue; }
      if (!['pending', 'inProgress', 'won', 'lost'].includes(bp.status)) errs.push(`戦闘 ${b} の status が正しくない`);
      if (bp.rewarded && !bp.cleared) errs.push(`戦闘 ${b}: 未クリアなのに成長が記録済みになっている`);
    }
  }
  return errs;
}
