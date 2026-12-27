import './reactions.css';

const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const sheets = import.meta.glob<string>(
  '../../assets/images/collections/tactical-battle/reaction-v1/*.webp',
  { eager: true, query: '?url', import: 'default' },
);
const textures = new Map<string, HTMLImageElement>();

// Request only the cast on this map. Never delay contact for a texture.
export function prepareReaction(id: string) {
  if (quiet.matches || textures.has(id)) return;
  const url = sheets['../../assets/images/collections/tactical-battle/reaction-v1/' + id + '.webp'];
  if (!url) return;
  const image = new Image();
  textures.set(id, image);
  image.onerror = () => textures.delete(id);
  image.src = url;
}

function strip(id: string, rows: number, cls: string) {
  const image = textures.get(id);
  if (quiet.matches || image?.naturalWidth !== 1792 || image.naturalHeight !== 224 * rows) return;
  const layer = document.createElement('span');
  layer.className = cls;
  layer.setAttribute('aria-hidden', 'true');
  layer.style.backgroundImage = 'url("' + image.src + '")';
  layer.style.backgroundSize = '800% ' + rows * 100 + '%';
  return layer;
}

// Dodge distance, lift and refracted light. Offsets apply to the artwork alone.
const responses: Record<string, [number, number, string]> = {
  lilia: [34, 8, '#adebff'], mina: [43, 24, '#ffdc84'], elis: [27, 7, '#87ffd6'],
  fiona: [19, 3, '#ffcd70'], rosa: [39, 10, '#ff878c'], serena: [36, 16, '#ca93ff'],
};
const directions = ['back-right','back-left','front-right','front-left'];

export function defend(figure: HTMLElement, id: string, hit: boolean, side: number) {
  const facing = directions.indexOf(figure.dataset.facing ?? 'back-right');
  const sheet = strip(id, 8, hit ? 'answer-pose brace' : 'answer-pose dodge');
  if (!sheet || facing < 0 || !responses[id]) return;
  const [distance, lift, tint] = responses[id];
  // Same 256px crop inside the 384px motion cell as the idle clips.
  sheet.style.left = (facing % 2 ? 88 : 48) / 384 * 100 + '%';
  sheet.style.backgroundPositionY = ((hit ? 0 : 4) + facing) * 100 / 7 + '%';
  figure.append(sheet);
  return {
    // Advance into the contact frame, then release back to the original stance.
    pose(windup: number, after: number) {
      const progress = after > 0 ? Math.min(1, (1 - after) * 1.35)
        : Math.max(0, (windup - (hit ? .38 : .28)) / (hit ? .62 : .72));
      sheet.style.backgroundPositionX = Math.round(progress * 7) * 100 / 7 + '%';
      if (hit) return;
      const travel = Math.sin(Math.PI * progress / 2);
      figure.style.translate = side * distance * travel + 'px ' + -lift * travel ** 2 + 'px';
      figure.style.filter = travel > .38
        ? 'drop-shadow(' + -side * (id === 'serena' ? 24 : 12) + 'px 4px 3px ' + tint + '88)' : '';
    },
    glints(c: CanvasRenderingContext2D, t: number) {
      if (t >= .72 || id === 'fiona' || id === 'mina') return;
      const magic = id === 'serena' || id === 'elis';
      if (!magic && !hit) return;
      c.save();
      c.fillStyle = '#fff';
      c.shadowColor = tint;
      c.shadowBlur = 5;
      c.globalAlpha = 1 - t / .72;
      for (let i = 0; i < 5; i++) {
        c.save();
        c.translate((hit ? -15 : 14) + (i - 2) * (7 + t * 19), (i % 2 ? 15 : -4) - t * (52 + 13 * i));
        c.rotate(magic ? i + t : (i - 2) * .43);
        c.fillRect(-.8, -5, 1.6, magic ? 10 : 14);
        if (magic) c.fillRect(-4, -.8, 8, 1.6);
        c.restore();
      }
      c.restore();
    },
    remove: () => sheet.remove(),
  };
}

const species: Record<string,string> = {
  bandit:'red', garda:'red', merc:'swift', vera:'swift', soldier:'black', helga:'black',
  mage:'moon', morgana:'moon', armor:'bear', ingrid:'bear', archer:'hawk',
};

// The first and last cells are rest poses. Reuse the lock-on and entrance clocks.
export function signal(node: HTMLElement, duration: number, right?: boolean, delay = 0) {
  const id = node.dataset.beast;
  const base = node.querySelector('img');
  if (!id || !base?.naturalWidth || node.querySelector('.beast-signal')) return;
  const clip = strip(id, 1, 'beast-signal');
  if (!clip) return;
  const size = 1024 / (id === 'archer' ? 672 : 816);
  clip.style.width = size * 100 + '%';
  clip.style.bottom = (base.naturalHeight / base.naturalWidth - size) * 50 + '%';
  clip.style.setProperty('--signal-time', duration + 'ms');
  clip.style.setProperty('--signal-delay', delay + 'ms');
  clip.classList.toggle('right', right ?? node.classList.contains('watch-right'));
  node.insertBefore(clip, node.querySelector('.map-hp'));
  const motion = clip.animate(
    Array.from({length:8}, (_, i) => ({backgroundPositionX: i * 100 / 7 + '%', easing:'steps(1,end)'})),
    {duration,delay},
  );
  const remove = () => clip.remove();
  motion.onfinish = motion.oncancel = remove;
  return () => { motion.cancel(); remove(); };
}

// During phase playback the engine may already be several actions ahead.
// Only visible neighbours react. The signal never persists as a new facing.
export function answerPack(world: HTMLElement, subject: HTMLElement, call: boolean) {
  const family = species[subject.dataset.beast ?? ''];
  if (quiet.matches || !family || family === 'hawk' || (!call && family === 'bear')) return;
  const x = parseFloat(subject.style.left), y = parseFloat(subject.style.top);
  const near = Array.from(world.querySelectorAll<HTMLElement>('.piece.enemy[data-beast]:not([hidden])'))
    .filter(n => n !== subject && species[n.dataset.beast!] === family)
    .map(n => ({n, distance: Math.hypot(parseFloat(n.style.left) - x, (parseFloat(n.style.top) - y) * 1.4)}))
    .filter(p => p.distance <= (call ? 450 : 290))
    .sort((a,b) => a.distance - b.distance);
  return near.slice(0,call ? 3 : 2).map(({n}, i) =>
    signal(n, call ? 590 : 260, parseFloat(n.style.left) < x, call ? 260 + i * 96 : i * 30));
}
