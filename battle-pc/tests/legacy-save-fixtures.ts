/**
 * 旧セーブ(ginka.ep01.v1 / ginka.ep02.v1)の見本と、localStorage の代わり(テスト用)。
 * 見本は、旧実装のクラスから作る。
 */
import type { LegacySave } from '../src/campaign/legacy.ts';
import type { KeyValueStore } from '../src/campaign/store.ts';
import { oldEpisodeBattle } from '../src/ep01/combat.ts';
import { initial as ep01Initial } from '../src/ep01/progress.ts';
import { HollowBattle } from '../src/ep02/battle.ts';
import { initial as ep02Initial } from '../src/ep02/progress.ts';

const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** localStorage の代わり */
export class Memory implements KeyValueStore {
  data = new Map<string, string>(); writes: string[] = []; failOn: string | null = null;
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { if (this.failOn === k || this.failOn === '*') throw new Error('容量超過'); this.data.set(k, v); this.writes.push(k); }
  put(k: string, v: unknown) { this.data.set(k, typeof v === 'string' ? v : JSON.stringify(v)); return this; }
  get(k: string) { return JSON.parse(this.data.get(k)!); }
}

// ---------- 旧セーブの見本(旧実装のクラスから作る) ----------
function ep01Battle(edit?: (b: ReturnType<typeof oldEpisodeBattle>) => void) {
  const b = oldEpisodeBattle(false); edit?.(b);
  const { round, phase, units, selectedUnitId, activeCommand, pendingMove, skillUses, log, lastAction } = b;
  return json({ round, phase, units, selectedUnitId, activeCommand, pendingMove, skillUses, log, lastAction });
}
/** 第1話の戦闘後の味方(リリアが Lv2 になった状態) */
export function ep01Allies(level = 2, exp = 20) {
  const b = oldEpisodeBattle(false), lilia = b.units.find((u) => u.id === 'lilia')!, mina = b.units.find((u) => u.id === 'mina')!;
  Object.assign(lilia, { maxHp: 32 + 2 * (level - 1), hp: 20, atk: 12 + (level - 1), growth: { name: 'リリア', level, exp, speed: 0 } });
  mina.growth = { name: 'ミーナ', level: 1, exp: 70, speed: 0 };
  return json(b.units.filter((u) => u.team === 'ally'));
}
export const E1 = {
  fresh: () => ({ ...ep01Initial() }),
  scene4: () => ({ ...ep01Initial(), scene: 4, line: 3, minaMet: true }),
  battleStart: () => ({ ...ep01Initial(), scene: 7, minaMet: true, minaTemporaryAlly: true, battle: ep01Battle() }),
  midBattle: () => ({ ...ep01Initial(), scene: 7, minaMet: true, minaTemporaryAlly: true, battle: ep01Battle((b) => { b.round = 2; b.units.find((u) => u.id === 'mina')!.growth!.exp = 90; b.units.find((u) => u.id === 'w1')!.hp = 5; }) }),
  defeat: () => ({ ...ep01Initial(), scene: 7, minaMet: true, minaTemporaryAlly: true, result: 'defeat', battle: ep01Battle((b) => { b.phase = 'defeat'; b.units[0].hp = 0; }) }),
  victoryInBattle: () => ({ ...ep01Initial(), scene: 7, minaMet: true, minaTemporaryAlly: true, result: 'victory', battle: ep01Battle((b) => { b.phase = 'victory'; }) }),
  afterBattle: () => ({ ...ep01Initial(), scene: 5, minaMet: true, minaTemporaryAlly: true, eastFarmWolvesRepelled: true, result: 'victory', allies: ep01Allies() }),
  scene9: () => ({ ...ep01Initial(), scene: 9, line: 2, minaMet: true, minaTemporaryAlly: true, eastFarmWolvesRepelled: true, minaTrustEstablished: true, result: 'victory', allies: ep01Allies() }),
  completed: () => ({ ...ep01Initial(), scene: 12, minaMet: true, minaTemporaryAlly: false, eastFarmWolvesRepelled: true, minaTrustEstablished: true, episode01Completed: true, collaborators: ['mina'], result: 'victory', allies: ep01Allies() }),
} satisfies Record<string, () => LegacySave>;

function ep02Battle(edit?: (g: HollowBattle) => void) { const g = new HollowBattle(); edit?.(g); return json(g.snapshot()); }
export const E2 = {
  fresh: () => ({ ...ep02Initial() }),
  scene4: () => ({ ...ep02Initial(), scene: 4 }),
  guide: () => ({ ...ep02Initial(), scene: 4, mode: 'event', event: 'guide', battle: ep02Battle() }),
  battleStart: () => ({ ...ep02Initial(), scene: 4, mode: 'battle', battle: ep02Battle() }),
  healed: () => ({ ...ep02Initial(), scene: 4, mode: 'battle', ch2_battle_healed: true, battle: ep02Battle((g) => { g.round = 2; g.healed = true; g.herbs = 0; }) }),
  defeatFallen: () => ({ ...ep02Initial(), scene: 4, mode: 'battle', ch2_battle_healed: true, battle: ep02Battle((g) => { g.round = 3; g.phase = 'defeat'; g.outcome = 'fallen'; g.healed = true; g.herbs = 0; g.units[0].hp = 0; }) }),
  defeatBreach: () => ({ ...ep02Initial(), scene: 4, mode: 'battle', battle: ep02Battle((g) => { g.round = 4; g.phase = 'defeat'; g.outcome = 'breach'; }) }),
  wonInBattle: () => ({ ...ep02Initial(), scene: 4, mode: 'event', event: 'withdrawal', ch2_battle_healed: true, battle: ep02Battle((g) => { g.round = 3; g.phase = 'victory'; g.outcome = 'withdrawn'; g.healed = true; }) }),
  afterBattle: () => ({ ...ep02Initial(), scene: 5, line: 1, ch2_battle_healed: true, battle: ep02Battle((g) => { g.round = 3; g.phase = 'victory'; g.outcome = 'withdrawn'; g.healed = true; }) }),
  scene6: () => ({ ...ep02Initial(), scene: 6, battle: ep02Battle((g) => { g.round = 5; g.phase = 'victory'; g.outcome = 'held'; }) }),
  clear: () => ({ ...ep02Initial(), scene: 6, mode: 'clear', battle: ep02Battle((g) => { g.round = 5; g.phase = 'victory'; g.outcome = 'held'; }) }),
} satisfies Record<string, () => LegacySave>;

