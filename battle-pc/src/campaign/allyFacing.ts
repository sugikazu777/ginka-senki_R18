import { frontLeftStrip } from './frontLeft';
import { motionAtlases } from '../s01/detailTextures';

// All directions use 384×256 cells with the feet at y=230. The front-right
// strips contain just the four attack poses at the v15 miniature proportions.
const fronts = import.meta.glob<string>(
  '../../assets/images/collections/tactical-battle/{attack-front-right,motion-left-v2}/*.webp',
  { eager: true, query: '?url', import: 'default' },
);

type Point = { x: number; y: number };

export function battlePose(id: string, from: Point, to: Point) {
  const left = to.x < from.x;
  const front = to.y > from.y;
  const file = id + (left ? '-left' : '') + '.webp';
  const back = motionAtlases[file as keyof typeof motionAtlases];
  const path = (left ? 'motion-left-v2/' : 'attack-front-right/') + file;
  const url = front ? fronts['../../assets/images/collections/tactical-battle/' + path] ?? back : back;
  return { id, url, direction: (front ? 'front-' : 'back-') + (left ? 'left' : 'right') };
}

export type BattlePose = ReturnType<typeof battlePose>;

export function faceOpponent(figure: HTMLElement, pose: BattlePose) {
  if (!pose.url || figure.dataset.facing === pose.direction) return;
  const image = new Image();
  const apply = () => {
    if (figure.dataset.facing !== pose.direction) return;
    const url = pose.direction === 'front-left' ? frontLeftStrip(pose.id, image, true) : pose.url;
    figure.style.setProperty('--battle-pose', 'url("' + url + '")');
    figure.classList.add('facing-stance');
  };
  figure.dataset.facing = pose.direction;
  image.src = pose.url;
  if (image.complete && image.naturalWidth) apply();
  else image.onload = apply;
}
