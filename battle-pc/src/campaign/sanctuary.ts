import type {StageBgm} from '../s01/bgm';
import {playArtMovie, ramp} from './artMovie';
import {CELL_X, CELL_Y} from '../s01/projection';
import {AREA2} from '../engine/arts2';
import './sanctuary.css';

const movieUrl = new URL('../../assets/video/arts/eris-sanctuary.mp4', import.meta.url).href;
const chimeUrl = new URL('../../assets/audio/sfx/arts/sanctuary-bloom.wav', import.meta.url).href;

export function playSanctuary(actor: HTMLElement | null, bgm: StageBgm, muted: boolean) {
  return playArtMovie({
    id: 'sanctuary', hero: 'エリス', title: ['聖域の', '祈り'], movieUrl,
    lines: [
      {start: .89, end: 1.64, text: 'ルル……'},
      {start: 1.73, end: 2.50, text: 'お願い！'},
      {start: 8.83, end: 9.98, text: 'よかった……'},
    ],
    call: 3.5, finish: 4.39, flash: 97 / 24, titleEnd: 6.23,
    gain(t) {
      const db = -7 * ramp(t, .28, .5) - 5 * ramp(t, 3, .5)
        + 9 * ramp(t, 4.85, 1.2) - 6 * ramp(t, 6.92, .53) + 9 * ramp(t, 9.62, .46);
      return 10 ** (db / 20);
    },
  }, actor, bgm, muted);
}

export async function showSanctuary(layer: HTMLElement, actor: HTMLElement, targets: HTMLElement[], muted: boolean) {
  const burst = document.createElement('div');
  const mark = (piece: HTMLElement, className: string) => {
    const el = document.createElement('div');
    el.className = className;
    el.dataset.uid = piece.dataset.unit;
    el.style.left = piece.style.left;
    el.style.top = piece.style.top;
    burst.append(el);
    return el;
  };
  const ring = mark(actor, 'sanctuary-ring');
  const diameter = 2 * (AREA2 + .45);
  ring.style.width = diameter * CELL_X + 'px';
  ring.style.height = diameter * CELL_Y + 'px';
  for (const target of targets) {
    const bloom = mark(target, 'sanctuary-bloom');
    for (let i = 0; i < 9; i++) {
      const mote = document.createElement('i');
      mote.style.left = Math.sin(i * 2.4) * 45 + 'px';
      mote.style.setProperty('--rise', -105 - (i * 29 % 69) + 'px');
      mote.style.animationDelay = 300 + i * 36 + 'ms';
      bloom.append(mote);
    }
    target.querySelector('.map-figure')?.animate([
      {filter:'brightness(1)'},
      {filter:'brightness(1.48) drop-shadow(0 0 10px #ffef9d)', offset:.26},
      {filter:'brightness(1)'},
    ], {duration: 930, delay: 335});
  }
  layer.append(burst);
  if (!muted) {
    const sound = new Audio(chimeUrl);
    sound.volume = .6;
    void sound.play().catch(() => {});
  }
  const wave = ring.animate([
    {opacity:0, transform:'scale(.1)'},
    {opacity:1, transform:'scale(1)', offset:.3},
    {opacity:.86, transform:'scale(1.035)', offset:.62},
    {opacity:0, transform:'scale(1.13)'},
  ], {duration: 1520, easing:'linear'});
  try {
    await wave.finished.catch(() => {});
  } finally {
    burst.remove();
  }
}
