import type {Pos} from '../engine/battle/api';

// Stretch the action itself, keeping release, contact and recovery on one clock.
export const enemyDuration = (ms: number) => Math.round(ms * 1.15);

export function enemyTravel(from: Pos, path: Pos[], to: Pos) {
  // The AI normally includes both endpoints. Duplicate keyframes used to
  // spend much of a short move standing still, then rush through the middle.
  const route = [from];
  for (const point of [...path, to]) {
    const last = route[route.length - 1];
    if (last.x !== point.x || last.y !== point.y) route.push(point);
  }
  const steps = route.length - 1;
  return {route, duration: steps ? Math.min(700, 120 + steps * 110) : 0};
}
