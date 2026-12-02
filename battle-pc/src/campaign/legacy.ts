import {usesLab} from './encounter';
/**
 * 旧セーブ(各話ごとのキー)とキャンペーン状態の変換(Phase 4-2)。
 *
 * DOM・localStorage には依存しない。本編の画面からはまだ参照していない。
 *
 *   applyLegacy(state, chapter, 旧セーブ)  … 旧セーブの内容をキャンペーン状態へ取り込む
 *   exportLegacy(state, chapter)           … キャンペーン状態から、旧セーブと同じ形を作る
 *
 * 取り込みの規則(確定済みの成長と正規の進行を巻き戻さない):
 *   - 章がクリア済みなら、正規の記録(クリアの状態、ADV の位置、フラグ、戦闘の記録)には書かない。
 *     旧セーブが「クリア後にもう一度遊んでいる途中」を表している時は、再プレイ用の領域へ入れる。
 *   - 別の章の再プレイが進行中なら、その再プレイを捨てない。取り込みは保留する(legacyConflict が理由を返し、applyLegacy は例外を投げる)。
 *     進行中の再プレイが終わった後で、取り込める。
 *   - 敗北が確定している旧セーブは、戦闘を lost として取り込む(盤面は、画面の復元のためにそのまま持つ)。
 *   - 成長をロスターへ書くのは、その戦闘の成長が未記録の時だけ(engine の commitBattle の規則)。
 *   - ロスターの出来事は、キャンペーン中に1回だけ起こる。
 *   - 章が未クリアなら、ADV の位置とフラグは旧セーブの値に合わせる(旧実装で最初からやり直した場合を含む)。
 *     その場合も、戦闘のクリアの記録と記録済みの成長は消えない。
 *
 * 旧セーブの項目の置き場所:
 *   フラグ(章の flagDefaults にある名前) → フラグ
 *   進行中の戦闘の盤面(battle)            → 戦闘の save(形は旧セーブのまま)
 *   それ以外(scene、line、mode、result、allies、collaborators、勝利後に残る battle など) → 章の adv(そのまま保持)
 * これで「旧 → 新 → 旧」が元と同じ内容になる。
 */
import {labCharacters,previousCharacters} from './encounter';
import type { CampaignDef } from '../engine/battle/defs';
import { stableHash } from '../engine/battle/api';
import {
  battleInfo, beginReplay, chapterAdv, chapterFlags, clearChapter, commitBattle, endReplay, getFlag, replaceAdv, saveBattle, setFlag, startBattle, startChapter,
  type BattleOutcome, type CampaignState, type CharactersDef, type GrowthRecord,
} from '../engine/campaign-state/state';

export type LegacySave = Record<string, unknown>;

export interface LegacyChapter {
  /** localStorage のキー */
  key: string;
  chapter: string;
  battle: string;
  /** 旧実装の load() と同じ基準で、読める形かどうか */
  valid(v: unknown): v is LegacySave;
  /** 章を最後まで終えた状態か */
  cleared(p: LegacySave): boolean;
  /** 戦闘に勝って先へ進んだ状態なら、その結果。まだなら null */
  won(p: LegacySave): BattleOutcome | null;
  /** 戦闘の敗北が確定している状態か(再挑戦の前) */
  lost(p: LegacySave): boolean;
  /** いまは偽でも、ここまでの進行で一度は立っていたはずのフラグ(ロスターの出来事を正しく起こすため) */
  wasSet(p: LegacySave): string[];
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const labDefeat=(p:LegacySave)=>isObj(p.labSnapshot) && isObj(p.labSnapshot.state) && ['lose','timeout'].includes(String(p.labSnapshot.state.result));
const int = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

/** 第1話の allies(戦闘後の味方)から、成長を取り出す。形が合わないものは無視する */
function growthFromAllies(allies: unknown): Record<string, GrowthRecord> {
  const out: Record<string, GrowthRecord> = {};
  for (const u of Array.isArray(allies) ? allies : []) {
    if (!isObj(u) || typeof u.id !== 'string' || !isObj(u.growth)) continue;
    const g = u.growth, rec = { level: g.level, exp: g.exp, stats: { maxHp: u.maxHp, atk: u.atk, def: u.def, res: u.res ?? 2, speed: g.speed ?? 0 } };
    if (!int(rec.level) || rec.level < 1 || !int(rec.exp) || !Object.values(rec.stats).every(int)) continue;
    out[u.id] = rec as GrowthRecord;
  }
  return out;
}

/** 第1話(ginka.ep01.v1)。場面の順は 1→2→3→4→7(戦闘)→5→6→8→…→12 */
export const EP01_LEGACY: LegacyChapter = {
  key: 'ginka.ep01.v1', chapter: 'ep01', battle: 'ep01-east-farm',
  valid: (v): v is LegacySave => isObj(v) && Number.isInteger(v.scene) && (v.scene as number) >= 1 && (v.scene as number) <= 12,
  cleared: (p) => p.episode01Completed === true,
  // 勝利して戦闘画面を出る時に、eastFarmWolvesRepelled と allies が書かれる
  won: (p) => (p.eastFarmWolvesRepelled === true ? { result: 'victory', outcome: 'rout', rounds: int(p.labRounds)?p.labRounds:null, growth: (usesLab(p.rules) && isObj(p.labGrowth) ? p.labGrowth as Record<string,GrowthRecord> : growthFromAllies(p.allies)) } : null),
  // 敗北すると、戦闘の盤面と一緒に result: 'defeat' が書かれる。再挑戦で新しい盤面になり、result は消える
  lost: (p) => labDefeat(p) || p.result === 'defeat' && isObj(p.battle),
  // 最後の場面で minaTemporaryAlly は偽に戻されるが、場面4の後は立っていた
  wasSet: (p) => (p.episode01Completed === true || p.eastFarmWolvesRepelled === true ? ['minaTemporaryAlly'] : []),
};

/** 第2話(ginka.ep02.v1)。場面4が戦闘、勝つと場面5へ進む。戦闘の盤面は勝利後も残る */
export const EP02_LEGACY: LegacyChapter = {
  key: 'ginka.ep02.v1', chapter: 'ep02', battle: 'ep02-hollow',
  valid: (v): v is LegacySave => isObj(v) && Number.isInteger(v.scene) && (v.scene as number) >= 1 && (v.scene as number) <= 6 && ['adv', 'battle', 'event', 'clear'].includes(v.mode as string),
  cleared: (p) => p.mode === 'clear',
  won: (p) => {
    if (usesLab(p.rules) && isObj(p.labGrowth)) return {result:'victory', outcome:'boss', rounds:int(p.labRounds)?p.labRounds:null, growth:p.labGrowth as Record<string,GrowthRecord>};
    if (!((p.scene as number) >= 5)) return null;
    const b = isObj(p.battle) ? p.battle : {};
    return { result: 'victory', outcome: typeof b.outcome === 'string' ? b.outcome : null, rounds: int(b.round) ? b.round : null, growth: {} };
  },
  // 敗北すると、戦闘の盤面の phase が defeat になる。再挑戦で新しい盤面になる
  lost: (p) => !((p.scene as number) >= 5) && (labDefeat(p) || isObj(p.battle) && p.battle.phase === 'defeat'),
  wasSet: () => [],
};

export const LEGACY_CHAPTERS: readonly LegacyChapter[] = [EP01_LEGACY, EP02_LEGACY];

/** 旧セーブの内容の識別値(キーの並びには依存しない) */
export const legacyHash = (p: unknown): string => stableHash(p);

/**
 * 旧セーブを取り込むと、進行中の別の章の再プレイを捨てることになる場合に、その理由を返す。取り込めるなら null。
 * (旧セーブが「クリア済みの章をもう一度遊んでいる途中」で、別の章の再プレイが進行中の時)
 */
export function legacyConflict(state: CampaignState, L: LegacyChapter, p: LegacySave): string | null {
  if (state.chapters[L.chapter]?.status !== 'cleared' || L.cleared(p)) return null;
  if (!state.replay || state.replay.chapter === L.chapter) return null;
  return `章 ${state.replay.chapter} の再プレイが進行中なので、章 ${L.chapter} の再プレイ(旧セーブ ${L.key})は取り込まずに保留する`;
}

/** 旧セーブの内容を、キャンペーン状態へ取り込む。legacyConflict が理由を返す場合は、何も変えずに例外を投げる */
export function applyLegacy(state: CampaignState, def: CampaignDef, chars: CharactersDef, L: LegacyChapter, p: LegacySave): CampaignState {
  if(usesLab(p.rules))chars={...chars,characters:p.rules==='v5-B'?previousCharacters:labCharacters};
  const ch = def.chapters.find((c) => c.id === L.chapter);
  if (!ch) throw new Error(`章 ${L.chapter} がキャンペーン ${def.id} にない`);
  const flagNames = Object.keys(ch.flagDefaults ?? {}), done = L.cleared(p);
  const conflict = legacyConflict(state, L, p);
  if (conflict) throw new Error(conflict);
  let s = state;

  if (s.chapters[L.chapter].status === 'cleared') {
    // クリア済みの章: 正規の記録には書かない
    if (done) return s.replay?.chapter === L.chapter ? endReplay(s) : s; // 旧実装で再プレイを最後まで終えた / 何も変わっていない
    // 旧セーブは再プレイの途中。この章の再プレイ用の領域を、旧セーブの内容で作り直す(別の章の再プレイは、上の検査で除いてある)
    s = beginReplay(s, def, L.chapter, { discard: s.replay?.chapter === L.chapter });
  } else {
    s = startChapter(s, def, chars, L.chapter);
    for (const flag of L.wasSet(p)) if (flagNames.includes(flag) && getFlag(s, def, flag) !== true) s = setFlag(s, def, chars, L.chapter, flag, true);
  }

  // フラグ
  for (const flag of flagNames) {
    if (!(flag in p)) continue;
    const v = p[flag];
    if ((typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') && getFlag(s, def, flag) !== v) s = setFlag(s, def, chars, L.chapter, flag, v);
  }

  // 戦闘
  const boardKey=usesLab(p.rules)?'labSnapshot':'battle';
  const board=p[boardKey];
  const won = L.won(p), inProgress = !won && board != null, lost = inProgress && L.lost(p);
  let info = battleInfo(s, def, L.battle);
  if (won) {
    if (info.status !== 'won') {
      if (info.status === 'pending') s = startBattle(s, def, L.battle);
      s = commitBattle(s, def, chars, L.battle, { ...won, flags: {} }); // フラグは上で旧セーブの値に合わせてある
    } else if (info.save !== null) s = saveBattle(s, def, L.battle, null);
  } else if (lost) {
    // 敗北が確定している。lost として記録し、盤面は画面の復元のために持つ
    if (!(info.status === 'lost' && info.save !== null && stableHash(info.save) === stableHash(board))) {
      if (info.status === 'pending') s = startBattle(s, def, L.battle);
      s = commitBattle(s, def, chars, L.battle, { result: 'defeat' });
      s = saveBattle(s, def, L.battle, board);
    }
  } else if (inProgress) {
    const changed = info.save === null || stableHash(info.save) !== stableHash(board);
    // 新しく始めた戦闘(初回、または敗北の後の再挑戦)
    if (info.status === 'pending' || (info.status === 'lost' && changed)) { s = startBattle(s, def, L.battle); info = battleInfo(s, def, L.battle); }
    if (changed || info.save === null) s = saveBattle(s, def, L.battle, board);
  } else if (info.save !== null) s = saveBattle(s, def, L.battle, null);

  // それ以外の項目は、章の adv にそのまま持つ
  const adv: LegacySave = {};
  for (const [k, v] of Object.entries(p)) if (!flagNames.includes(k) && !(k === boardKey && inProgress)) adv[k] = v;
  if (stableHash(chapterAdv(s, L.chapter)) !== stableHash(adv)) s = replaceAdv(s, def, L.chapter, adv);

  if (done) s = clearChapter(s, def, chars, L.chapter); // ここへ来るのは未クリアの章だけ
  return s;
}

/**
 * キャンペーン状態から、旧セーブと同じ形を作る。その章の再プレイが進行中なら、再プレイの内容。
 * その章をまだ遊んでいなければ null(旧キーには何も書かない)。
 */
export function exportLegacy(state: CampaignState, def: CampaignDef, L: LegacyChapter): LegacySave | null {
  const adv = chapterAdv(state, L.chapter);
  if (!Number.isInteger(adv.scene)) return null;
  const out: LegacySave = { ...adv, ...chapterFlags(state, def, L.chapter) };
  const save = battleInfo(state, def, L.battle).save;
  if (save !== null) out[usesLab(out.rules)?'labSnapshot':'battle'] = save;
  return out;
}
