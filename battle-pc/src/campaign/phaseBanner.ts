import type { Side } from '../engine/battle/api';
import type { Sound } from './combatSound';
import './phaseBanner.css';
import moonUrl from './phase-moon.svg?url';

// Rasterize the metallic gradients once, before the first enemy handoff.
// Keep the SVG background as fallback if the image isn't ready yet.
const moon = new Image();
let crest = '';
moon.onload = () => {
  const surface = document.createElement('canvas');
  surface.width = 500;
  surface.height = 330;
  const brush = surface.getContext('2d',{willReadFrequently:true});
  if (!brush) return;
  brush.drawImage(moon,0,0,surface.width,surface.height);
  crest = surface.toDataURL();
};
moon.src = moonUrl;

// Reuse the same tapered edge on all six streaks, animating just the reveal.
function clawTexture() {
  const edge = document.createElement('canvas');
  edge.width = 36;
  edge.height = 570;
  const c = edge.getContext('2d',{willReadFrequently:true});
  if (!c) return 'none';
  const shine = c.createLinearGradient(0,0,36,0);
  shine.addColorStop(0,'#ff6340');
  shine.addColorStop(.48,'#fff2c2');
  shine.addColorStop(.6,'#ff9160');
  shine.addColorStop(1,'#8a0716');
  c.fillStyle = shine;
  c.moveTo(34,0);
  c.lineTo(36,342);
  c.lineTo(0,570);
  c.lineTo(12,279);
  c.fill();
  return 'url('+edge.toDataURL()+')';
}
const claw = clawTexture();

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
  if (side==='enemy') banner.style.setProperty('--phase-claw',claw);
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
  if (side==='enemy' && crest) banner.querySelector<HTMLElement>('.phase-crest')!.style.backgroundImage='url('+crest+')';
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
