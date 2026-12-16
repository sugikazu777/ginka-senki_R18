import {usesLab} from '../campaign/encounter';
import {CampaignStore} from '../campaign/store';
import type { HollowBattle } from './battle';
import type { Segment } from './script';
import type {BattleProgress} from '../campaign/encounter';
export type Progress = BattleProgress & {
  storyVersion?: 2;
  firstChoice?: 'A'|'B'|null;
  herbSide?: 'A'|'B';
  belowHalf?: boolean;
  battleEvents?: number[];
  muted?: boolean;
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
  if(usesLab(v.rules)){
    const campaign=new CampaignStore(localStorage);
    const loaded=campaign.load();
    if(loaded.imported.length)campaign.save(loaded.state);
  }
}
