import type { HollowBattle } from './battle';
import type { Segment } from './script';
export type Progress = {
  scene: number;
  line: number;
  mode: 'adv' | 'battle' | 'event' | 'clear';
  ch2_battle_healed: boolean;
  event: Segment;
  battle?: ReturnType<HollowBattle['snapshot']>;
};
export const saveKey = 'ginka.ep02.v1';
export const initial = (): Progress => ({
  scene: 1,
  line: 0,
  mode: 'adv',
  ch2_battle_healed: false,
  event: 'story',
});
export function load(): Progress | null {
  try {
    const v = JSON.parse(localStorage.getItem(saveKey) ?? 'null');
    return v &&
      Number.isInteger(v.scene) &&
      v.scene >= 1 &&
      v.scene <= 6 &&
      ['adv', 'battle', 'event', 'clear'].includes(v.mode)
      ? v
      : null;
  } catch {
    return null;
  }
}
export function store(v: Progress) {
  localStorage.setItem(saveKey, JSON.stringify(v));
}
