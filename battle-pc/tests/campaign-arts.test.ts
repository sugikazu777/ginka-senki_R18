import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../src/engine';
import { createLabBattle, restoreLabBattle, CAMPAIGNS } from '../src/engine/battle';
import type { ActionCommand, Command } from '../src/engine/battle/api';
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

const isArt = (c: Command): c is ActionCommand => c.type === 'art';
function place(id: string) {
  const ctx=setup(), {unit,enemies}=ctx;
  const u=unit(id), ally=unit(id==='lilia'?'mina':'lilia');
  Object.assign(u,{x:1,y:2});
  Object.assign(ally,{x:2,y:4,acted:true,hp:1});
  Object.assign(enemies[0],{x:id==='mina'?6:id==='serena'?4:3,y:2});
  Object.assign(enemies[1],{x:4,y:3});
  return {...ctx,u,ally};
}

for (const [id, tech, expected] of [
  ['lilia','rally','銀花の号令'], ['mina','meteor2','流星一閃'], ['eris','sanctuary','聖域の祈り'],
  ['fiona','bulwark2','不落の白百合'], ['serena','inferno2','紅蓮の魔方陣'], ['rosa','camellia2','紅椿'],
] as const) test('本編・仮移動からの'+expected+'(改訂版)の予測、発動、復元',()=>{
  const {b,engine,unit,u,ally}=place(id);
  const cmd=b.legalActions().filter(isArt).find(c=>c.unit===id&&c.tech===tech&&!c.partner&&c.to?.x===2&&c.to.y===2);
  assert.ok(cmd,'legalActions に '+expected+' がある');
  assert.equal(b.legalActions().filter(isArt).filter(c=>!c.tech).length,0,'旧版の技は出ない');
  const before=b.snapshot();
  const preview=b.predict(cmd)?.art;
  assert.equal(preview?.name,expected);
  assert.deepEqual(b.snapshot(),before);
  const outcome=b.apply(cmd);
  assert.ok(outcome.ok);
  assert.ok(outcome.events.some(e=>e.type==='artUsed'&&e.name===expected));
  for (const c of preview.changes) assert.equal(unit(c.unit).hp,c.remaining,'予測と結果のHPが同じ');
  if (id==='mina') {
    // 流星一閃: 再移動を決めるまで行動は終わらず、ほかの操作もできない。途中保存からも続けられる
    assert.ok(preview.notes?.includes('ミーナの攻撃は必ず必殺'),'予測に必殺と出る');
    assert.ok(outcome.events.some(e=>e.type==='strike'&&e.attacker==='mina'&&e.crit),'結果も必殺');
    const wait=b.canto();
    assert.equal(wait?.unit,'mina');
    assert.ok(outcome.events.some(e=>e.type==='techNote'&&e.unit==='mina'));
    assert.equal(b.apply({type:'endPhase'}).ok,false);
    assert.equal(b.apply({type:'wait',unit:'eris'}).ok,false);
    const resumed=restoreLabBattle(engine,JSON.parse(JSON.stringify(b.snapshot())));
    assert.deepEqual(resumed.canto(),wait);
    const to=wait.tiles.find(t=>t.x!==u.x||t.y!==u.y)!;
    assert.ok(b.legalActions().every(c=>c.type==='canto'));
    const done=b.apply({type:'canto',unit:'mina',to});
    assert.ok(done.ok);
    assert.ok(done.events.some(e=>e.type==='moved'&&e.unit==='mina'&&e.to.x===to.x&&e.to.y===to.y));
    assert.ok(done.events.some(e=>e.type==='actionEnded'&&e.action==='art'&&e.moved));
    assert.equal(b.canto(),null);
  } else {
    assert.equal(b.canto(),null);
    assert.ok(outcome.events.some(e=>e.type==='actionEnded'&&e.action==='art'&&e.moved));
  }
  if (id==='lilia') assert.equal(ally.acted,false);
  if (id==='fiona') assert.equal(u.bulwark,true);
  if (id==='eris') assert.ok(outcome.events.some(e=>e.type==='healed'&&e.source==='art'&&e.target===ally.uid));
  const saved=restoreLabBattle(engine,JSON.parse(JSON.stringify(b.snapshot())));
  const restored=saved.raw().units.find(v=>v.uid===id)!;
  assert.ok(restored.artUsed && restored.acted);
  assert.equal(engine.core.techOf(restored),null);
});

test('合体奥義(改訂版)は2人分を消費。不正な相方や対象では移動もしない',()=>{
  const {b,unit,enemies}=setup();
  Object.assign(unit('lilia'),{x:1,y:2});
  Object.assign(unit('mina'),{x:2,y:1});
  Object.assign(enemies[0],{x:4,y:2});
  const cmd=b.legalActions().filter(isArt).find(c=>c.unit==='mina'&&c.partner==='lilia'&&c.tech==='C01'&&c.target===enemies[0].uid&&c.to?.x===2&&c.to.y===2)!;
  assert.ok(cmd,'銀花流星を選べる');
  const before=b.snapshot();
  for(const bad of [{partner:'mina'},{partner:'eris'},{target:'lilia'},{tech:'C07'},{to:undefined}]){
    assert.equal(b.apply({...cmd,...bad}).ok,false);
    assert.deepEqual(b.snapshot(),before);
  }
  const fc=b.predict(cmd)?.art;
  assert.equal(fc?.name,'銀花流星');
  assert.ok(fc.notes?.some(n=>n.includes('踏み込む')));
  assert.deepEqual(b.snapshot(),before);
  const outcome=b.apply(cmd);
  assert.ok(outcome.ok);
  for (const c of fc.changes) assert.equal(unit(c.unit).hp,c.remaining);
  for(const id of ['lilia','mina']) assert.ok(unit(id).artUsed && unit(id).acted);
  assert.ok(outcome.events.some(e=>e.type==='artUsed'&&e.partner==='lilia'&&e.name==='銀花流星'));
  assert.ok(outcome.events.some(e=>e.type==='moved'&&e.unit==='lilia'),'リリアの踏み込みが出来事に出る');
});

test('祈りの剣: リリアはもう一度行動でき、エリスは行動を終える',()=>{
  const {b,unit,enemies}=setup();
  Object.assign(unit('lilia'),{x:2,y:2,hp:3});
  Object.assign(unit('eris'),{x:1,y:2});
  Object.assign(enemies[0],{x:3,y:2});
  const cmd=b.legalActions().filter(isArt).find(c=>c.unit==='eris'&&c.partner==='lilia'&&c.tech==='C02'&&!(c.to&&(c.to.x!==1||c.to.y!==2)))!;
  assert.ok(cmd);
  const fc=b.predict(cmd)!.art!;
  assert.ok(b.apply(cmd).ok);
  for (const c of fc.changes) assert.equal(unit(c.unit).hp,c.remaining);
  assert.equal(unit('lilia').hp,unit('lilia').maxhp);
  assert.ok(unit('lilia').artUsed && !unit('lilia').acted);
  assert.ok(unit('eris').artUsed && unit('eris').acted);
  assert.equal(b.legalActions().filter(isArt).filter(c=>c.unit==='lilia').length,0,'リリアの奥義は戻らない');
});

test('技を足す前・旧版の技の時のv7の戦闘途中から復元できる。違う設定は拒否し旧版やLABの設定は変更しない',()=>{
  const campaign=newCampaign(CAMPAIGNS.main,CHARACTERS);
  assert.ok(!engineFor('ginka_v6').cfg.rules.art);
  assert.ok(!createEngine(preset).cfg.rules.art);
  assert.ok(campaignEngine.cfg.rules.art2 && campaignEngine.cfg.rules.combo2);
  for (const rules of [preset.rules, {...preset.rules, art:true, combo:true}])
  for (const stage of [0,1] as const) {
    const make=stage===0?eastRoadEngine:hollowReviewEngine;
    const prev=make(createEngine({...preset, rules}).cfg);
    const now=make(campaignEngine.cfg);
    const old=openEncounter(stage,campaign,undefined,307,'ginka_v7',prev);
    assert.ok(old.apply({type:'wait',unit:'mina'}).ok);
    const snapshot=old.snapshot();
    const next=openEncounter(stage,campaign,snapshot,307,'ginka_v7',now);
    assert.deepEqual(next.snapshot().state,snapshot.state);
    assert.deepEqual(next.snapshot().rng,snapshot.rng);
    assert.notEqual(next.snapshot().defHash,snapshot.defHash);
    assert.ok(next.legalActions().some(c=>c.type==='art'&&c.unit==='lilia'&&c.tech==='rally'));
    assert.throws(()=>openEncounter(stage,campaign,{...snapshot,defHash:'bad'},307,'ginka_v7',now),/設定/);
  }
});
