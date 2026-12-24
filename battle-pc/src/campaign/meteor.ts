import type {StageBgm} from '../s01/bgm';
import {playArtMovie, ramp} from './artMovie';

const movieUrl = new URL('../../assets/video/arts/mina-meteor.mp4', import.meta.url).href;
const impactUrl = new URL('../../assets/audio/sfx/arts/meteor-impact.wav', import.meta.url).href;

// C案 (24 fps): draw → slow motion at frame 146 → release at 200 → flight at 202.
const release = 200 / 24;
const lines = [
  {start: 1.38, end: 2.84, text: '……逃がさないよ。'},
  {start: 9.55, end: 10.43, text: 'どう？'},
  {start: 10.47, end: 11.45, text: 'すごいでしょ！'},
];

// Follow the video clock, including buffering. The normal battle loop never stops.
export function meteorGain(t: number) {
  const db = -4 * ramp(t, 0, .18) - 7 * ramp(t, 5.74, .54)
    + 7 * ramp(t, release, .82) - 2.4 * ramp(t, 9.1, .21);
  return 10 ** (db / 20);
}

export async function playMeteor(archer: HTMLElement | null, bgm: StageBgm, muted: boolean) {
  const impact = muted ? undefined : new Audio(impactUrl);
  if (impact) impact.volume = .72;
  const played = await playArtMovie({
    id: 'meteor', hero: 'ミーナ', title: ['流星', '一閃'], movieUrl, lines,
    call: 6.24, finish: 7.67, flash: release, titleEnd: release + .22, gain: meteorGain,
  }, archer, bgm, muted);
  return {played, impact};
}
