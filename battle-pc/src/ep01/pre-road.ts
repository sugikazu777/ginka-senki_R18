/**
 * 第1話 戦闘前・街道(台本 v2)。本文は pre-road.json、v1 の台本は pre-road.v1.json に残してある。
 * 曲と環境音は場面の頭で切り替え、動画の音声は使わず台本の音声と効果音を鳴らす。
 */
import { sceneEffects } from './adoptedAudio';
import rows from './pre-road.json';
import type {Cue, SpatialScene} from '../adv/spatial/types';
import {buildBeats, type ScriptRow} from './scriptV2';
import {defaultRouteFlags, type RouteFlags} from './routeFlags';

const files = import.meta.glob('../../assets/events/ep01-pre-road/*', {
  eager: true, query: '?url', import: 'default',
}) as Record<string, string>;
const url = (name: string) => files['../../assets/events/ep01-pre-road/' + name];
const music = (id: string) => url('BGM-' + id + '_Claude_20261204-1.mp3');
const ambience = ['SE-21', 'SE-22', 'SE-30', 'SE-43'];

/** 場面の頭の演出。第一場=朝の食堂、第二場=街道、第三場=屋根の上の弓使い、第四場=軒下の影 */
const heads: Record<number, {music?: string; ambience?: string | null}> = {
  1: {music: '01', ambience: 'SE-21'},
  2: {ambience: 'SE-22'},
  12: {ambience: 'SE-30'},
  16: {music: '04', ambience: null},
  31: {music: '10', ambience: 'SE-43'},
};

export function preRoadScene(flags: RouteFlags = defaultRouteFlags()): SpatialScene {
  const playerName = localStorage.getItem('ginka.playerName')?.trim() || '従者';
  const beats = buildBeats(rows as ScriptRow[], {
    prefix: 'road2-', flags, playerName, speakerAsActor: true,
    url: (_dir, file) => url(file),
    cues(row) {
      const head = heads[row.no as number], cues: Cue[] = [];
      if (!head) return cues;
      if (head.music) cues.push({at: 0, action: {type: 'musicTrack', src: music(head.music)}}, {at: 0, action: {type: 'bgm', level: 1}});
      if (head.ambience !== undefined) cues.push({at: 0, action: {type: 'ambience', sound: head.ambience ?? undefined}});
      return cues;
    },
  });
  // 薪小屋の動画は台本の行ごとに分割。手動送りでも台詞を追い越さず、終了後は最終フレームを保つ。
  rows.forEach((row, i) => {
    if (!row.video || !row.videoMs) return;
    const src = url(row.video);
    if (!src) throw new Error(`街道 No.${row.no}: 動画 ${row.video} がありません`);
    const beat = beats[i];
    beat.clip = {src};
    beat.duration = Math.max(beat.duration, row.videoMs);
  });
  // 「――参ります！」の直後に刃が動き、約1.2秒で光る。抜剣音の立ち上がりを合わせる。
  const last = beats[beats.length - 1];
  const draw = last.actions.find(cue => cue.action.type === 'sound');
  if (draw) draw.at = 800;
  last.actions.push({at: last.duration - 500, action: {type: 'fade', opacity: 1, duration: 500}});
  return {title: '第1話　戦闘前・街道', background: beats[0].image!, music: music('01'), actors: [], beats,
    soundFiles: {...sceneEffects(rows), ...Object.fromEntries(ambience.map(id => [id, url(id + '_Claude_20261210-1.wav')]))}};
}
