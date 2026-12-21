import type {StageBgm} from '../s01/bgm';
import {playArtMovie, ramp} from './artMovie';

const movieUrl = new URL('../../assets/video/arts/mina-meteor.mp4', import.meta.url).href;
const impactUrl = new URL('../../assets/audio/sfx/arts/meteor-impact.wav', import.meta.url).href;

// Drama3 A: 流星 3.79s, 一閃 5.20s, arrow release on frame 140 (24 fps).
const release = 140 / 24;
const lines = [
  {start: .21, end: 1.93, text: 'ちょっと、見ててね！'},
  {start: 8.15, end: 10.02, text: 'どう？　すごいでしょ！'},
];

// Follow the video clock, including buffering. The normal battle loop never stops.
export function meteorGain(t: number) {
  const db = -4 * ramp(t, 0, .18) - 7 * ramp(t, 3.24, .54)
    + 7 * ramp(t, release, .82) + 4 * ramp(t, 9.87, .21);
  return 10 ** (db / 20);
}

export async function playMeteor(archer: HTMLElement | null, bgm: StageBgm, muted: boolean) {
  const impact = muted ? undefined : new Audio(impactUrl);
  if (impact) impact.volume = .72;
  const played = await playArtMovie({
    id: 'meteor', hero: 'ミーナ', title: ['流星', '一閃'], movieUrl, lines,
    call: 3.74, finish: 5.17, flash: release, titleEnd: release + .22, gain: meteorGain,
  }, archer, bgm, muted);
  return {played, impact};
}
