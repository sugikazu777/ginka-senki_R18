// One 16-frame descent per direction. Once braced, only replay the breath
// and settling cloth. The complete motion runs backwards under healing light.
const sheets = import.meta.glob<string>(
  '../../assets/images/collections/tactical-battle/wounded-v1/*.webp',
  { eager: true, query: '?url', import: 'default' },
);
const directions = ['back-left', 'back-right', 'front-left', 'front-right'];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clips: Record<string, { wince: number; brace: number; cycle: number; phase: number }> = {
  lilia:  { wince: 3, brace: 6, cycle: 2820, phase: 120 },
  mina:   { wince: 3, brace: 6, cycle: 2510, phase: 1250 },
  elis:   { wince: 2, brace: 6, cycle: 3210, phase: 680 },
  fiona:  { wince: 2, brace: 6, cycle: 3010, phase: 1900 },
  rosa:   { wince: 2, brace: 9, cycle: 3470, phase: 830 },
  serena: { wince: 2, brace: 6, cycle: 3350, phase: 2240 },
};

const decoded = new Set<string>();
const pending = new Map<string, Promise<void>>();
function decode(url: string) {
  let request = pending.get(url);
  if (!request) {
    const image = new Image();
    image.src = url;
    request = image.decode().then(() => {
      if (image.naturalWidth === 3072 && image.naturalHeight === 2048) decoded.add(url);
    }).catch(() => {}).finally(() => pending.delete(url));
    pending.set(url, request);
  }
  return request;
}

const range = (first: number, last: number) =>
  Array.from({length: Math.abs(last-first)+1}, (_, i) => first + Math.sign(last-first)*i);

function poses(direction: number, frames: number[]) {
  return frames.map(i => ({
    backgroundPosition: (i%8)*100/7 + '% ' + (2*direction+Math.floor(i/8))*100/7 + '%',
    easing: 'steps(1,end)',
  }));
}

const patients = new WeakMap<HTMLElement, () => number>();

export function dressWound(piece: HTMLElement, figure: HTMLElement, changed = false) {
  if (changed) {
    patients.delete(piece);
    figure.querySelector('.wound-clip')?.remove();
  }
  const state = piece.dataset.condition;
  const id = piece.dataset.hero!;
  const config = clips[id];
  const facing = figure.dataset.facing ?? 'back-right';
  const direction = directions.indexOf(facing);
  const url = sheets['../../assets/images/collections/tactical-battle/wounded-v1/' + id + '.webp'];
  if (!url || !config || direction < 0 || reduced.matches || (state !== 'hurt' && state !== 'critical')) return;
  const show = () => {
    if (piece.dataset.condition !== state || (figure.dataset.facing ?? 'back-right') !== facing ||
        figure.querySelector('.wound-clip')) return;
    const {wince, brace, cycle, phase} = config;
    const critical = state === 'critical';
    const frames = critical
      ? [...range(brace,15), ...range(14,brace)]
      : [...range(0,wince), wince, ...range(wince,0), ...Array(25).fill(0)];
    const layer = document.createElement('span');
    layer.className = 'wound-clip';
    layer.setAttribute('aria-hidden','true');
    layer.style.backgroundImage = 'url("' + url + '")';
    if (id === 'serena' && critical) {
      // The staff settles beside her shoulder. Let the amethyst dim with her breath.
      layer.style.setProperty('--orb-x', [35,65,37,64][direction]+'%');
      layer.style.setProperty('--orb-delay', (changed ? 560 : -(Number(document.timeline.currentTime)%cycle))+'ms');
    }
    figure.append(layer);
    const duration = critical ? cycle : cycle * 1.8;
    // Selection and hover rebuild the DOM. Keep each character on her clock.
    const loop = layer.animate(poses(direction, frames), {
      duration, iterations: Infinity, delay: -((Number(document.timeline.currentTime)+phase)%duration),
    });
    // Only play the descent on the hit that crosses the threshold.
    const sink = changed && critical ? layer.animate(poses(direction,range(0,brace)), 560) : undefined;
    patients.set(piece, () => {
      const t = loop.effect?.getComputedTiming().progress ?? 0;
      const frame = frames[Math.floor(t*(frames.length-1))];
      sink?.cancel();
      loop.cancel();
      if (!frame) { layer.remove(); return 0; }
      const ms = critical ? 335 : 185;
      layer.classList.add('rising');
      // Don't replay a second stagger on the way up.
      const lift = id === 'rosa' ? [frame,3,2,1,0] : range(frame,0);
      const rise = layer.animate(poses(direction,lift), {duration:ms,fill:'both'});
      rise.onfinish = rise.oncancel = () => layer.remove();
      return ms;
    });
  };
  if (decoded.has(url)) show();
  else void decode(url).then(() => {
    if (decoded.has(url) && figure.isConnected && !reduced.matches) show();
  });
}

export function riseAfterHeal(piece: HTMLElement) {
  const rise = patients.get(piece);
  patients.delete(piece);
  return reduced.matches ? 0 : rise?.() ?? 0;
}
