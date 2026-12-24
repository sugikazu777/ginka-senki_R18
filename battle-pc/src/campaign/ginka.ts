import type {StageBgm} from '../s01/bgm';
import {playArtMovie, ramp} from './artMovie';
import './ginka.css';

// 銀花流星 C. tools/battle/ginka_lily.py composites at 48 fps on the original A timeline.
const movieUrl = new URL('../../assets/video/arts/ginka-meteor.mp4', import.meta.url).href;

export function playGinka(actor: HTMLElement | null, bgm: StageBgm, muted: boolean) {
  return playArtMovie({
    id: 'ginka', duo: true, hero: 'リリア ＆ ミーナ', title: ['銀花', '流星'], movieUrl,
    lines: [
      {start: .05, end: 1.52, text: 'リリア、いつもの！'},
      {start: 1.57, end: 2.19, text: 'うん！'},
      {start: 6.69, end: 8.04, text: 'さすが、ミーナ！'},
      {start: 8.92, end: 9.98, text: 'えへへっ'},
    ],
    // Even a lethal arrow gets the full exchange. Battle events still decide the actual strikes.
    call: 4.32, finish: 5.08, flash: 5.47, titleEnd: 5.85,
    gain: t => .42 + .24 * ramp(t, 1.88, .48) - .34 * ramp(t, 3.94, .4)
      + .15 * ramp(t, 5.86, .64) + .53 * ramp(t, 9.71, .29),
  }, actor, bgm, muted);
}
