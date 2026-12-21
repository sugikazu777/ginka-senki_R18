import type {StageBgm} from '../s01/bgm';
import {playArtMovie, ramp} from './artMovie';
import './rally.css';

const movieUrl = new URL('../../assets/video/arts/lilia-rally.mp4', import.meta.url).href;
const chimeUrl = new URL('../../assets/audio/sfx/arts/rally-awaken.wav', import.meta.url).href;

export function playRally(actor: HTMLElement | null, bgm: StageBgm, muted: boolean) {
  return playArtMovie({
    id: 'rally', hero: 'リリア', title: ['銀花の', '号令'], movieUrl,
    lines: [
      {start: 1.49, end: 3.48, text: 'まだ、いける？'},
      {start: 8.76, end: 9.88, text: 'お願い！'},
    ],
    // Drama3 B: 銀花の 5.17–5.77s, 号令 6.06s. The sword flashes during the pause.
    call: 5.16, finish: 6.03, flash: 142 / 24, titleEnd: 7.45,
    gain(t) {
      const db = -5 * ramp(t, .98, .48) - 6 * ramp(t, 4.75, .47)
        + 8 * ramp(t, 6.62, .85) - 3 * ramp(t, 8.35, .36) + 6 * ramp(t, 9.45, .63);
      return 10 ** (db / 20);
    },
  }, actor, bgm, muted);
}

// The engine has already granted the action. Only light up the chosen ally.
export async function showRallyTarget(layer: HTMLElement, piece: HTMLElement, card: HTMLElement | null,
    name: string, muted: boolean) {
  const mark = document.createElement('div');
  mark.className = 'rally-bloom';
  mark.style.left = piece.style.left;
  mark.style.top = piece.style.top;
  const label = document.createElement('b');
  label.textContent = name + '　再行動';
  mark.append(label);
  for (let i = 0; i < 12; i++) {
    const petal = document.createElement('i');
    const theta = i * Math.PI / 6;
    const radius = i % 2 === 0 ? 2.1 : 1.56;
    petal.style.setProperty('--x', Math.cos(theta) * radius + 'em');
    petal.style.setProperty('--y', Math.sin(theta) * radius * .64 - .85 + 'em');
    petal.style.setProperty('--angle', i * 30 + 45 + 'deg');
    mark.append(petal);
  }
  layer.append(mark);
  if (!muted) {
    const sound = new Audio(chimeUrl);
    sound.volume = .75;
    void sound.play().catch(() => {});
  }
  card?.animate([{boxShadow:'0 0 0 2px #fff9d7, 0 0 26px #8de0ff'}, {boxShadow:'none'}], 1050);
  const shine = (piece.querySelector('.map-figure') ?? piece).animate([
    {filter:'brightness(1)'},
    {filter:'brightness(1.7) drop-shadow(0 0 12px #b7e8ff)', offset:.24},
    {filter:'brightness(1)'},
  ], 1100);
  try {
    await shine.finished.catch(() => {});
  } finally {
    mark.remove();
  }
}
