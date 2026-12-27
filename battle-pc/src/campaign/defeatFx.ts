import { timeline } from '../s01/motion';
import { mapSpriteHeight } from '../s01/detailTextures';
import { effectSurface, feet } from './combatFx';
import kneelingUrl from '../../assets/images/collections/tactical-battle/kneeling.webp?url';

const kneeling = new Image();
kneeling.src = kneelingUrl;
// Each 296 x 256 cell has its ground contact at (148, 238).
const poses = ['lilia', 'mina', 'elis', 'fiona', 'rosa', 'serena'];
const clamp = (t: number) => Math.max(0, Math.min(1, t));
type Brush = CanvasRenderingContext2D;
const center = 160, ground = 252;

// Sample only opaque parts of the actual enemy, including flying units.
// Progress and particle positions never consume the battle's random numbers.
function scatter(c: Brush, image: HTMLImageElement, width: number) {
  const scale = width / Math.max(image.naturalWidth, image.naturalHeight);
  const w = Math.round(image.naturalWidth * scale), h = Math.round(image.naturalHeight * scale);
  const left = -Math.round(w / 2);
  c.drawImage(image, left, -h, w, h);
  const alpha = c.getImageData(center + left, ground - h, w, h).data;
  const sparks: { x: number; y: number; seed: number }[] = [];
  for (let y = 2; y < h; y += 6) {
    for (let x = 2; x < w; x += 6) {
      if (alpha[(y * w + x) * 4 + 3] < 128) continue;
      const seed = (x * 43 + y * 71 + x * y) % 101;
      sparks.push({ x: left + x, y: y - h, seed });
    }
  }
  return (t: number) => {
    // An irregular silver edge travels from the paws to the crown.
    const edge = 12 - (h + 28) * clamp(t / .65);
    c.save();
    c.beginPath();
    c.moveTo(left, -h - 20);
    for (let x = left; x <= left + w + 3; x += 3)
      c.lineTo(x, edge + 5 * Math.sin(x * .14) + 3 * Math.sin(x * .39));
    c.lineTo(left + w, -h - 20);
    c.clip();
    c.drawImage(image, left, -h, w, h);
    c.globalCompositeOperation = 'source-atop';
    const light = c.createLinearGradient(0, edge - 55, 0, edge);
    light.addColorStop(0, '#78dbff18');
    light.addColorStop(.72, '#b0f4ffdd');
    light.addColorStop(1, '#fffde8');
    c.fillStyle = light;
    c.fillRect(left, -h, w, h);
    c.restore();
    c.save();
    c.shadowColor = '#65dfff';
    c.shadowBlur = 6;
    for (const s of sparks) {
      const age = (t + s.y / h * .55) / (.34 + s.seed * .001);
      if (age < 0 || age >= 1) continue;
      const x = s.x + (s.seed - 50) * age + 10 * Math.sin(age * 5 + s.seed);
      const y = s.y - (42 + s.seed * .72) * age;
      const size = (1 - age * age) * (1.6 + s.seed % 3);
      c.globalAlpha = Math.sin(Math.PI * age);
      c.fillStyle = s.seed % 5 === 0 ? '#ffda86' : s.seed % 2 ? '#81eaff' : '#fff';
      c.fillRect(x - size / 2, y - size / 2, size, size);
      if (s.seed % 7 === 0) {
        c.fillRect(x - 2 * size, y, 4 * size, 1);
        c.fillRect(x, y - 3 * size, 1, 6 * size);
      }
    }
    c.restore();
  };
}

function fall(c: Brush, node: HTMLElement, id: string) {
  const index = poses.indexOf(id);
  const scale = mapSpriteHeight(id) / 368;
  return (t: number) => {
    const drop = clamp(t / .22);
    const settle = clamp((t - .16) / .18);
    const fade = clamp((t - .67) / .33);
    node.style.translate = '0 ' + 24 * drop ** 2 + 'px';
    node.style.opacity = String(1 - clamp((t - .10) / .12));
    if (t < .10) return;
    c.save();
    // A low pulse on the tile marks the knee touching down.
    c.globalAlpha = Math.sin(settle * Math.PI / 2) * (1 - fade);
    c.fillStyle = '#17122680';
    c.beginPath();
    c.ellipse(0, -3, 51, 12, 0, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = clamp((t - .10) / .12) * (1 - fade);
    c.filter = 'grayscale(' + clamp(t * 1.7) + ') brightness(' + (1.15 - .8 * t) + ')';
    c.drawImage(kneeling, (index % 3) * 296, Math.floor(index / 3) * 256, 296, 256,
      -148 * scale, -238 * scale - 13 * (1 - settle) ** 2, 296 * scale, 256 * scale);
    c.restore();
    const pulse = clamp((t - .28) / .52);
    c.save();
    c.globalAlpha = Math.sin(Math.PI * pulse);
    c.strokeStyle = '#ffe5a6';
    c.shadowColor = '#ffd977';
    c.shadowBlur = 6;
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(0, -2, 27 + 54 * pulse, 8 + 13 * pulse, 0, 0, Math.PI);
    c.stroke();
    c.restore();
  };
}

export async function playDefeat(world: HTMLElement, node: HTMLElement, allyId?: string) {
  const fx = document.createElement('canvas');
  fx.className = 'combat-fx';
  fx.dataset.effect = allyId ? 'kneel' : 'scatter';
  fx.width = 320;
  fx.height = 288;
  const p = feet(node);
  fx.style.left = p.x - center + 'px';
  fx.style.top = p.y - ground + 'px';
  const c = fx.getContext('2d', effectSurface);
  if (!c) return;
  c.translate(center, ground);
  let draw: (t: number) => void;
  if (allyId) {
    if (!poses.includes(allyId) || !kneeling.naturalWidth) return;
    draw = fall(c, node, allyId);
  } else {
    const image = node.querySelector('img');
    if (!image?.naturalWidth) return;
    try {
      draw = scatter(c, image, node.offsetWidth);
    } catch (error) {
      // A host that disallows canvas pixel reads must still finish the turn.
      if (error instanceof DOMException && error.name === 'SecurityError') return;
      throw error;
    }
    node.hidden = true;
  }
  world.append(fx);
  try {
    await timeline(allyId ? 760 : 680, () => 1, t => {
      c.clearRect(-center, -ground, fx.width, fx.height);
      draw(t);
    });
  } finally {
    fx.remove();
  }
}
