/**
 * 旧本編の戦闘コード(src/s01, src/ep01, src/ep02)から、戦闘定義JSONを作る(開発用)。
 *   node --import tsx tools/battle/gen-legacy-defs.ts
 * 生成後のJSONが正本。旧コードとの一致は tests/engine-battle-legacy.test.ts が確認する。
 * 台本・会話文は含めない(ユニット名と役割名だけ)。
 */
import { writeFileSync } from 'node:fs';
import { StageOne } from '../../src/s01/battle.ts';
import { oldEpisodeBattle } from '../../src/ep01/combat.ts';
import { HollowBattle, hollow, RULES } from '../../src/ep02/battle.ts';
import type { Tile, Unit } from '../../src/s01/data.ts';
import type { BattleDef, CampaignDef, LegacyUnitDef, MapDef } from '../../src/engine/battle/defs.ts';

const out = new URL('../../src/engine/data/battles/', import.meta.url);

function mapDef(tiles: Tile[], chars: Record<string, string>): MapDef {
  const w = Math.max(...tiles.map((t) => t.x)) + 1, h = Math.max(...tiles.map((t) => t.y)) + 1;
  const legend: MapDef['legend'] = {};
  const rows: string[] = [];
  for (let y = 0; y < h; y++) {
    let row = '';
    for (let x = 0; x < w; x++) {
      const t = tiles.find((q) => q.x === x && q.y === y)!;
      const id = `${t.kind}/${t.walk}/${t.h}`, ch = chars[id];
      if (!ch) throw new Error('地形の文字が未定義: ' + id);
      legend[ch] = { kind: t.kind, walk: t.walk, h: t.h };
      row += ch;
    }
    rows.push(row);
  }
  return { rows, legend };
}
const unitDef = (u: Unit): LegacyUnitDef => ({
  id: u.id, name: u.name, role: u.role, team: u.team, x: u.x, y: u.y, hp: u.hp, maxHp: u.maxHp, atk: u.atk, def: u.def, res: u.res,
  move: u.move, range: u.range, joinRound: u.joinRound, skill: u.skill,
  ...(u.growth ? { growth: { level: u.growth.level, exp: u.growth.exp, speed: u.growth.speed } } : {}),
});
const S01_CHARS = { 'grass/true/0': '.', 'road/true/0': '=', 'wheat/true/1': 'w', 'forest/false/2': 'F', 'barn/false/0': 'B' };
const baseRules = { minDamage: 1, exposedBonus: 4, arrivalRest: true, maxEnemiesOnField: null };

const s01 = new StageOne();
const six: BattleDef = {
  schema: 1, id: 's01-six', chapter: 'playtest-s01', ruleset: 'legacy-s01',
  title: 'S01 6人戦(GUI v0.1 プレイテスト)',
  note: '旧 src/s01 の既定の戦闘。3人で開戦し、R2・R3 に味方と敵が加わる。数値は仮のもの(旧コードのコメントのとおり)。',
  map: mapDef(s01.map, S01_CHARS),
  units: s01.units.map(unitDef),
  skills: { magic: { kind: 'attack', defense: 'res' }, heal: { kind: 'heal', amount: 12, range: [1, 3], uses: null }, rose: { kind: 'intercept', uses: s01.skillUses.silverRoseForesight, expose: true } },
  rules: { ...baseRules, exp: null },
  checks: [{ type: 'unitDown', unit: 'lilia', result: 'defeat', outcome: 'leaderDown' }, { type: 'rout', result: 'victory', outcome: 'rout' }],
  enemyAi: { type: 'hunt', focus: { unit: 'lilia', bonus: 2 } },
};

const e1 = oldEpisodeBattle(false);
const ep01: BattleDef = {
  schema: 1, id: 'ep01-east-farm', chapter: 'ep01', ruleset: 'legacy-s01',
  title: '第1話 東の畑の狼',
  note: '旧 src/ep01/combat.ts の戦闘。リリアとミーナの2人、狼3体。攻撃で経験値+10、撃破で+30。',
  map: mapDef(e1.map, S01_CHARS),
  units: e1.units.map(unitDef),
  skills: {},
  rules: { ...baseRules, exp: { hit: 10, kill: 30, perLevel: 100, tables: { lilia: { hp: 2, atk: 1, def: [0, 1], speed: [0, 0, 1] }, default: { hp: 2, atk: 1, def: 0, speed: 0 } } } },
  checks: [{ type: 'unitDown', unit: 'lilia', result: 'defeat', outcome: 'leaderDown' }, { type: 'rout', result: 'victory', outcome: 'rout' }],
  enemyAi: { type: 'hunt', focus: { unit: 'lilia', bonus: 2 } },
  flags: [{ flag: 'eastFarmWolvesRepelled', when: { type: 'battleEnded', result: 'victory' } }],
};

const e2 = new HollowBattle();
const ep02: BattleDef = {
  schema: 1, id: 'ep02-hollow', chapter: 'ep02', ruleset: 'legacy-s01',
  title: '第2話 窪みの防衛',
  note: '旧 src/ep02/battle.ts の戦闘。4ターン守る。味方のだれか1人でも戦闘不能、または敵が窪みに入ると敗北。薬草手当ては1回。',
  map: mapDef(e2.map, { 'grass/true/0': '.', 'forest/false/1': '#', 'forest/false/2': '2' }),
  units: e2.units.map(unitDef),
  skills: { heal: { kind: 'heal', amount: RULES.heal, range: [1, 1], uses: RULES.uses } },
  rules: { ...baseRules, exp: null },
  checks: [
    { type: 'anyAllyDown', result: 'defeat', outcome: 'fallen' },
    { type: 'enemyOnCell', cell: { ...hollow }, result: 'defeat', outcome: 'breach' },
    { type: 'rout', result: 'victory', outcome: 'withdrawn' },
    { type: 'holdRounds', rounds: RULES.turns, result: 'victory', outcome: 'held' },
  ],
  enemyAi: { type: 'seekCell', cell: { ...hollow } },
  flags: [{ flag: 'ch2_battle_healed', when: { type: 'healed', target: 'lilia' } }],
};

const main: CampaignDef = {
  schema: 1, id: 'main', title: '銀花戦記 本編',
  chapters: [{ id: 'ep01', title: '第1話', battles: ['ep01-east-farm'] }, { id: 'ep02', title: '第2話', battles: ['ep02-hollow'] }],
};
const playtest: CampaignDef = { schema: 1, id: 'playtest', title: 'プレイテスト用', chapters: [{ id: 'playtest-s01', title: 'S01', battles: ['s01-six'] }] };

/** 行を詰めすぎない程度に整形する(配列の中のオブジェクトは1行) */
function pretty(v: unknown): string {
  const flat = (x: unknown): string => JSON.stringify(x).replace(/([,:])(?=(?:[^"]*"[^"]*")*[^"]*$)/g, '$1 ').replace(/\{ /g, '{').replace(/\[ /g, '[');
  const walk = (x: unknown, ind: string, depth: number): string => {
    if (Array.isArray(x)) return x.length && (depth < 2) ? '[\n' + x.map((e) => ind + '  ' + (typeof e === 'string' ? JSON.stringify(e) : flat(e))).join(',\n') + '\n' + ind + ']' : flat(x);
    if (x && typeof x === 'object' && depth < 1) return '{\n' + Object.entries(x).map(([k, e]) => `${ind}  ${JSON.stringify(k)}: ${walk(e, ind + '  ', depth + 1)}`).join(',\n') + '\n' + ind + '}';
    if (x && typeof x === 'object' && depth === 1 && JSON.stringify(x).length > 100) return '{\n' + Object.entries(x).map(([k, e]) => `${ind}  ${JSON.stringify(k)}: ${walk(e, ind + '  ', depth + 1)}`).join(',\n') + '\n' + ind + '}';
    return flat(x);
  };
  return walk(v, '', 0) + '\n';
}
for (const [name, v] of Object.entries({ 's01-six': six, 'ep01-east-farm': ep01, 'ep02-hollow': ep02, 'campaign-main': main, 'campaign-playtest': playtest })) {
  const text = pretty(v);
  if (JSON.stringify(JSON.parse(text)) !== JSON.stringify(v)) throw new Error('整形で内容が変わった: ' + name);
  writeFileSync(new URL(name + '.json', out), text);
  console.log('wrote', name + '.json');
}
