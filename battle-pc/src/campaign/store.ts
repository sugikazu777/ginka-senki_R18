/**
 * キャンペーン全体の保存(Phase 4-2)。本編の画面からはまだ参照していない。
 *
 *   const store = new CampaignStore(localStorage);
 *   const { state } = store.load();   // 読む(旧セーブからの作成・取り込みを含む)
 *   store.save(state);                // 書く(旧キーにも同じ内容を書く)
 *
 * 保存先は引数で受け取る(localStorage と同じ getItem / setItem を持つもの)。このファイルは window に触れない。
 *
 * 保存の形(キー ginka.campaign.v1):
 *   { schema: 1, state: CampaignState, legacySync: { 旧キー: 最後に同期した時の旧キーの中身の識別値 | null }, savedAt }
 *
 * 旧キーとの関係(?battle=old を廃止するまで続ける):
 *   - 書く時は、旧キーにも旧セーブと同じ形で書く(二重書き込み)。書いた中身の識別値を legacySync に残す。
 *   - 読む時に、旧キーのいまの中身の識別値が legacySync と違っていれば、旧実装側で更新されたと判断して、その旧キーの分だけ取り込む。
 *     同じなら取り込まない。旧キーが無い時も取り込まない(進行を巻き戻さない)。
 *   - 「内容がキャンペーン状態と違う」というだけでは取り込まない。判断に使うのは識別値だけ。
 *   - 保存されていた識別値が欠けている・形が正しくない旧キーは、「更新された」とは判断しない。取り込まずに、いまの中身を基準にし直す。
 *   - 取り込むと進行中の別の章の再プレイを捨てることになる旧キーは、取り込まずに保留する。保存でも上書きしない。再プレイが終わった後で取り込む。
 */
import type { CampaignDef } from '../engine/battle/defs';
import { CAMPAIGNS } from '../engine/battle/index';
import { CHARACTERS } from '../engine/campaign-state/index';
import { CAMPAIGN_SCHEMA, campaignDefHash, newCampaign, reconcileCampaignState, validateCampaignState, type CampaignState, type CharactersDef } from '../engine/campaign-state/state';
import { LEGACY_CHAPTERS, applyLegacy, exportLegacy, legacyConflict, legacyHash, type LegacyChapter } from './legacy';

export const CAMPAIGN_KEY = 'ginka.campaign.v1';
export const CAMPAIGN_BACKUP_KEY = 'ginka.campaign.v1.bak';
export const PLAYER_NAME_KEY = 'ginka.playerName';
export const SAVE_SCHEMA = 1;

/** localStorage と同じ形の保存先 */
export interface KeyValueStore { getItem(key: string): string | null; setItem(key: string, value: string): void }

export interface CampaignSave {
  schema: 1;
  state: CampaignState;
  /** 旧キー → 最後に同期した時の中身の識別値(その時に旧キーが無ければ null) */
  legacySync: Record<string, string | null>;
  savedAt: string;
}

export interface LoadResult {
  state: CampaignState;
  /** campaign=保存済みのキャンペーン状態を読んだ / legacy=旧セーブから作った / new=どちらも無かった */
  source: 'campaign' | 'legacy' | 'new';
  /** 旧実装側で更新されていたので取り込んだ旧キー */
  imported: string[];
  /** 旧実装側で更新されているが、進行中の別の章の再プレイを捨てないために、取り込みを保留した旧キー */
  deferred: string[];
  /** 読めなかった・使わなかったものの説明 */
  notes: string[];
  /** 新しい版の保存データがあった。saveCampaign はキャンペーンのキーを上書きしない */
  newerSaveFound: boolean;
  /** この状態が取り込み済みの、旧キーの中身の識別値(旧キーが無ければ null)。saveCampaign へ渡す */
  sync: Record<string, string | null>;
}

export interface StoreOptions { def?: CampaignDef; chars?: CharactersDef; chapters?: readonly LegacyChapter[]; now?: () => string }

const parse = (raw: string | null): unknown => { if (raw === null) return undefined; try { return JSON.parse(raw); } catch { return undefined; } };
const read = (store: KeyValueStore, key: string): string | null => { try { return store.getItem(key); } catch { return null; } };
const write = (store: KeyValueStore, key: string, value: string): boolean => { try { store.setItem(key, value); return true; } catch { return false; } };
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** 旧キーのいまの中身。読める形なら値と識別値、無ければ null、壊れていれば invalid */
function legacyNow(store: KeyValueStore, L: LegacyChapter): { value: Record<string, unknown>; hash: string } | 'invalid' | null {
  const raw = read(store, L.key);
  if (raw === null) return null;
  const v = parse(raw);
  return L.valid(v) ? { value: v, hash: legacyHash(v) } : 'invalid';
}

/** 識別値の形。stableHash(FNV-1a 32bit)は、必ず8文字の小文字16進数を返す */
export const LEGACY_HASH_FORMAT = /^[0-9a-f]{8}$/;

interface FoundSave {
  save: CampaignSave | null; raw: string | null; newer: boolean; broken: boolean;
  /** 形の正しい識別値だけ(旧キー → 文字列 または null) */
  sync: Record<string, string | null>;
  /** 識別値が欠けている・形が正しくない旧キー */
  unknownSync: string[];
}
/**
 * 保存されているキャンペーンの保存データを読む(state の中身の検査はしない)。
 * legacySync は、形と各値の型を調べる。既知の旧キーの識別値は、8文字の小文字16進数(stableHash の形)か null でなければ「不明」として扱う。
 */
function readSave(store: KeyValueStore, chapters: readonly LegacyChapter[]): FoundSave {
  const none = { save: null, sync: {}, unknownSync: [] };
  const raw = read(store, CAMPAIGN_KEY);
  if (raw === null) return { ...none, raw, newer: false, broken: false };
  const v = parse(raw);
  if (!isObj(v) || !Number.isInteger(v.schema)) return { ...none, raw, newer: false, broken: true };
  if ((v.schema as number) > SAVE_SCHEMA) return { ...none, raw, newer: true, broken: false };
  // schema が古い保存データの変換は、版が増えた時にここへ足す(いまは 1 だけ)
  if (v.schema !== SAVE_SCHEMA || !isObj(v.state)) return { ...none, raw, newer: false, broken: true };
  const sync: Record<string, string | null> = {}, unknownSync: string[] = [], given = isObj(v.legacySync) ? v.legacySync : {};
  for (const L of chapters) {
    const h = given[L.key];
    if (Object.prototype.hasOwnProperty.call(given, L.key) && (h === null || (typeof h === 'string' && LEGACY_HASH_FORMAT.test(h)))) sync[L.key] = h;
    else unknownSync.push(L.key);
  }
  return { save: v as unknown as CampaignSave, raw, newer: false, broken: false, sync, unknownSync };
}

/**
 * キャンペーン状態を読む。保存先へは書かない(壊れた保存データの控えを取る時だけ書く)。
 *   1. 保存済みのキャンペーン状態が読めれば、それを使う。定義が増えていれば、足りない分を初期値で足す。
 *   2. 無い・壊れている・新しすぎる時は、旧セーブから作る。旧セーブも無ければ、新しいキャンペーン。
 *   3. 旧キーが旧実装側で更新されていれば、その分だけ取り込む。
 */
export function loadCampaign(store: KeyValueStore, opts: StoreOptions = {}): LoadResult {
  const def = opts.def ?? CAMPAIGNS.main, chars = opts.chars ?? CHARACTERS, chapters = opts.chapters ?? LEGACY_CHAPTERS;
  const notes: string[] = [], imported: string[] = [], deferred: string[] = [];
  const found = readSave(store, chapters);
  let state: CampaignState | null = null, sync: Record<string, string | null> | null = null;

  if (found.newer) notes.push('新しい版の保存データがあるので読まない(上書きもしない)');
  else if (found.broken) notes.push('キャンペーンの保存データが壊れている');
  else if (found.save) {
    let s = found.save.state;
    if (isObj(s) && s.schema === CAMPAIGN_SCHEMA && s.campaign === def.id && s.defHash !== campaignDefHash(def, chars) && isObj(s.chapters) && isObj(s.flags)) {
      s = reconcileCampaignState(s, def, chars);
      notes.push('キャンペーン定義が保存時から変わっていたので、足りない章・戦闘・フラグを初期値で足した');
    }
    const errs = validateCampaignState(s, def, chars);
    if (errs.length) notes.push('キャンペーンの保存データのつじつまが合わない: ' + errs.slice(0, 5).join(' / '));
    else { state = s; sync = found.sync; }
  }
  // 使えなかった保存データは、控えを残す(旧セーブから作り直した状態で上書きされる前に)
  if (!state && found.raw !== null && !found.newer && read(store, CAMPAIGN_BACKUP_KEY) !== found.raw) write(store, CAMPAIGN_BACKUP_KEY, found.raw);

  const source: LoadResult['source'] = state ? 'campaign' : chapters.some((L) => isObj(legacyNow(store, L))) ? 'legacy' : 'new';
  const before = state;
  let s = state ?? newCampaign(def, chars);

  const synced: Record<string, string | null> = {};
  let pending: LegacyChapter[] = [];
  const take = (L: LegacyChapter, lastTry: boolean) => {
    const now = legacyNow(store, L);
    synced[L.key] = null;
    if (now === null) return; // 旧キーが無い: 取り込まない(消えたことを、進行の巻き戻しとは扱わない)
    if (now === 'invalid') { notes.push(`旧セーブ ${L.key} は読めない形なので使わない`); return; }
    synced[L.key] = now.hash;
    if (sync && found.unknownSync.includes(L.key)) {
      // 最後に同期した時の識別値が分からない。「更新された」とは判断せず、いまの中身を基準にし直す
      notes.push(`旧キー ${L.key} の識別値が保存データに無い・形が正しくないので、取り込まずに基準を取り直した`);
      return;
    }
    if (sync && now.hash === sync[L.key]) return; // 最後に同期した時と同じ: 旧実装側では更新されていない
    const keep = () => { synced[L.key] = sync?.[L.key] ?? null; }; // 取り込んでいないので、識別値は前のまま(次に読む時にもう一度調べる)
    const conflict = legacyConflict(s, L, now.value);
    if (conflict) {
      keep();
      if (lastTry) { deferred.push(L.key); notes.push(conflict); } else pending.push(L);
      return;
    }
    try { s = applyLegacy(s, def, chars, L, now.value); imported.push(L.key); }
    catch (e) { keep(); if (lastTry) notes.push(`旧セーブ ${L.key} を取り込めなかった: ${(e as Error).message}`); }
  };
  for (const L of chapters) take(L, false);
  // 保留した旧キーは、ほかの旧キーの取り込みで再プレイが終わっていれば、ここで取り込める
  const retry = pending; pending = [];
  for (const L of retry) take(L, true);

  // 読み込みは「遊ぶ」操作ではないので、実行セッションは持たない。正規の進行で最後に遊んでいた章は、分かっていれば保つ
  if (imported.length) {
    s = structuredClone(s);
    s.session = null;
    if (before?.current) s.current = { ...before.current };
  }
  const name = read(store, PLAYER_NAME_KEY)?.trim().slice(0, 20);
  if (name && name !== s.playerName) { s = structuredClone(s); s.playerName = name; }

  const errs = validateCampaignState(s, def, chars);
  if (errs.length) throw new Error('読み込んだキャンペーン状態のつじつまが合わない: ' + errs.join(' / '));
  return { state: s, source, imported, deferred, notes, newerSaveFound: found.newer, sync: synced };
}

export interface SaveResult {
  /** キャンペーンのキーへ書けたか */
  saved: boolean;
  /** 書いた旧キー */
  legacyWritten: string[];
  /** 旧実装側の更新がまだ取り込まれていないので、上書きしなかった旧キー */
  legacySkipped: string[];
  notes: string[];
  /** 書いた後の、取り込み済みの識別値。次の saveCampaign へ渡す */
  sync: Record<string, string | null>;
}

/**
 * キャンペーン状態を書く。sync は、この状態が取り込み済みの旧キーの識別値(loadCampaign か前回の saveCampaign が返したもの)。旧キーにも、旧セーブと同じ形で書く。
 *   - つじつまの合わない状態は書かない(例外)。
 *   - 新しい版の保存データがある時は、キャンペーンのキーを上書きしない。
 *   - 旧キーが、sync の時点より後に旧実装側で更新されている時は、その旧キーを上書きしない(次に読む時に取り込まれる)。
 *   - sync を渡さなかった時は、保存済みの legacySync を使う。
 */
export function saveCampaign(store: KeyValueStore, state: CampaignState, sync?: Record<string, string | null>, opts: StoreOptions = {}): SaveResult {
  const def = opts.def ?? CAMPAIGNS.main, chars = opts.chars ?? CHARACTERS, chapters = opts.chapters ?? LEGACY_CHAPTERS;
  const errs = validateCampaignState(state, def, chars);
  if (errs.length) throw new Error('つじつまの合わないキャンペーン状態は保存しない: ' + errs.join(' / '));
  const found = readSave(store, chapters), prev = sync ?? (found.save ? found.sync : null);
  const legacySync: Record<string, string | null> = {};
  const result: SaveResult = { saved: false, legacyWritten: [], legacySkipped: [], notes: [], sync: legacySync };

  for (const L of chapters) {
    const now = legacyNow(store, L), nowHash = isObj(now) ? now.hash : null;
    if (prev && L.key in prev && isObj(now) && nowHash !== prev[L.key]) {
      // 旧実装側の更新が、まだこの状態に取り込まれていない。上書きせず、識別値も前のまま残す
      legacySync[L.key] = prev[L.key] ?? null;
      result.legacySkipped.push(L.key);
      continue;
    }
    const out = exportLegacy(state, def, L);
    if (out === null) { legacySync[L.key] = nowHash; continue; } // この章はまだ遊んでいない: 旧キーには触れない
    if (nowHash === legacyHash(out)) { legacySync[L.key] = nowHash; continue; } // 中身が同じなら書き直さない
    if (write(store, L.key, JSON.stringify(out))) { legacySync[L.key] = legacyHash(out); result.legacyWritten.push(L.key); }
    else { legacySync[L.key] = prev?.[L.key] ?? nowHash; result.notes.push(`旧キー ${L.key} へ書けなかった`); }
  }

  if (found.newer) { result.notes.push('新しい版の保存データがあるので、キャンペーンのキーは上書きしない'); return result; }
  const save: CampaignSave = { schema: SAVE_SCHEMA, state, legacySync, savedAt: (opts.now ?? (() => new Date().toISOString()))() };
  result.saved = write(store, CAMPAIGN_KEY, JSON.stringify(save));
  if (!result.saved) result.notes.push('キャンペーンのキーへ書けなかった');
  return result;
}

/** 保存先と「取り込み済みの識別値」をまとめて持つ、薄い入れ物 */
export class CampaignStore {
  private sync: Record<string, string | null> | undefined;
  constructor(private readonly store: KeyValueStore, private readonly opts: StoreOptions = {}) {}
  load(): LoadResult { const r = loadCampaign(this.store, this.opts); this.sync = r.sync; return r; }
  save(state: CampaignState): SaveResult { const r = saveCampaign(this.store, state, this.sync, this.opts); this.sync = r.sync; return r; }
}
