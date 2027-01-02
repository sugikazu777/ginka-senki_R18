import { enemyThreats } from '../src/campaign/danger';
import { forestGateEngine, gardenEngine, goldenCrossingEngine, marshEngine, mistFerryEngine, mountainPassEngine, starfireEngine, villageEngine } from '../src/campaign/forestGate';
import { createLabBattle, restoreLabBattle } from '../src/engine/battle/lab-rules';
import { gateAmbush } from '../src/campaign/gateAmbush';
import { apiaryEngine } from '../src/campaign/apiary';
import { honeyPassEngine } from '../src/campaign/honeyPass';
import { bridgeReviewEngine } from '../src/campaign/bridgeReview';
import { fileURLToPath } from 'node:url';
import { firstDiff, loadReference, loadPort, playChapter } from '../tools/lab/parity/harness';
import {createEngine} from '../src/engine';
import v8 from '../../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8.json';
import preset from '../../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v6.json';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  campaignEngine,
  engineFor,
  rulesForChapterStart,
  openEncounter,
  campaignCharacters,
  victoryGrowth,
  type Episode,
} from '../src/campaign/encounter';
import { applyLegacy, EP01_LEGACY, EP02_LEGACY } from '../src/campaign/legacy';
import { CAMPAIGNS } from '../src/engine/battle';
import { CHARACTERS, newCampaign } from '../src/engine/campaign-state';
import { createSimpleAi } from '../tools/lab/ai/simple';
import { sceneFor, script, type Scene } from '../src/campaign/fieldDrama';
import type { Unit } from '../src/engine/types';
import type { BattleEvent } from '../src/engine/battle/api';

test('field exchanges require present speakers, matching events and an unused scene', () => {
  const units=['lilia','mina','fiona','eris','wolf','wolf2'].map((id,i)=>({
    id,uid:id+'#1',alive:true,team:i<4?'player':'enemy',x:i===4?-1:i===5?1:0,y:0,maxhp:40,hp:40,
  } as Unit));
  const run=(e:Partial<BattleEvent>,used:Scene[]=[],hp=10,turns=8)=>
    sceneFor([e as BattleEvent],units,turns,hp,new Set(used));
  const hit={type:'strike',target:'lilia#1'} as const;
  assert.equal(run(hit),'surrounded');
  assert.equal(run(hit,['surrounded']),undefined);
  units[1].alive=false;
  assert.equal(run(hit),undefined);
  units[1].alive=true;
  const block={type:'intercepted',target:'eris#1',by:'fiona#1'} as const;
  assert.equal(run(block),'shelter');
  assert.equal(run(block,[],11),undefined);
  const end={type:'phaseStarted',side:'enemy',round:8} as const;
  assert.equal(run(end),'bridge');
  assert.equal(run(end,[],10,9),undefined);
  const kill={...hit,target:'wolf#1',defeated:true};
  units[4].alive=false;
  assert.equal(run(kill),undefined);
  units[5].alive=false;
  assert.equal(run(kill),'allClear');
  units[2].alive=false;
  assert.equal(run(kill),undefined);
  assert.deepEqual(script('shelter').map(([id])=>id),['fiona','eris']);
});

const engine = engineFor('ginka_v6');

test('current LAB and port produce the same terrain, plans, combat log, growth, RNG and result', () => {
  const ref = loadReference(fileURLToPath(new URL('../../lab/ginka-slg-lab-v0.3.0', import.meta.url)));
  const port = loadPort();
  for (const runtime of [ref, port]) runtime.Config.apply(preset);
  for (const stage of [0, 1]) {
    assert.deepEqual(engine.data.STAGES[stage].map, Array.from(ref.STAGES[stage].map));
    for (const seed of [1, 2, 3, 307]) {
      const actual = playChapter(port, stage, seed, seed);
      const expected = playChapter(ref, stage, seed, seed);
      assert.equal(firstDiff(expected.text, actual.text), null);
    }
  }
});

test('milestone power and revised passives match the current LAB for all six allies', () => {
  const ref = loadReference(fileURLToPath(new URL('../../lab/ginka-slg-lab-v0.3.0', import.meta.url)));
  ref.Config.apply(preset);
  for (const stage of [0, 1, 2, 4]) {
    const make = (core: typeof engine.core) => core.createBattle(stage, core.standardRoster(stage), 1);
    const st = make(engine.core), baseline = make(ref.core);
    assert.equal(st.units.length, baseline.units.length);
    for (const [i, unit] of st.units.entries()) {
      assert.equal(engine.core.atkBase(unit), ref.core.atkBase(baseline.units[i]));
      if (unit.team !== 'player') continue;
      const j = st.units.findIndex((other) => other.team === 'enemy');
      const foe = st.units[j], other = baseline.units[j], ally = baseline.units[i];
      for (const attacking of [true, false]) {
        const ours = engine.core.forecast(st, attacking ? unit : foe, attacking ? foe : unit);
        const theirs = ref.core.forecast(baseline, attacking ? ally : other, attacking ? other : ally);
        assert.deepEqual(ours, JSON.parse(JSON.stringify(theirs)));
      }
    }
  }
  assert.equal(engine.data.CHARS.mina.passive?.id, 'snipeCrit');
  assert.equal(engine.data.CHARS.rosa.passive?.id, 'evade');
});

test('chapter two uses the LAB chapter roster for each ally without victory growth', () => {
  const state = newCampaign(CAMPAIGNS.main, CHARACTERS);
  const start = () => openEncounter(1, state, undefined, 307).raw().units
    .filter(u => u.team === 'player')
    .map(u => [u.id, u.lv, u.exp, u.maxhp, u.pow, u.skl, u.spd, u.def, u.res]);
  const expected = [
    ['lilia', 3, 0, 25, 12, 8, 9, 8, 3],
    ['mina', 3, 0, 20, 12, 9, 8, 4, 2],
    ['eris', 2, 50, 17, 5, 4, 6, 1, 7],
  ];
  assert.deepEqual(start(), expected);
  const first = state.chapters.ep01.battles['ep01-east-farm'];
  first.rewarded = true;
  first.firstGrowth = { lilia: { level: 2, exp: 37,
    stats: { maxHp: 25, atk: 11, skill: 8, speed: 8, def: 8, res: 3 } } };
  assert.deepEqual(start(), [['lilia', 2, 37, 25, 11, 8, 8, 8, 3], ...expected.slice(1)]);
});

test('an in-progress v5-B preview resumes with its original power and rules', () => {
  const campaign = newCampaign(CAMPAIGNS.main, CHARACTERS);
  const old = openEncounter(0, campaign, undefined, 307, 'v5-B');
  old.apply({type:'endPhase'});
  const snapshot = old.snapshot();
  assert.deepEqual(openEncounter(0, campaign, snapshot, 1, 'v5-B').snapshot(), snapshot);
  assert.throws(() => openEncounter(0, campaign, snapshot));
});

test('ginka_v6: six ally joins, six enemy rosters and reinforcement turns', () => {
  assert.deepEqual(
    Object.entries(campaignCharacters.ginka_v6).map(([id, c]) => [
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
for (const rules of ['ginka_v6', 'ginka_v7'] as const) test(rules + ' combat snapshots, victory, growth carry, duplicate wins and chapter two', () => {
  const engine = engineFor(rules);
  const main = CAMPAIGNS.main;
  let state = newCampaign(main, CHARACTERS);
  for (const stage of [0, 1] as Episode[]) {
    const chapter = stage === 0 ? EP01_LEGACY : EP02_LEGACY;
    const progress = {
      rules,
      scene: stage === 0 ? 7 : 4,
      line: 0,
      ...(stage === 0 ? { minaTemporaryAlly: true } : { mode: 'battle' }),
    };
    state = applyLegacy(state, main, CHARACTERS, chapter, progress);
    let battle = openEncounter(stage, state, undefined, 307, rules);
    if (stage === 1) {
      assert.equal(rulesForChapterStart(state, 1), rules);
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
      battle = openEncounter(stage, state, JSON.parse(JSON.stringify(snap)), 1, rules);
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
  const start = { rules: 'ginka_v7', scene: 7, line: 0, minaTemporaryAlly: true };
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

test('古橋の試遊は本編の地形を変えず、8ターンの防衛と味方全滅を判定する', () => {
  const original = [...campaignEngine.data.STAGES[2].map];
  const {core} = bridgeReviewEngine(campaignEngine.cfg);
  const battle = core.createBattle(2, core.standardRoster(2), 1);
  assert.deepEqual(campaignEngine.data.STAGES[2].map, original);
  assert.equal(core.terrain(battle, 7, 4).name, '古橋');
  assert.deepEqual(battle.units.filter(u => u.team === 'player').map(u => u.id).sort(),
    ['eris', 'fiona', 'lilia', 'mina']);
  battle.turn = 8;
  assert.equal(core.outcome(battle), null);
  battle.turn = 9;
  assert.equal(core.outcome(battle), 'win');
  battle.turn = 7;
  for (const unit of battle.units) if (unit.team === 'player') unit.alive = false;
  assert.equal(core.outcome(battle), 'lose');
});

test('森の養蜂場はLAB第4話の配置・地形効果を維持し、増援込みの敵全滅と味方全滅を判定する', () => {
  const {core} = apiaryEngine(campaignEngine.cfg);
  const battle = core.createBattle(3,core.standardRoster(3),307);
  const lab = campaignEngine.core.createBattle(3,campaignEngine.core.standardRoster(3),307);
  assert.equal(lab.stage.objective,'seize');
  assert.equal(battle.stage.objective,'rout');
  assert.deepEqual(battle.units,lab.units);
  assert.deepEqual(battle.stage.map,lab.stage.map);
  assert.deepEqual(battle.stage.reinforce,lab.stage.reinforce);
  assert.equal(core.alive(battle,'player').length,5);
  assert.equal(core.alive(battle,'enemy').length,11);
  assert.equal(core.terrain(battle,2,0).name,'木柵');
  assert.equal(campaignEngine.core.terrain(lab,2,0).name,'民家');
  for (let y=0;y<battle.h;y++) for (let x=0;x<battle.w;x++) {
    const tile = core.terrain(battle,x,y);
    assert.deepEqual(tile,{...campaignEngine.core.terrain(lab,x,y),name:tile.name});
  }
  const lord = core.lord(battle);
  Object.assign(lord,{x:14,y:1});
  assert.equal(core.canSeize(battle,lord),false);
  battle.bossDefeated = true;
  core.alive(battle,'enemy').find(u => u.boss)!.alive=false;
  lord.alive = false;
  assert.equal(core.outcome(battle),null);
  for (const u of core.alive(battle,'enemy')) u.alive=false;
  battle.turn=4;
  assert.equal(core.outcome(battle),null);
  battle.turn=5;
  const reinforcements=core.spawnReinforcements(battle);
  assert.equal(reinforcements.length,2);
  reinforcements[0].alive=false;
  assert.equal(core.outcome(battle),null);
  reinforcements[1].alive=false;
  assert.equal(core.outcome(battle),'win');
  reinforcements[1].alive=true;
  for (const u of core.alive(battle,'player')) u.alive=false;
  assert.equal(core.outcome(battle),'lose');
});

test('峠の蜜蔵はLAB第5話の配置・地形・増援を引き継ぎ、大熊撃破で勝利し味方全滅で敗北する', () => {
  const {core} = honeyPassEngine(campaignEngine.cfg);
  const battle = core.createBattle(4,core.standardRoster(4),507);
  const lab = campaignEngine.core.createBattle(4,campaignEngine.core.standardRoster(4),507);
  assert.equal(battle.stage.title,'峠の蜜蔵');
  assert.deepEqual(battle.units,lab.units);
  assert.deepEqual(battle.stage.map,lab.stage.map);
  assert.deepEqual(battle.stage.reinforce,lab.stage.reinforce);
  assert.equal(core.alive(battle,'player').length,6);
  assert.equal(core.alive(battle,'enemy').length,15);
  assert.equal(core.terrain(battle,12,3).name,'回復の泉');
  assert.equal(core.terrain(battle,6,9).name,'回復の泉');
  assert.equal(campaignEngine.core.terrain(lab,0,0).name,'山');
  for (let y=0;y<battle.h;y++) for (let x=0;x<battle.w;x++) {
    const tile = core.terrain(battle,x,y);
    assert.deepEqual(tile,{...campaignEngine.core.terrain(lab,x,y),name:tile.name});
  }
  const bear = battle.units.find(u => u.boss)!;
  assert.deepEqual([bear.id,bear.x,bear.y],['ingrid',12,3]);
  for (const turn of [4,7]) {
    battle.turn = turn;
    assert.equal(core.spawnReinforcements(battle).length,2);
  }
  core.lord(battle).alive=false;
  assert.equal(core.outcome(battle),null);
  bear.alive=false;
  battle.bossDefeated=true;
  assert.equal(core.outcome(battle),'win');
  bear.alive=true;
  battle.bossDefeated=false;
  for (const u of core.alive(battle,'player')) u.alive=false;
  assert.equal(core.outcome(battle),'lose');
});

test('第6話の奇襲は石門まで5マスで一度だけ。出現ターンは攻撃せず、巻き戻しは封鎖も復元する',()=>{
  const engine=forestGateEngine(), {core}=engine;
  const battle=createLabBattle(engine,{stage:5,roster:core.standardRoster(5),seed:617});
  const s=battle.raw(), gate=gateAmbush(engine,s);
  const dawn=battle.snapshot();
  assert.equal(core.alive(s,'enemy').length,16);
  assert.equal(core.terrain(s,8,1).cost,99);
  assert.equal(gate.approached(s),false);
  const lilia=core.lord(s);
  Object.assign(lilia,{x:8,y:7});
  assert.equal(gate.approached(s),false);
  // Clear sentries, then check that previewing the move leaves the gate dormant.
  s.units=s.units.filter(u=>u.team==='player');
  const cmd={type:'wait' as const,unit:lilia.uid,to:{x:8,y:6}};
  assert.ok(battle.check(cmd).ok);
  assert.equal(gate.approached(s),false);
  assert.ok(battle.apply(cmd).ok);
  assert.equal(gate.approached(s),true);
  const wolf=gate.reveal(s);
  assert.equal(gate.reveal(s),wolf);
  assert.equal(gate.approached(s),false);
  assert.equal(core.terrain(s,8,1).cost,1);
  Object.assign(lilia,{x:8,y:2});
  const dusk=battle.snapshot();
  assert.equal(enemyThreats(core,s).get(wolf)?.size,0);
  const phase=battle.apply({type:'endPhase'});
  assert.ok(phase.ok && !phase.events.some(e=>e.type==='strike'));
  assert.equal(core.planEnemy(s,wolf).target,lilia);
  assert.ok(enemyThreats(core,s).get(wolf)?.has(core.key(8,2)));
  const restored=restoreLabBattle(engine,dusk).raw();
  assert.ok(gate.restore(restored));
  assert.equal(core.planEnemy(restored,restored.units.find(u=>u.boss)!).target,null);
  wolf.alive=false;s.bossDefeated=true;
  assert.equal(gate.approached(s),false);
  assert.equal(core.outcome(s),'win');
  assert.equal(battle.check({type:'seize',unit:lilia.uid,to:{x:8,y:1}}).ok,false);
  const earlier=restoreLabBattle(engine,dawn).raw();
  assert.equal(gate.restore(earlier),false);
  assert.equal(core.terrain(earlier,8,1).cost,99);
  assert.equal(gate.reveal(earlier).alive,true);
});

test('第6話はLABの三経路・増援と地形効果を保ち、魔狼撃破で即勝利', () => {
  const engine = forestGateEngine();
  const {core} = engine;
  assert.equal(engine.data.STAGES.length,15);
  const battle = createLabBattle(engine,{stage:5,roster:core.standardRoster(5),seed:607});
  const s = battle.raw();
  const lab = campaignEngine.core.createBattle(5,campaignEngine.core.standardRoster(5),607);
  assert.deepEqual(s.stage.map,lab.stage.map);
  assert.deepEqual(s.units,lab.units);
  assert.deepEqual(s.stage.reinforce,lab.stage.reinforce);
  assert.equal(core.alive(s,'player').length,6);
  assert.equal(core.alive(s,'enemy').length,17);
  assert.equal(core.terrain(s,7,9).name,'回復の泉');
  assert.equal(core.terrain(s,7,8).name,'森の土道');
  assert.equal(core.terrain(s,8,1).name,'街道の石門');
  assert.equal(campaignEngine.core.terrain(lab,8,1).name,'玉座');
  for (let y=0;y<s.h;y++) for (let x=0;x<s.w;x++) {
    const tile = core.terrain(s,x,y);
    assert.deepEqual(tile,{...campaignEngine.core.terrain(lab,x,y),name:tile.name});
  }
  for (const [turn,count] of [[4,2],[7,1]]) {
    s.turn=turn;
    assert.equal(core.spawnReinforcements(s).length,count);
  }
  const wolf = s.units.find(u=>u.boss)!;
  assert.deepEqual([wolf.id,wolf.x,wolf.y],['helga',8,1]);
  const lilia=core.lord(s);
  Object.assign(lilia,{x:8,y:2,pow:99,skl:99});
  wolf.hp=1;
  assert.equal(s.stage.objective,'boss');
  assert.ok(battle.apply({type:'attack',unit:lilia.uid,target:wolf.uid,to:{x:8,y:2}}).ok);
  assert.equal(s.result,'win');
  assert.ok(core.alive(s,'enemy').length>0);
});

test('第7話はLABの渓谷の2本の橋、配置と5ターン目の増援を維持する', () => {
  const engine=mistFerryEngine(), {core}=engine;
  const battle=createLabBattle(engine,{stage:6,roster:core.standardRoster(6),seed:707});
  const state=battle.raw(), ref=createEngine(v8).core;
  const lab=ref.createBattle(6,ref.standardRoster(6),707);
  assert.deepEqual(state.stage.map,lab.stage.map);
  assert.deepEqual(state.units,lab.units);
  assert.deepEqual(state.stage.reinforce,lab.stage.reinforce);
  assert.equal(core.alive(state,'player').length,6);
  assert.equal(core.alive(state,'enemy').length,11);
  for(let y=0;y<state.h;y++) for(let x=0;x<state.w;x++) {
    const terrain=core.terrain(state,x,y);
    assert.deepEqual(terrain,{...ref.terrain(lab,x,y),name:terrain.name});
    if(x===7 || x===8) {
      const bridge=y===3 || y===7;
      assert.equal(terrain.name,bridge?'吊り橋':'渓谷（進入不可）');
      assert.equal(terrain.cost,bridge?1:99);
    }
  }
  for(const u of core.alive(state,'enemy')) u.alive=false;
  assert.equal(core.outcome(state),null);
  state.turn=5;
  assert.equal(core.spawnReinforcements(state).length,2);
  assert.deepEqual(core.alive(state,'enemy').map(u=>[u.id,u.x,u.y]),[['cavalry',15,3],['cavalry',15,7]]);
  for(const u of core.alive(state,'enemy')) u.alive=false;
  assert.equal(core.outcome(state),'win');
});

test('第10話で前衛が連続して倒れた後のセレナへの攻撃も事前に警告する', () => {
  const engine = marshEngine(), {core} = engine;
  const battle = createLabBattle(engine,{stage:9,roster:core.standardRoster(9),seed:42});
  const s = battle.raw();
  assert.ok(battle.apply({type:'wait',unit:'serena',to:{x:1,y:4}}).ok);
  const tile = core.key(1,4);
  for (let t=1;t<=3;t++) {
    assert.ok([...enemyThreats(core,s).values()].every(tiles=>!tiles.has(tile)));
    assert.ok(battle.apply({type:'endPhase'}).ok);
  }
  const snapshot = battle.snapshot();
  const wolf = s.units.find(u=>u.uid==='wolf#15')!;
  // The route crosses Mina and Eris. It is closed at the start of the phase.
  assert.ok(!core.threatTiles(s,wolf).has(tile));
  for (const playersOnly of [false,true]) {
    assert.ok(enemyThreats(core,s,playersOnly).get(wolf)?.has(tile));
  }
  const defended = {...s, units:s.units.map(u=>u.team==='player'?{...u,hp:999,maxhp:999}:u)};
  assert.ok(!enemyThreats(core,defended).get(wolf)?.has(tile));
  assert.deepEqual(battle.snapshot(),snapshot);
  const result = battle.apply({type:'endPhase'});
  assert.ok(result.ok);
  assert.ok(result.events.some(e=>e.type==='strike' && e.attacker===wolf.uid && e.target==='serena'));
});

test('第13話「金枝の渡し」はLABの二本の橋・初期配置・増援を保ち、泉の金枝の疾風鹿を撃破すると勝利する', () => {
  const engine = goldenCrossingEngine(), {core} = engine;
  const battle = createLabBattle(engine,{stage:12,roster:core.standardRoster(12),seed:1313});
  const s = battle.raw(), ref = createEngine(v8).core;
  const lab = ref.createBattle(12,ref.standardRoster(12),1313);
  assert.deepEqual(s.stage.map,lab.stage.map);
  assert.deepEqual(s.units,lab.units);
  assert.deepEqual(s.stage.reinforce,lab.stage.reinforce);
  assert.equal(core.alive(s,'player').length,6);
  assert.equal(core.alive(s,'enemy').length,12);
  for (let y=0;y<s.h;y++) for (let x=0;x<s.w;x++) {
    const tile = core.terrain(s,x,y);
    assert.deepEqual(tile,{...ref.terrain(lab,x,y),name:tile.name});
    if (x>=5 && x<=10) assert.equal(tile.cost,y===4 || y===8 ? 1 : 99);
  }
  const boss = s.units.find(u=>u.boss)!;
  assert.deepEqual([boss.id,boss.x,boss.y],['sieglinde',13,5]);
  assert.equal(core.terrain(s,13,5).heal,.2);
  s.turn=3;
  assert.deepEqual(core.spawnReinforcements(s).map(u=>u.id),['cavalry','cavalry']);
  s.turn=6;
  assert.deepEqual(core.spawnReinforcements(s).map(u=>u.id),['berserker','berserker']);
  const lilia=core.lord(s);
  Object.assign(lilia,{x:12,y:5,pow:99,skl:99});
  boss.hp=1;
  assert.equal(s.stage.objective,'boss');
  assert.ok(battle.apply({type:'attack',unit:lilia.uid,target:boss.uid,to:{x:12,y:5}}).ok);
  assert.equal(s.result,'win');
  assert.ok(core.alive(s,'enemy').length>0);
});

test('第12話はLABと同じ森と配置で始まり、第7ターンの増援を含む全滅で勝利する', () => {
  const engine = starfireEngine(), {core} = engine;
  const s = createLabBattle(engine,{stage:11,roster:core.standardRoster(11),seed:1212}).raw();
  const ref = createEngine(v8).core, lab = ref.createBattle(11,ref.standardRoster(11),1212);
  assert.deepEqual(s.stage.map,lab.stage.map);
  assert.deepEqual(s.units,lab.units);
  assert.deepEqual(s.stage.reinforce,lab.stage.reinforce);
  assert.equal(core.alive(s,'player').length,6);
  assert.equal(core.alive(s,'enemy').length,14);
  for (const [turn,id] of [[3,'wolf'],[4,'berserker'],[5,'merc'],[7,'wolf']] as const) {
    for (const enemy of core.alive(s,'enemy')) enemy.alive=false;
    assert.equal(core.outcome(s),null);
    s.turn=turn;
    assert.deepEqual(core.spawnReinforcements(s).map(u=>u.id),[id,id]);
    assert.equal(core.outcome(s),null);
  }
  for (const enemy of core.alive(s,'enemy')) enemy.alive=false;
  assert.equal(core.outcome(s),'win');
});

test('第11話はLABの地形・配置・増援を保ち、苔冠の岩鎧獣の撃破で即勝利', () => {
  const engine = gardenEngine(), {core} = engine;
  const battle = createLabBattle(engine,{stage:10,roster:core.standardRoster(10),seed:1111});
  const s = battle.raw(), ref = createEngine(v8).core;
  const lab = ref.createBattle(10,ref.standardRoster(10),1111);
  assert.deepEqual(s.stage.map,lab.stage.map);
  assert.deepEqual(s.units,lab.units);
  assert.deepEqual(s.stage.reinforce,lab.stage.reinforce);
  assert.equal(core.alive(s,'player').length,6);
  assert.equal(core.alive(s,'enemy').length,15);
  for (let y=0;y<s.h;y++) for (let x=0;x<s.w;x++) {
    const tile=core.terrain(s,x,y);
    assert.deepEqual(tile,{...ref.terrain(lab,x,y),name:tile.name});
  }
  const boss = s.units.find(u=>u.boss)!;
  assert.deepEqual([boss.id,boss.x,boss.y],['margit',14,1]);
  assert.equal(core.terrain(s,14,1).name,'苔の祭壇');
  s.turn=4;
  assert.deepEqual(core.spawnReinforcements(s).map(u=>u.id),['cavalry','cavalry']);
  s.turn=7;
  assert.deepEqual(core.spawnReinforcements(s).map(u=>u.id),['knight','soldier']);
  const lilia=core.lord(s);
  Object.assign(lilia,{x:14,y:2,pow:99,skl:99});
  boss.hp=1;
  assert.equal(s.stage.objective,'boss');
  assert.ok(battle.apply({type:'attack',unit:lilia.uid,target:boss.uid,to:{x:14,y:2}}).ok);
  assert.equal(s.result,'win');
  assert.ok(core.alive(s,'enemy').length>0);
});

test('第10話の白姫の泉はLABの地形・配置・増援を保ち、狐火の白姫の撃破で勝利する', () => {
  const engine = marshEngine(), {core} = engine;
  const state = createLabBattle(engine,{stage:9,roster:core.standardRoster(9),seed:1010}).raw();
  const ref = createEngine(v8).core;
  const lab = ref.createBattle(9,ref.standardRoster(9),1010);
  assert.deepEqual(state.stage.map,lab.stage.map);
  assert.deepEqual(state.units,lab.units);
  assert.deepEqual(state.stage.reinforce,lab.stage.reinforce);
  for(let y=0;y<state.h;y++) for(let x=0;x<state.w;x++) {
    const tile = core.terrain(state,x,y);
    assert.deepEqual(tile,{...ref.terrain(lab,x,y),name:tile.name});
  }
  const boss = state.units.find(u=>u.boss)!;
  assert.deepEqual([boss.id,boss.x,boss.y],['odile',13,4]);
  assert.equal(core.terrain(state,13,4).heal,.2);
  for(const turn of [3,6]) {
    state.turn=turn;
    assert.deepEqual(core.spawnReinforcements(state).map(u=>u.id),['wolf','wolf']);
  }
  assert.equal(core.outcome(state),null);
  boss.alive=false;
  state.bossDefeated=true;
  assert.equal(core.outcome(state),'win');
});

test('第9話の廃村はLABの地形と配置を保ち、10ターンを生き延びると勝利する', () => {
  const engine = villageEngine(), {core} = engine;
  const state = createLabBattle(engine,{stage:8,roster:core.standardRoster(8),seed:909}).raw();
  const ref = createEngine(v8).core;
  const lab = ref.createBattle(8,ref.standardRoster(8),909);
  assert.deepEqual(state.stage.map,lab.stage.map);
  assert.deepEqual(state.units,lab.units);
  assert.deepEqual(state.stage.reinforce,lab.stage.reinforce);
  assert.equal(core.alive(state,'player').length,6);
  assert.equal(core.alive(state,'enemy').length,10);
  for(let y=0;y<state.h;y++) for(let x=0;x<state.w;x++) {
    const tile = core.terrain(state,x,y);
    assert.deepEqual(tile,{...ref.terrain(lab,x,y),name:tile.name});
  }
  state.turn = 10;
  assert.equal(core.outcome(state),null);
  state.turn++;
  assert.equal(core.outcome(state),'win');
});

test('第8話は15話版LABの山道・配置・増援を維持し、夕星の雪梟の撃破で勝利する', () => {
  const engine=mountainPassEngine(), {core}=engine;
  const battle=createLabBattle(engine,{stage:7,roster:core.standardRoster(7),seed:808});
  const state=battle.raw(), ref=createEngine(v8).core;
  const lab=ref.createBattle(7,ref.standardRoster(7),808);
  assert.deepEqual(state.stage.map,lab.stage.map);
  assert.deepEqual(state.units,lab.units);
  assert.deepEqual(state.stage.reinforce,lab.stage.reinforce);
  assert.equal(core.alive(state,'player').length,6);
  assert.equal(core.alive(state,'enemy').length,14);
  assert.equal(core.terrain(state,13,4).name,'回復の泉');
  assert.equal(core.terrain(state,0,0).cost,3);
  for(let y=0;y<state.h;y++) for(let x=0;x<state.w;x++) {
    const terrain=core.terrain(state,x,y);
    assert.deepEqual(terrain,{...ref.terrain(lab,x,y),name:terrain.name});
  }
  state.turn=4;
  assert.equal(core.spawnReinforcements(state).length,2);
  const boss=state.units.find(u=>u.boss)!;
  assert.deepEqual([boss.id,boss.x,boss.y],['greta',13,4]);
  assert.equal(core.outcome(state),null);
  boss.alive=false;
  state.bossDefeated=true;
  assert.equal(core.outcome(state),'win');
});
