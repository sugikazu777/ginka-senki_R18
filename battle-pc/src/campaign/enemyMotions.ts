import {passBeasts} from '../s01/passBeasts';

const sheets = import.meta.glob('../../assets/images/collections/tactical-battle/enemies-v1/attack-*.png', {
  eager: true, query: '?url', import: 'default',
}) as Record<string, string>;

type Motion = {
  // Width of the first pose in a 256px cell. Match the idle sprite's on-map width.
  width: number;
  feet?: number;
  lift: number;
  travel: number;
  frames: number[];
  peak: number;
  shot?: 'wind' | 'magic';
};

// Each generated clip is trimmed to one strike. Peak is a source frame, timed
// to land at contact for melee, or at projectile release for a ranged attack.
const motions: Record<string, Motion> = {
  bandit: { width: 197, lift: 16, travel: 0.39, peak: 7, frames: [0, 2, 3, 6, 7, 8, 12, 14, 15] },
  soldier: { width: 217, lift: 21, travel: 0.41, peak: 5, frames: [0, 1, 2, 3, 4, 5, 6, 7, 8, 14, 15] },
  merc: { width: 205, lift: 26, travel: 0.47, peak: 9, frames: [0, 1, 2, 3, 9, 10, 11, 12, 13, 14, 15] },
  // The hovering bird uses a free pivot. Skip the failed matte at frame 10.
  archer: { width: 200, feet: 204, lift: 10, travel: 0.07, shot: 'wind', peak: 6, frames: [0, 1, 2, 5, 6, 12, 13, 14, 15] },
  mage: { width: 204, lift: 0, travel: 0.035, shot: 'magic', peak: 8, frames: [0, 6, 7, 8, 9, 10, 14, 15] },
  armor: { width: 200, lift: 3, travel: 0.31, peak: 6, frames: [0, 1, 4, 5, 6, 7, 9, 14, 15] },
  garda: { width: 211, lift: 24, travel: 0.44, peak: 4, frames: [0, 1, 2, 3, 4, 5, 6, 7, 9, 14, 15] },
  vera: { width: 236, lift: 17, travel: 0.45, peak: 9, frames: [0, 2, 3, 4, 5, 6, 7, 9, 10, 11, 13, 14, 15] },
  morgana: { width: 185, lift: 0, travel: 0.04, shot: 'magic', peak: 8, frames: [0, 1, 7, 8, 9, 11, 12, 15] },
  ingrid: { width: 216, lift: 2, travel: 0.34, peak: 11, frames: [0, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15] },
  helga: { width: 206, lift: 14, travel: 0.42, peak: 6, frames: [0, 1, 4, 5, 6, 7, 8, 9, 15] },
};

export function enemyMotion(id: string) {
  const pass=passBeasts.get(id);
  if (pass) {
    const owl=id==='sniper'||id==='greta';
    const fox=id==='sorcerer'||id==='odile';
    const motion:Motion={width:256*pass.width/pass.attack,feet:pass.impact,lift:owl?10:fox?0:6,
      travel:owl || fox ? .06 : .33,peak:7,frames:Array.from({length:16},(_,i)=>i),shot:owl?'wind':fox?'magic':undefined};
    return {...motion,url:pass.strike};
  }
  const motion = motions[id];
  const url = sheets['../../assets/images/collections/tactical-battle/enemies-v1/attack-' + id + '.png'];
  return motion && url ? { ...motion, url } : undefined;
}

export function attackSprite(motion: Motion & {url: string}, id: string) {
  const node = document.createElement('span');
  node.className = 'enemy-attack';
  node.dataset.enemy = id;
  const scale = 256 / motion.width;
  node.style.width = scale * 100 + '%';
  node.style.left = (1 - scale) * 50 + '%';
  node.style.bottom = ((motion.feet ?? 248) - 256) * 100 / motion.width + '%';
  node.style.backgroundImage = 'url("' + motion.url + '")';
  return node;
}

export function poseStrike(node: HTMLElement, motion: Motion, p: number, peakTime: number) {
  const { frames, peak } = motion;
  const index = frames.indexOf(peak);
  const pos = p < peakTime
    ? index * p / peakTime
    : index + (frames.length - 1 - index) * (p - peakTime) / (1 - peakTime);
  const frame = frames[Math.round(pos)];
  node.style.backgroundPosition = ((frame % 4) * 100) / 3 + '% ' + (Math.floor(frame / 4) * 100) / 3 + '%';
}
