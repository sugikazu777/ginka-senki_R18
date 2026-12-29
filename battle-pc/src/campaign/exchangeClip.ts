import type { Motion } from './exchangePlan';

const sheets = import.meta.glob<string>(
  '../../assets/images/collections/tactical-battle/exchange-v1/*/*.webp',
  { eager: true, query: '?url', import: 'default' },
);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Each direction is independent. Keep only the strips needed for a few
// exchanges instead of decoding the entire cast on map entry.
const recent = new Map<string, Promise<HTMLImageElement | undefined>>();
function decode(url: string) {
  const cached = recent.get(url);
  if (cached) return cached;
  const image = new Image();
  image.src = url;
  const pending = image.decode().then(() => image, () => {
    if (recent.get(url) === pending) recent.delete(url);
    return undefined;
  });
  recent.set(url, pending);
  if (recent.size > 6) recent.delete(recent.keys().next().value!);
  return pending;
}

export function prepareExchange(id: string, direction: string, motion?: Motion) {
  if (!motion?.length || reduced.matches) return;
  const urls = motion.map(name =>
    sheets['../../assets/images/collections/tactical-battle/exchange-v1/' + id + '/' + name + '-' + direction + '.webp']);
  if (urls.some(url => !url)) return;
  return Promise.all(urls.map(decode));
}

export const handoff = .46;
export async function exchangeClip(figure: HTMLElement | null, id?: string, direction?: string, motion?: Motion) {
  if (!figure || !id || !direction || !motion?.length) return;
  const loading = prepareExchange(id, direction, motion);
  if (!loading) return;
  // Do not let a stalled optional texture hold the battle clock.
  let timeout: number | undefined;
  const images = await Promise.race([loading, new Promise<undefined>(resolve => {
    timeout = window.setTimeout(() => resolve(undefined), 1500);
  })]);
  clearTimeout(timeout);
  if (!images || images.some(image => !image)) return;
  const layer = document.createElement('span');
  layer.className = 'answer-pose exchange-clip';
  if (motion[0] === 'cover') layer.classList.add('brace');
  layer.setAttribute('aria-hidden','true');
  layer.style.backgroundSize = '800% 200%';
  let last = -1;
  return {
    draw(progress: number) {
      const frame = Math.round(Math.min(1, Math.max(0, progress)) * (images.length * 16 - 1));
      if (frame === last) return;
      const index = Math.floor(frame / 16);
      if (index !== Math.floor(last / 16)) {
        const image = images[index]!;
        // The longer sword sweep needs additional bleed. All cells share
        // the same centre and foot anchor as the normal 384 x 256 pose.
        const width = image.naturalWidth / 8 / 384 * 100;
        const height = image.naturalHeight / 2 / 256 * 100;
        layer.style.width = width + '%';
        layer.style.height = height + '%';
        layer.style.left = (100 - width) / 2 + '%';
        layer.style.top = (100 - height) / 2 + '%';
        layer.style.backgroundImage = 'url("' + image.src + '")';
        layer.dataset.motion = motion[index];
      }
      layer.style.backgroundPosition = frame % 8 * 100 / 7 + '% ' + (frame % 16 < 8 ? 0 : 100) + '%';
      if (last < 0) figure.append(layer);
      last = frame;
    },
    remove() { layer.remove(); },
  };
}
