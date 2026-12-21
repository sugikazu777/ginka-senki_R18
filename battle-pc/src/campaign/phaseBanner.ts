import type { Side } from '../engine/battle/api';
import type { Sound } from './combatSound';
import './phaseBanner.css';

export const phaseLabel = (side: Side) => side === 'enemy' ? '敵フェーズ' : '味方フェーズ';

// Silver petals drift across the ally standard. Opposing slashes cut into the enemy standard.
function phaseAccents(side: Side) {
  if (side === 'enemy') {
    return '<div class="phase-claws"><i></i><i></i><i></i></div>';
  }
  return Array.from({length: 14}, (_, i) =>
    `<i class="phase-petal" style="left:${(i < 7 ? 7 : 68) + (i % 7) * 4}%;top:${(i * 37) % 106}%;--drift:${i % 2 ? -1 : 1};--delay:${(i * 79) % 220}ms;--angle:${i * 59}deg"></i>`
  ).join('');
}

export async function showPhaseBanner(field: HTMLElement, side: Side, round: number, playSound: Sound) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Enemy planning can occupy most of a frame. Start both clocks on a fresh frame.
  await new Promise(requestAnimationFrame);
  const banner = document.createElement('div');
  banner.className = 'phase-banner';
  banner.dataset.side = side;
  // The persistent round indicator announces the same handoff.
  banner.setAttribute('aria-hidden', 'true');
  if (field.querySelector('.battle-bubble')) banner.classList.add('above-dialogue');
  banner.innerHTML = `
    <div class="phase-ribbon"></div>
    ${phaseAccents(side)}
    <div class="phase-crest"></div>
    <strong>${phaseLabel(side)}</strong>
    <small>TURN ${String(round).padStart(2, '0')}</small>
  `;
  field.append(banner);
  try {
    playSound(side === 'enemy' ? 'phaseEnemy' : 'phaseAlly', 1, .82);
    // Wait for the handoff before the first move, regardless of map zoom.
    await banner.animate([
      { opacity: 0 },
      { opacity: 1, offset: .13 },
      { opacity: 1, offset: .76 },
      { opacity: 0 },
    ], 900).finished;
  } finally {
    banner.remove();
  }
}
