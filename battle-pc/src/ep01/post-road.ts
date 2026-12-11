/**
 * 第1話 戦闘後・帰宿(台本 v2)。本文は post-road.json、v1 の台本は post-road.v1.json に残してある。
 * 表示条件つきの行(when)は、戦闘で立ったフラグで切り替わる。曲は場面の頭で v1 と同じものを鳴らす。
 */
import { sceneEffects } from './adoptedAudio';
import rows from './post-road.json';
import type {Cue, SpatialScene} from '../adv/spatial/types';
import {buildBeats, type ScriptRow} from './scriptV2';
import {defaultRouteFlags, type RouteFlags} from './routeFlags';

const media = import.meta.glob('../../assets/events/{ep01-post-road,ep01-pre-road}/*', {
  eager: true, query: '?url', import: 'default',
}) as Record<string, string>;
const url = (dir: string, file: string) => media['../../assets/events/' + dir + '/' + file];
const bgm03 = 'BGM-03_Claude_20261205-1.mp3', bgm06 = 'BGM-06_Claude_20261205-1.mp3';

/** 場面の頭の曲。序場・帰り道・夕食は BGM-03、夜の玄関と夜の帳簿は BGM-06(v1 の同じ場面と同じ) */
const heads: Record<number, string> = {1: bgm03, 21: bgm03, 34: bgm03, 47: bgm06, 53: bgm06};

/**
 * 新規画像(NEW-07 帳簿、NEW-08 菓子缶)が届くまでの仮画像。第四場は夜の食堂の隅なので、
 * 直前の行(夜の玄関)ではなく、同じ食堂の背景を出す。ほかの新規画像の行は、直前の行の画像
 */
const diningAtNight = 'BG-02-No71_GPT_20261208-1.webp';
const provisional: Record<string, string> = {
  ...Object.fromEntries([53, 54, 55, 56, 57, 58, 59, 60].map(no => [no, diningAtNight])),
  // 爪痕の荷台(NEW-05)が届くまでは、荷馬車と従者が写っている絵で代える
  20: 'ST-09-No67_GPT_20261208-1.webp',
};

export function postRoadScene(flags: RouteFlags = defaultRouteFlags()): SpatialScene {
  const playerName = localStorage.getItem('ginka.playerName')?.trim() || '従者';
  const beats = buildBeats(rows as ScriptRow[], {
    prefix: 'post2-', flags, playerName, url, provisional,
    cues(row) {
      const track = heads[row.no as number], cues: Cue[] = [];
      if (track) cues.push({at: 0, action: {type: 'musicTrack', src: url('ep01-post-road', track)!}}, {at: 0, action: {type: 'bgm', level: 1}});
      return cues;
    },
  });
  return {title: '第1話　戦闘後・帰宿', background: beats[0].image!, music: url('ep01-post-road', bgm03), actors: [], beats, soundFiles: sceneEffects(rows)};
}
