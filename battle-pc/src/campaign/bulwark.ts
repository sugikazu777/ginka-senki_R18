import type {StageBgm} from '../s01/bgm';
import {playArtMovie, ramp} from './artMovie';
import {CELL_X, CELL_Y} from '../s01/projection';
import {feet} from './combatFx';
import './bulwark.css';

const movieUrl = new URL('../../assets/video/arts/fiona-bulwark.mp4', import.meta.url).href;
const guardUrl = new URL('../../assets/audio/sfx/arts/bulwark-guard.wav', import.meta.url).href;

export function playBulwark(actor: HTMLElement | null, bgm: StageBgm, muted: boolean) {
  return playArtMovie({
    id: 'bulwark', hero: 'フィオナ', title: ['不落の', '白百合'], movieUrl,
    lines: [
      {start: 1.45, end: 2.25, text: '大丈夫！'},
      {start: 2.45, end: 3.87, text: '私の後ろにいてね！'},
      {start: 9.41, end: 10, text: 'ね？'},
    ],
    // Shield meets the ground at frame 105. Reveal 白百合 as the petals unfurl.
    call: 5.32, finish: 5.99, flash: 105 / 24, titleEnd: 7.54,
    gain(t) {
      const db = -6 * ramp(t, .72, .60) - 5 * ramp(t, 3.91, .40)
        + 8 * ramp(t, 6.68, .84) - 4 * ramp(t, 7.85, .40) + 7 * ramp(t, 9.72, .28);
      return 10 ** (db / 20);
    },
  }, actor, bgm, muted);
}

export async function fadeBulwark(world: HTMLElement, reduced: boolean) {
  const auras = Array.from(world.querySelectorAll<HTMLElement>('.bulwark-aura'));
  const motes: HTMLElement[] = [];
  const flights: Animation[] = [];
  for (const aura of auras) {
    const badge = aura.parentElement?.querySelector<HTMLElement>('.map-hp');
    if (reduced || !badge?.getClientRects().length) continue;
    aura.classList.add('dissolving');
    // Start in the actual HP badge so the light follows displaced labels at low zoom.
    for (let i = 0; i < 10; i++) {
      const mote = document.createElement('span');
      mote.className = 'bulwark-mote';
      mote.setAttribute('aria-hidden', 'true');
      badge.append(mote);
      motes.push(mote);
      const x = Math.sin(i * 2.4) * (14 + 3 * i);
      const y = 24 + (i * 19) % 39;
      flights.push(mote.animate([
        {transform: 'scale(.35)', opacity: 0},
        {transform: `translate(${x*.38}px, -10px) scale(1)`, opacity: 1, offset: .28},
        {transform: `translate(${x}px, -${y}px) scale(.15)`, opacity: 0},
      ], {delay: i * 12, duration: 440, easing: 'ease-out', fill: 'both'}));
    }
  }
  await Promise.allSettled(flights.map(flight => flight.finished));
  motes.forEach(mote => mote.remove());
  auras.forEach(aura => aura.remove());
}

export async function showBulwark(layer: HTMLElement, actor: HTMLElement, guarded: HTMLElement[], muted: boolean) {
  const auras = [actor, ...guarded].flatMap(unit => Array.from(unit.querySelectorAll('.bulwark-aura')));
  auras.forEach(aura => aura.classList.add('forming'));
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
  const dome = mark(actor, 'bulwark-dome');
  // In the projected grid the nearest tiles are at (±CELL_X, ±CELL_Y).
  // Centre a pair between their feet. For a group, keep the rim inside the second ring.
  const origin = feet(actor);
  const other = guarded.length === 1 ? feet(guarded[0]) : origin;
  const radius = !guarded.length ? .88 : guarded.length === 1 ? 1.32 : 1.82;
  const rx = radius * CELL_X, ry = radius * CELL_Y;
  const cap = 158 + (guarded.length ? ry * .72 : 0);
  dome.style.left = (origin.x + other.x) / 2 + 'px';
  dome.style.top = (origin.y + other.y) / 2 + 'px';
  dome.style.setProperty('--radius-x', rx + 'px');
  dome.style.setProperty('--radius-y', ry + 'px');
  dome.style.setProperty('--cap', cap + 'px');
  for (let i = 0; i < 14; i++) {
    const petal = document.createElement('i');
    const angle = 2 * Math.PI * i / 14;
    petal.style.setProperty('--x', (rx + 12) * Math.cos(angle) + 'px');
    petal.style.setProperty('--y', (ry - cap + (cap + ry) * Math.sin(angle)) / 2 + 'px');
    petal.style.setProperty('--turn', i * 67 + 'deg');
    dome.append(petal);
  }
  for (const ally of guarded) {
    mark(ally, 'bulwark-ward').innerHTML = `
      <svg viewBox="0 0 64 72" aria-hidden="true">
        <path d="M32 3 Q45 12 60 12 Q60 52 32 68 Q4 52 4 12 Q19 12 32 3Z"
          fill="#193b72" stroke="#ffe69c" stroke-width="3"/>
        <path d="M32 13 Q22 24 31 39 Q23 22 13 29 Q11 37 23 40 Q18 30 29 42
          L22 42 L22 45 L30 45 L27 51 L32 57 L37 51 L34 45 L42 45 L42 42 L35 42
          Q46 30 41 40 Q53 37 51 29 Q41 22 33 39 Q42 24 32 13Z" fill="#fffbe3"/>
      </svg>`;
  }
  layer.append(burst);
  if (!muted) {
    const sound = new Audio(guardUrl);
    sound.volume = .68;
    void sound.play().catch(() => {});
  }
  const light = (actor.querySelector('.map-figure') ?? actor).animate([
    {filter:'brightness(1)'},
    {filter:'brightness(1.65) drop-shadow(0 0 12px #b8edff)', offset:.22},
    {filter:'brightness(1)'},
  ], 1450);
  try {
    await light.finished.catch(() => {});
  } finally {
    burst.remove();
    auras.forEach(aura => aura.classList.remove('forming'));
  }
}
