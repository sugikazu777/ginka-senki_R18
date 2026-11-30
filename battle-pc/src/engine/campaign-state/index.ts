/**
 * キャンペーン状態の入口(Phase 4-1)。
 * 本編の画面・ADV・localStorage からはまだ参照していない。
 *
 *   let s = newCampaign(MAIN, CHARACTERS);
 *   s = startChapter(s, MAIN, CHARACTERS, 'ep01');
 *   s = startBattle(s, MAIN, 'ep01-east-farm');
 *   const battle = createBattle(BATTLES['ep01-east-farm'], { party: partyFor(s, BATTLES['ep01-east-farm']) });
 *   ...
 *   s = commitBattle(s, MAIN, CHARACTERS, 'ep01-east-farm', outcomeFromBattle(battle));
 */
import { BATTLES, CAMPAIGNS } from '../battle/index';
import characters from '../data/campaign/characters.json';
import { validateCampaignRoster, type CharactersDef } from './state';

/** 本編キャンペーンのキャラクター定義 */
export const CHARACTERS = characters as unknown as CharactersDef;

/** 本編キャンペーンの定義・キャラクター定義・戦闘定義のつじつまを調べる */
export const checkMainCampaign = (): string[] => validateCampaignRoster(CAMPAIGNS.main, CHARACTERS, BATTLES);

export * from './state';
