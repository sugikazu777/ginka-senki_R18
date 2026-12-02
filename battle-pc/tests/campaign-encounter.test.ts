import assert from 'node:assert/strict';
import test from 'node:test';
import {
  campaignEngine as engine,
  openEncounter,
  labCharacters,
  victoryGrowth,
  type Episode,
} from '../src/campaign/encounter';
import { applyLegacy, EP01_LEGACY, EP02_LEGACY } from '../src/campaign/legacy';
import { CAMPAIGNS } from '../src/engine/battle';
import { CHARACTERS, newCampaign } from '../src/engine/campaign-state';
import { createSimpleAi } from '../tools/lab/ai/simple';

test('v5-B: six ally joins, six enemy rosters and reinforcement turns', () => {
  assert.deepEqual(
    Object.entries(labCharacters).map(([id, c]) => [
      id,
      c.initial.level,
      c.initial.exp,
    ]),
    [
      ['lilia', 1, 0],
      ['mina', 1, 0],
      ['elis', 2, 50],
      ['fiona', 4, 0],
      ['serena', 6, 0],
      ['rosa', 8, 50],
    ],
  );
  const normal = (s: string) => s.split(' ').sort();
  const compositions = [
    'bandit bandit bandit archer garda',
    'merc merc bandit bandit archer archer vera',
    'soldier soldier soldier archer merc mage armor',
    'armor armor armor archer soldier soldier mage mage merc merc morgana',
    'soldier soldier archer archer archer merc merc merc mage mage mage armor armor armor ingrid',
    'armor armor merc merc merc merc mage mage mage soldier soldier soldier soldier archer archer archer helga',
  ];
  const reinforcements = [
    [],
    ['5 bandit'],
    [],
    ['5 merc', '5 soldier'],
    ['4 merc', '4 merc', '7 soldier', '7 soldier'],
    ['4 merc', '4 soldier', '7 merc'],
  ];
  for (const [i, s] of engine.data.STAGES.entries()) {
    assert.deepEqual(
      s.enemies.map((e) => e[0]).sort(),
      normal(compositions[i]),
    );
    assert.deepEqual(
      s.reinforce
        .flatMap((r) => r.units.map((e) => r.turn + ' ' + e[0]))
        .sort(),
      reinforcements[i].sort(),
    );
  }
  assert.equal(engine.data.STAGES[2].turns, 8);
});
test('v5-B combat snapshots, victory, growth carry, duplicate wins and chapter two', () => {
  const main = CAMPAIGNS.main;
  let state = newCampaign(main, CHARACTERS);
  for (const stage of [0, 1] as Episode[]) {
    const chapter = stage === 0 ? EP01_LEGACY : EP02_LEGACY;
    const progress = {
      rules: 'v5-B',
      scene: stage === 0 ? 7 : 4,
      line: 0,
      ...(stage === 0 ? { minaTemporaryAlly: true } : { mode: 'battle' }),
    };
    state = applyLegacy(state, main, CHARACTERS, chapter, progress);
    let battle = openEncounter(stage, state, undefined, 307);
    if (stage === 1) {
      const r = state.roster.mina,
        u = battle.raw().units.find((x) => x.id === 'mina')!;
      assert.deepEqual(
        [u.lv, u.exp, u.maxhp, u.pow, u.skl, u.spd, u.def, u.res],
        [
          r.level,
          r.exp,
          r.stats.maxHp,
          r.stats.atk,
          r.stats.skill,
          r.stats.speed,
          r.stats.def,
          r.stats.res,
        ],
      );
      assert.equal(state.roster.elis.exp, 50);
    }
    const ai = createSimpleAi(engine, (_s, u, kind, to, t) => {
      const result = battle.apply({
        type: kind === 'heal' ? 'skill' : kind === 'potion' ? 'item' : kind,
        unit: u.uid,
        to: to ?? undefined,
        target: t?.uid,
      });
      assert.ok(result.ok);
    });
    while (!battle.raw().result) {
      ai.playerTurn(battle.raw());
      if (!battle.raw().result)
        assert.ok(battle.apply({ type: 'endPhase' }).ok);
      const snap = battle.snapshot();
      battle = openEncounter(stage, state, JSON.parse(JSON.stringify(snap)));
      assert.deepEqual(battle.snapshot(), snap);
    }
    assert.equal(battle.raw().result, 'win');
    const labGrowth = victoryGrowth(battle);
    const win = {
      ...progress,
      scene: 5,
      mode: 'adv',
      eastFarmWolvesRepelled: true,
      labGrowth,
    };
    state = applyLegacy(state, main, CHARACTERS, chapter, win);
    const r = structuredClone(state.roster);
    state = applyLegacy(state, main, CHARACTERS, chapter, win);
    assert.deepEqual(state.roster, r);
    assert.equal(
      state.chapters[chapter.chapter].battles[chapter.battle].wins,
      1,
    );
    assert.deepEqual(state.roster.lilia.stats, labGrowth.lilia.stats);
  }
});
test('defeat and retry discard tentative growth and preserve the initial roster', () => {
  const def = CAMPAIGNS.main;
  const start = { rules: 'v5-B', scene: 7, line: 0, minaTemporaryAlly: true };
  let state = applyLegacy(
    newCampaign(def, CHARACTERS),
    def,
    CHARACTERS,
    EP01_LEGACY,
    start,
  );
  const original = structuredClone(state.roster);
  const battle = openEncounter(0, state, undefined, 307);
  while (!battle.raw().result) assert.ok(battle.apply({ type: 'endPhase' }).ok);
  assert.notEqual(battle.raw().result, 'win');
  assert.throws(() => victoryGrowth(battle));
  state = applyLegacy(state, def, CHARACTERS, EP01_LEGACY, {
    ...start,
    labSnapshot: battle.snapshot(),
  });
  const record = state.chapters.ep01.battles['ep01-east-farm'];
  assert.equal(record.status, 'lost');
  assert.equal(record.rewarded, false);
  const retry = openEncounter(0, state, undefined, 312);
  state = applyLegacy(state, def, CHARACTERS, EP01_LEGACY, {
    ...start,
    labSnapshot: retry.snapshot(),
  });
  assert.equal(state.chapters.ep01.battles['ep01-east-farm'].attempts, 2);
  assert.deepEqual(state.roster, original);
  assert.ok(
    retry
      .raw()
      .units.filter((u) => u.team === 'player')
      .every((u) => u.lv === 1 && u.exp === 0),
  );
});
