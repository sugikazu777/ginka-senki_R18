import type { BattlePose } from './allyFacing';

const sheets = import.meta.glob<string>(
  '../../assets/images/collections/tactical-battle/follow-through-v1/*.webp',
  { eager: true, query: '?url', import: 'default' },
);
const ready = new Map<string, HTMLImageElement>();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

export function prepareRecovery(id: string) {
  const url = sheets['../../assets/images/collections/tactical-battle/follow-through-v1/' + id + '.webp'];
  if (!url || reduced.matches || ready.has(id)) return;
  const image = new Image();
  image.src = url;
  void image.decode().then(() => ready.set(id, image)).catch(() => {});
}

// Two rows of eight frames per facing. The anchors match the attack sheets.
// Lock the choice before the action so a late download cannot change a pose.
const directions = ['back-left', 'back-right', 'front-left', 'front-right'];
export function recovery(figure: HTMLElement, pose: BattlePose) {
  const image = ready.get(pose.id);
  const index = directions.indexOf(pose.direction);
  if (!image || index < 0 || reduced.matches) return;
  const position = (frame: number) => {
    const row = index * 2 + Math.floor(frame / 8);
    return (frame % 8) * 100 / 7 + '% ' + row * 100 / 7 + '%';
  };
  const background = 'url("' + image.src + '")';
  let last = -1;
  return {
    draw(progress: number) {
      const frame = Math.round(Math.min(1, Math.max(0, progress)) * 15);
      if (frame === last) return;
      if (last < 0) {
        figure.classList.add('atlas-step');
        figure.style.backgroundImage = background;
        figure.style.backgroundSize = '800% 800%';
      }
      last = frame;
      figure.style.backgroundPosition = position(frame);
    },
    // Only a finishing blow can linger over the enemy's fall. Never keep
    // ownership of the actual figure or hold up a counter or the next input.
    settle() {
      if (last < 0 || last >= 15 || !figure.isConnected) return;
      const tail = document.createElement('span');
      tail.className = 'ally-response';
      tail.setAttribute('aria-hidden', 'true');
      tail.style.backgroundImage = background;
      tail.style.backgroundSize = '800% 800%';
      tail.style.backgroundPosition = position(last);
      figure.before(tail);
      const frames = Array.from({ length: 16 - last }, (_, i) => ({
        backgroundPosition: position(last + i), easing: 'steps(1,end)',
      }));
      const animation = tail.animate(frames, { duration: 215, fill: 'forwards' });
      animation.onfinish = animation.oncancel = () => tail.remove();
    },
  };
}

export function clearActionPose(figure: HTMLElement) {
  figure.classList.remove('atlas-step');
  figure.style.backgroundImage = '';
  figure.style.backgroundPosition = '';
  figure.style.backgroundSize = '';
}
