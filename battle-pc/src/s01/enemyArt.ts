import {passBeasts} from './passBeasts';

// Chapter 1 save files identify individual wolves by w1/w2/w3.
export const eastFarmEnemies: Readonly<Record<string, {art: string; boss?: boolean}>> = {
  w1: {art: 'bandit'}, w2: {art: 'bandit'}, w3: {art: 'garda', boss: true},
};

/** Visual keys are LAB class/boss IDs. Instance UIDs and combat data stay in the engine. */
const roster = {
  bandit: ['荒狼', 138], soldier: ['黒狼', 148], merc: ['迅狼', 142],
  archer: ['飛鷹', 128], mage: ['妖狼', 140], armor: ['大熊', 150],
  garda: ['赤牙の荒狼', 164], vera: ['銀爪の迅狼', 160],
  morgana: ['月影の妖狼', 156], ingrid: ['白傷の大熊', 168], helga: ['魔狼', 172],
} as const;

export const enemyIdleArt = new Map<string,{name:string;width:number;url:string;portrait?:string}>(Object.entries(roster).map(([id, [name, width]]) => [
  id, {name, width, url: new URL(`../../assets/images/collections/tactical-battle/enemies-v1/unit-${id}.webp`, import.meta.url).href},
]));
for(const [id,art] of passBeasts) enemyIdleArt.set(id,art);
