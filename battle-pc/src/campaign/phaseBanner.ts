import type { Side } from '../engine/battle/api';
import './phaseBanner.css';

export const phaseLabel = (side: Side) => side === 'enemy' ? '敵フェーズ' : '味方フェーズ';

export async function showPhaseBanner(field: HTMLElement, side: Side, round: number) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const banner = document.createElement('div');
  banner.className = 'phase-banner';
  banner.dataset.side = side;
  // The persistent round indicator announces the same handoff.
  banner.setAttribute('aria-hidden', 'true');
  if (field.querySelector('.battle-bubble')) banner.classList.add('above-dialogue');
  banner.innerHTML = `
    <div class="phase-ribbon"></div>
    <div class="phase-crest"></div>
    <strong>${phaseLabel(side)}</strong>
    <small>TURN ${String(round).padStart(2, '0')}</small>
  `;
  field.append(banner);
  try {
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
