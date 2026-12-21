import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../src/engine';
import { createLabBattle, restoreLabBattle, CAMPAIGNS } from '../src/engine/battle';
import { CHARACTERS, newCampaign } from '../src/engine/campaign-state';
import { campaignEngine, engineFor, openEncounter } from '../src/campaign/encounter';
import { eastRoadEngine } from '../src/campaign/eastRoad';
import { hollowReviewEngine } from '../src/campaign/hollowReview';
import preset from '../../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v7.json';

function setup() {
  const engine = createEngine(campaignEngine.cfg);
  const stage = 5;
  const map = engine.data.STAGES[stage];
  map.map = map.map.map(row => '.'.repeat(row.length));
  const b = createLabBattle(engine, {stage, seed:307, roster:engine.core.standardRoster(stage)});
  const s = b.raw();
  const unit = (id:string) => s.units.find(u=>u.uid===id)!;
  const enemies = s.units.filter(u=>u.team==='enemy');
  s.units.forEach((u,i)=>{ u.x=i%8; u.y=5+Math.floor(i/8); });
  return {b, engine, unit, enemies};
}

for (const [id, expected] of Object.entries({
  lilia:'銀花の号令', mina:'流星の矢', eris:'聖域の祈り', fiona:'不落の大盾', serena:'紅蓮', rosa:'紅椿',
})) test('本編・仮移動からの'+expected+'の予測、発動、復元',()=>{
  const {b,engine,unit,enemies}=setup();
  const u=unit(id), ally=unit(id==='lilia'?'mina':'lilia');
  Object.assign(u,{x:1,y:2});
  Object.assign(ally,{x:2,y:4,acted:true,hp:1});
  Object.assign(enemies[0],{x:id==='mina'?6:id==='serena'?4:3,y:2});
  Object.assign(enemies[1],{x:4,y:3});
  const target=id==='lilia'?ally:['eris','fiona'].includes(id)?u:enemies[0];
  const cmd={type:'art' as const,unit:id,to:{x:2,y:2},target:target.uid};
  const before=b.snapshot();
  assert.ok(b.legalActions().some(c=>c.type==='art'&&c.unit===id&&!c.partner&&c.target===target.uid&&c.to?.x===2&&c.to.y===2));
  const preview=b.predict(cmd)?.art;
  assert.equal(preview?.name,expected);
  assert.deepEqual(b.snapshot(),before);
  const outcome=b.apply(cmd);
  assert.ok(outcome.ok);
  assert.ok(outcome.events.some(e=>e.type==='artUsed'&&e.name===expected));
  assert.ok(outcome.events.some(e=>e.type==='actionEnded'&&e.action==='art'&&e.moved));
  if (id==='lilia') assert.equal(ally.acted,false);
  if (id==='fiona') assert.equal(u.bulwark,true);
  if (id==='eris') assert.ok(outcome.events.some(e=>e.type==='healed'&&e.source==='art'&&e.target===ally.uid));
  if (id==='serena') assert.equal(preview.changes.length,2);
  for (const c of preview.changes) assert.equal(unit(c.unit).hp,c.remaining);
  const saved=restoreLabBattle(engine,JSON.parse(JSON.stringify(b.snapshot())));
  const restored=saved.raw().units.find(v=>v.uid===id)!;
  assert.ok(restored.artUsed && restored.acted);
  assert.equal(engine.core.artOf(restored),null);
});

test('合体奥義は2人分を消費。不正な相方や対象では移動もしない',()=>{
  const {b,unit,enemies}=setup();
  Object.assign(unit('lilia'),{x:1,y:2});
  Object.assign(unit('mina'),{x:2,y:1});
  Object.assign(enemies[0],{x:3,y:2});
  const cmd={type:'art' as const,unit:'lilia',partner:'mina',target:enemies[0].uid,to:{x:2,y:2}};
  const before=b.snapshot();
  for(const bad of [{partner:'lilia'},{partner:'eris'},{target:'mina'},{to:undefined}]){
    assert.equal(b.apply({...cmd,...bad}).ok,false);
    assert.deepEqual(b.snapshot(),before);
  }
  const fc=b.predict(cmd)?.art;
  assert.equal(fc?.name,'銀花流星');
  assert.deepEqual(b.snapshot(),before);
  const outcome=b.apply(cmd);
  assert.ok(outcome.ok);
  assert.equal(enemies[0].hp,fc.changes[0].remaining);
  for(const id of ['lilia','mina']) assert.ok(unit(id).artUsed && unit(id).acted);
  assert.ok(outcome.events.some(e=>e.type==='artUsed'&&e.partner==='mina'));
});

test('変更前のv7の戦闘途中から復元できる。違う設定は拒否し旧版やLABの設定は変更しない',()=>{
  const campaign=newCampaign(CAMPAIGNS.main,CHARACTERS);
  assert.ok(!engineFor('ginka_v6').cfg.rules.art);
  assert.ok(!createEngine(preset).cfg.rules.art);
  for (const stage of [0,1] as const) {
    const make=stage===0?eastRoadEngine:hollowReviewEngine;
    const prev=make(createEngine(preset).cfg);
    const now=make(campaignEngine.cfg);
    const old=openEncounter(stage,campaign,undefined,307,'ginka_v7',prev);
    assert.ok(old.apply({type:'wait',unit:'mina'}).ok);
    const snapshot=old.snapshot();
    const next=openEncounter(stage,campaign,snapshot,307,'ginka_v7',now);
    assert.deepEqual(next.snapshot().state,snapshot.state);
    assert.deepEqual(next.snapshot().rng,snapshot.rng);
    assert.notEqual(next.snapshot().defHash,snapshot.defHash);
    assert.ok(next.legalActions().some(c=>c.type==='art'&&c.unit==='lilia'));
    assert.throws(()=>openEncounter(stage,campaign,{...snapshot,defHash:'bad'},307,'ginka_v7',now),/設定/);
  }
});
