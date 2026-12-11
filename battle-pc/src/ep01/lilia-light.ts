/**
 * 第1話 リリアライト・装備手入れ室(翌朝)(台本 v2)。本文は lilia-light.json、v1 の台本は lilia-light.v1.json に残してある。
 * 選択肢は A・B のどちらも選べる。選んだ値は choice フラグとして保存し、A1〜A4 / B1〜B12 のどちらかが流れる。
 */
import { sceneEffects } from './adoptedAudio';
import rows from './lilia-light.json';
import { SpatialPlayer } from '../adv/spatial/player';
import type { Cue } from '../adv/spatial/types';
import { buildBeats, type ScriptRow } from './scriptV2';
import { flagOverride, normalizeRouteFlags, type RouteFlags } from './routeFlags';
import { load, store } from './progress';
import '../adv/returnMenu.css';
import './style.css';

import bgm03 from '../../assets/events/ep01-post-road/BGM-03_Claude_20261205-1.mp3?url';
const effects = import.meta.glob<string>('../../assets/events/ep01-lilia-light/SE-*_Claude_20261210-*.wav', {
  eager: true, query: '?url', import: 'default',
});
const soundFiles = Object.fromEntries(Object.entries(effects).map(([path, url]) =>
  [path.split('/').pop()!.split('_')[0], url]));
const files = import.meta.glob('../../assets/events/ep01-lilia-light/*.{webp,wav}', {
  eager: true, query: '?url', import: 'default',
}) as Record<string, string>;

export type LiliaLightOptions = {
  /** 表示条件に使うフラグ。選択肢を選ぶと choice が書き換わる */
  flags: RouteFlags;
  /** choice を保存する */
  save: () => void;
};
/** 呼び出し側が進行データを持っていない時(プレビューなど)は、保存データを直接読み書きする */
function standalone(): LiliaLightOptions {
  const flags = flagOverride(location.search) ?? normalizeRouteFlags(load()?.routeFlags);
  return {
    flags,
    save() {
      const s = load();
      if (!s) return;
      s.routeFlags = { ...normalizeRouteFlags(s.routeFlags), choice: flags.choice };
      store(s);
    },
  };
}

/**
 * 画像の差し替え(docs/ep01-lilia-v2/image-map.csv で「専用画像なし」とある12行を目視で確認した結果)。
 * 行11(従者の台詞): 指定の No11 は、従者の手がリリアの肩の留め具に触れている絵。リリアが留め具を頼むのは行14なので、
 * 頼まれる前に手が伸びて見える。前後の行10・12と同じ No13(手の写らない同じ構図)にする
 */
const swapped: Record<string, string> = { 11: 'ST-01_EX-02-No13_GPT_20261208-3.webp' };
/**
 * 新規画像 NEW-09(蜂蜜菓子を割る手)が届くまでの仮画像。B9・B10 の直前の行(B8)は手当て中の絵なので、
 * 「肩当てを着け直すと」に近い、手当てのあとに両手で物を差し出している絵を出す。行4は直前の行の画像
 */
const provisional: Record<string, string> = { B9: 'ST-03_EX-13-No66_GPT_20261208-3.webp', B10: 'ST-03_EX-13-No66_GPT_20261208-3.webp' };

export async function playLiliaLight(options: LiliaLightOptions = standalone()): Promise<boolean> {
  const { flags, save } = options;
  const playerName = localStorage.getItem('ginka.playerName')?.trim() || '従者';
  const script = (rows as ScriptRow[]).map(row => swapped[row.no] ? { ...row, image: swapped[row.no] } : row);
  const beats = buildBeats(script, {
    prefix: 'light2-', flags, playerName, provisional,
    url: (dir, file) => files['../../assets/events/' + dir + '/' + file],
    cues(row) {
      const cues: Cue[] = [];
      // 場面の頭: v1 と同じ曲と、手入れ室の環境音
      if (row.no === 1) cues.push({ at: 0, action: { type: 'bgm', level: 0.85 } }, { at: 0, action: { type: 'ambience', sound: 'SE-105' } });
      if (row.no === 20) cues.push({ at: 0, action: { type: 'bgm', level: 0 } });
      return cues;
    },
    onChoice(flag, value) {
      if (flag !== 'choice' || (value !== 'A' && value !== 'B')) return;
      flags.choice = value;
      save();
    },
  });
  return new Promise(resolve => {
    const player = new SpatialPlayer({
      title: '第1話　リリアライト · 装備手入れ室', background: beats[0].image!, actors: [], beats, music: bgm03, soundFiles: {...soundFiles, ...sceneEffects(rows)},
    }, { onClose: () => resolve(false), onEnd: () => resolve(true), onContinue: () => resolve(true) });
    player.root.classList.add('episode-one', 'pre-road');
    player.root.querySelector('.spatial-loading')!.textContent = '装備手入れ室を読み込み中…';
  });
}
