/**
 * 第1話リリアルートの台本(v2 形式)を、ADV の場面(Beat の列)へ変換する共通処理。
 * pre-road / post-road / lilia-light の3本が使う。本文・話者・行の順番は JSON のまま変えない。
 *
 * 行の形(scripts/*.v2.json):
 *   kind: title(場面タイトル) / line(台詞・地の文) / choice(選択肢。choices に A・B)
 *   speaker: 空文字は地の文。「従者」はプレイヤー名で表示。「青年」はそのまま(紹介状を渡すまで正体を伏せる)
 *   when: 表示条件(routeFlags.ts の evaluateWhen)。行ごとに、その行へ来た時点のフラグで判定する
 *   newAsset: 新規画像の予定地。届くまでは image の既存画像に「仮」を重ねる
 *   voice: 既存の音声ファイル。無い行(voiceTodo)は文字のみ
 */
import type { Beat, Cue } from '../adv/spatial/types';
import { evaluateWhen, type RouteFlags } from './routeFlags';

import { audioUrl } from './adoptedAudio';

export type ScriptRow = {
  no: number | string; kind: string; speaker: string; text: string;
  /** 新規画像の行(newAsset)は image / imageDir が null。届くまでは近い既存画像を出す */
  image: string | null; imageDir: string | null; imageRef?: string; newAsset?: string | null; when?: string;
  voice?: string | null; voiceMs?: number | null; voiceTodo?: boolean;
  music?: string; effect?: string; ambience?: string;
  choices?: { id: string; text: string }[]; setsFlag?: string;
};

// 新規画像(NEW-01 など)。assets/events/<場面>/ に「NEW-07.webp」「NEW-07_GPT_20261220-1.webp」のような名前で置くと、その行の画像が差し替わり、「仮」の表示が消える
const arrivals = import.meta.glob('../../assets/events/*/NEW-*.{webp,png,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export function arrivedAsset(dir: string, id: string): string | undefined {
  const prefix = `../../assets/events/${dir}/${id}`;
  const hit = Object.keys(arrivals).sort().reverse().find((path) => path.startsWith(prefix) && /^[._-]/.test(path.slice(prefix.length)));
  return hit ? arrivals[hit] : undefined;
}

export type BuildOptions = {
  /** Beat の id の接頭辞(v1 の id と重ならないもの) */
  prefix: string;
  /** imageDir とファイル名から URL を引く */
  url: (dir: string, file: string) => string | undefined;
  /** 表示条件の判定に使うフラグ(選択肢で書き換わるので、同じオブジェクトを渡し続ける) */
  flags: RouteFlags;
  playerName: string;
  /** 行ごとの演出(場面の頭の曲・環境音など) */
  cues?: (row: ScriptRow) => Cue[];
  /** 話者をステージ上の人物として扱う場面は true(pre-road)。立ち絵の無い場面は false */
  speakerAsActor?: boolean;
  /** 選択肢を選んだ時 */
  onChoice?: (flag: string, value: string) => void;
  /** 新規画像が届くまでの仮画像を、行番号ごとに指定する(省いた行は、直前の行の画像) */
  provisional?: Record<string, string>;
};

/** 新規画像の行に出す仮画像。指定が無ければ直前の行の画像(場面の最初の行なら、次に画像のある行) */
function standIn(rows: readonly ScriptRow[], index: number, picked?: string): { dir: string; file: string } {
  const near = [...rows.slice(0, index).reverse(), ...rows.slice(index + 1)].find((r) => r.image && r.imageDir);
  if (!near) throw new Error('台本に既存画像の行がない');
  return { dir: near.imageDir!, file: picked ?? near.image! };
}

export function buildBeats(rows: readonly ScriptRow[], o: BuildOptions): Beat[] {
  let location = '';
  return rows.map((row, index): Beat => {
    const title = row.kind === 'title', choice = row.kind === 'choice';
    if (title) location = row.text;
    const shown = row.image && row.imageDir ? { dir: row.imageDir, file: row.image } : standIn(rows, index, o.provisional?.[String(row.no)]);
    const arrived = row.newAsset ? arrivedAsset(shown.dir, row.newAsset) : undefined;
    const image = arrived ?? o.url(shown.dir, shown.file);
    if (!image) throw new Error(`台本 ${o.prefix}${row.no}: 画像 ${shown.dir}/${shown.file} がない`);
    const name = row.speaker === '従者' ? o.playerName : row.speaker;
    const voice = row.voice && row.voiceMs ? (audioUrl(row.voice) ?? o.url(shown.dir, row.voice)) : undefined;
    if (row.voice && !voice) throw new Error(`台本 ${o.prefix}${row.no}: 音声 ${shown.dir}/${row.voice} がない`);
    const actions = o.cues?.(row) ?? [];
    if (row.music) actions.push({ at: 0, action: { type: 'musicTrack', src: audioUrl(row.music) } },
      { at: 0, action: { type: 'bgm', level: 1 } });
    if (row.ambience) actions.push({ at: 0, action: { type: 'ambience', sound: row.ambience.replace(/\.wav$/, '') } });
    if (row.effect) actions.push({ at: 0, action: { type: 'sound', value: row.effect.replace(/\.wav$/, '') } });
    const text = choice ? '' : row.text;
    return {
      id: o.prefix + row.no, group: index + 1, image, location: location || undefined, text,
      speakerName: name, speaker: o.speakerAsActor ? row.speaker : row.speaker || undefined,
      voice: voice ? { src: voice, durationMs: row.voiceMs! } : undefined,
      timedCut: title,
      duration: title ? 2300 : Math.max(1600, text.length * 85, (row.voiceMs ?? 0) + 450),
      provisional: !!row.newAsset && !arrived,
      skip: row.when ? () => !evaluateWhen(row.when, o.flags) : undefined,
      choices: choice ? row.choices!.map((c) => ({ text: c.text, onPick: () => o.onChoice?.(row.setsFlag ?? 'choice', c.id) })) : undefined,
      actions,
    };
  });
}
