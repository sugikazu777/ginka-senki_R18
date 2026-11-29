/**
 * 戦闘APIの入口(Phase 2)。
 *
 *   const battle = createBattle(BATTLES['ep02-hollow']);
 *   battle.legalActions();                     // 合法手
 *   const r = battle.apply({ type: 'attack', unit: 'mina', to: { x: 8, y: 6 }, target: 'w2' });
 *   if (r.ok) r.events;                         // 起きた出来事(ADV・演出はこれを読む)
 *   const save = battle.snapshot();            // JSON に保存できる
 *   const again = restoreBattle(BATTLES['ep02-hollow'], save);
 *
 * 本編の画面・ADV・既存の戦闘コードからはまだ参照していない。
 */
import type { Battle, Snapshot } from './api';
import { validateCampaign, type BattleDef, type CampaignDef } from './defs';
import { createLegacyBattle, type LegacyOptions } from './legacy-s01';
import ep01 from '../data/battles/ep01-east-farm.json';
import ep02 from '../data/battles/ep02-hollow.json';
import s01 from '../data/battles/s01-six.json';
import campaignMain from '../data/battles/campaign-main.json';
import campaignPlaytest from '../data/battles/campaign-playtest.json';

/** 本編の現行ルール(legacy-s01)で定義済みの戦闘。戦闘ID → 定義 */
export const BATTLES: Readonly<Record<string, BattleDef>> = Object.freeze(Object.fromEntries(
  ([ep01, ep02, s01] as unknown as BattleDef[]).map((d) => [d.id, d]),
));
export const CAMPAIGNS: Readonly<Record<string, CampaignDef>> = Object.freeze(Object.fromEntries(
  ([campaignMain, campaignPlaytest] as unknown as CampaignDef[]).map((c) => [c.id, c]),
));

export function createBattle(def: BattleDef, opts?: LegacyOptions): Battle {
  if (def.ruleset === 'legacy-s01') return createLegacyBattle(def, opts);
  throw new Error(`未対応のルールセット: ${(def as { ruleset: string }).ruleset}`);
}
/** 保存した途中状態から戦闘を再開する。戦闘定義が保存時と違う場合は例外を投げる */
export function restoreBattle(def: BattleDef, snapshot: Snapshot): Battle {
  if (def.ruleset === 'legacy-s01') return createLegacyBattle(def, {}, snapshot);
  throw new Error(`未対応のルールセット: ${(def as { ruleset: string }).ruleset}`);
}
/** 登録済みのキャンペーンと戦闘定義の対応に誤りがないか調べる */
export function checkCampaigns(): string[] {
  const chapters = Object.fromEntries(Object.values(BATTLES).map((d) => [d.id, d.chapter]));
  return Object.values(CAMPAIGNS).flatMap((c) => validateCampaign(c, chapters).map((e) => `${c.id}: ${e}`));
}

export * from './api';
export * from './defs';
export { createLegacyBattle, legacyParty, type LegacyOptions, type LegacyState, type LegacyUnit } from './legacy-s01';
export { createLabBattle, restoreLabBattle, labEvent, type LabBattle, type LabBattleOptions } from './lab-rules';
