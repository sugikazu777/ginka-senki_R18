import frames from '../../assets/images/collections/tactical-battle/idle-v1/frames.json';

// Each clip has 8 columns × 10 rows, sampled from a loop of N frames at 24 fps.
// The 256-square crop starts at x=48 or x=88 in the 384×256 attack cell.
// Only URL strings are eager. Decode the stance actually on screen.
const sheets = import.meta.glob<string>(
  '../../assets/images/collections/tactical-battle/idle-v1/*.webp',
  {eager:true, query:'?url', import:'default'},
);
const pending = new Map<string, Promise<void>>();
const ready = new Set<string>();

function preload(url: string) {
  let request = pending.get(url);
  if (!request) {
    const image = new Image();
    image.src = url;
    request = image.decode().then(() => {
      if (image.naturalWidth !== 1792 || image.naturalHeight !== 2240) return;
      ready.add(url);
    }).catch(() => {
      // Keep the original pose and allow a retry on the next render.
    }).finally(() => pending.delete(url));
    pending.set(url, request);
  }
  return request;
}

export function prepareIdle(id: string, facing: string) {
  const url = sheets['../../assets/images/collections/tactical-battle/idle-v1/' + id + '-' + facing + '.webp'];
  if (url && !ready.has(url)) void preload(url);
}

export function attachIdleClip(figure: HTMLElement, id: string, facing: string, phase: number) {
  const key = id + '-' + facing;
  const url = sheets['../../assets/images/collections/tactical-battle/idle-v1/' + key + '.webp'];
  const count = frames[key as keyof typeof frames];
  if (!url || !count) return;
  const show = () => {
    if ((figure.dataset.facing ?? 'back-right') !== facing) return;
    const layer = document.createElement('span');
    layer.className = 'idle-clip';
    layer.setAttribute('aria-hidden','true');
    const period = count * 1000 / 24;
    // Hover and selection rebuild the pieces. Stay on the same clock.
    const offset = (Number(document.timeline.currentTime) + phase) % period;
    layer.style.setProperty('--idle-cycle', period + 'ms');
    layer.style.setProperty('--idle-offset', -offset + 'ms');
    layer.style.left = (facing.endsWith('left') ? 88 : 48) / 384 * 100 + '%';
    layer.style.backgroundImage = 'url("' + url + '")';
    // A temporary turn uses a single stance until its sheet is decoded.
    // Only the regular figure has the split breathing rig.
    figure.classList.remove('breathing');
    figure.classList.add('idle-ready');
    figure.append(layer);
  };
  if (ready.has(url)) show();
  else void preload(url).then(() => {
    if (ready.has(url) && figure.isConnected) show();
  });
}
