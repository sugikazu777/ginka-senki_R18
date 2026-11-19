import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const here=path.dirname(fileURLToPath(import.meta.url));
const evidence=path.resolve(here,'../evidence/terrace56-local-integration-20261019');
fs.mkdirSync(evidence,{recursive:true});
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1920,height:855},deviceScaleFactor:1});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const base=process.env.BATTLE_URL||'http://127.0.0.1:4173/';
const state=()=>page.evaluate(()=>window.battleDebug.snapshot());
const tile=(s,x,y)=>{const value=s.tiles.find(t=>t.x===x&&t.y===y);assert.ok(value,`tile ${x},${y} exists`);return value};
const unit=(s,id=0)=>{const value=s.units.find(u=>u.id===id);assert.ok(value,`unit ${id} exists`);return value};
const shot=name=>page.screenshot({path:path.join(evidence,name),animations:'disabled'});
const evidenceName=(prefix,stage)=>`${prefix}-${stage}-1920x855.png`;
const waitForLoaded=()=>page.waitForFunction(()=>typeof window.battleDebug==='object');
const waitForIdle=()=>page.waitForFunction(()=>!window.battleDebug.snapshot().busy);
const clickPoint=async p=>page.mouse.click(p.x,p.y);

async function moveScenario({side='y',name,start,destination,savePrefix}){
  await page.goto(`${base}?terrace56=1&terrace56-side=${side}&debug=1`);
  await waitForLoaded();
  let s=await state();
  assert.equal(s.terrace56,true);
  assert.deepEqual({x:unit(s).x,y:unit(s).y},start,`${name} starts at its visible test position`);
  if(savePrefix==='y-up')await shot('01-local-experiment-initial-1920x855.png');
  await page.locator('#wait').click();
  await page.waitForFunction(()=>window.battleDebug.snapshot().active===0);
  s=await state();
  assert.equal(unit(s).done,false,`${name}: Lilia is the current actor`);
  const target=tile(s,destination.x,destination.y);
  assert.ok(target.walk,`${name}: destination is walkable`);
  await clickPoint(target.screen);
  s=await state();
  assert.deepEqual({x:s.pending?.x,y:s.pending?.y},destination,`${name}: actual pointer selects the intended destination`);
  await shot(evidenceName(savePrefix,'route-preview'));
  await clickPoint(target.screen);
  await page.waitForTimeout(20);
  await shot(evidenceName(savePrefix,'mid-motion'));
  await page.waitForFunction(({x,y})=>{const s=window.battleDebug.snapshot(),u=s.units.find(u=>u.id===0);return !s.busy&&u.x===x&&u.y===y},{x:destination.x,y:destination.y});
  s=await state();
  assert.deepEqual({x:unit(s).x,y:unit(s).y},destination,`${name}: Lilia arrives at the clicked logical tile`);
  assert.equal(unit(s).moved,true,`${name}: the standard moved flag is used`);
  await shot(evidenceName(savePrefix,'landed'));
  return s;
}

try{
  await page.goto(`${base}?debug=1`);
  await waitForLoaded();
  const normal=await state();
  assert.equal(normal.terrace56,false,'parameterless battle uses the ordinary projection');
  assert.deepEqual({x:unit(normal).x,y:unit(normal).y},{x:3,y:6},'normal Lilia position is unchanged');
  await shot('00-normal-battle-before-1920x855.png');

  let current=await moveScenario({name:'north/south ascent',start:{x:4,y:2},destination:{x:4,y:1},savePrefix:'y-up'});
  const undo=page.locator('#undo-move');
  assert.equal(await undo.isVisible(),true,'undo button is displayed after movement');
  await undo.click();
  await waitForIdle();
  current=await state();
  assert.deepEqual({x:unit(current).x,y:unit(current).y},{x:4,y:2},'undo restores Lilia to the initial H1 tile');
  assert.equal(unit(current).moved,false,'undo restores the pre-move action state');
  assert.equal(current.undoableMoveActor,undefined,'undo reservation is cleared after cancellation');
  await shot('05-after-move-undo-1920x855.png');

  const wallPoints=current.wallHitSamples;
  assert.ok(wallPoints?.east&&wallPoints?.south,'sidewall probes are available in the experiment');
  for(const [face,p] of Object.entries(wallPoints)){
    await clickPoint(p);
    const after=await state();
    assert.equal(after.pending,null,`${face} vertical wall surface is not a selectable tile top`);
  }

  await page.locator('#zoom-in').click();
  await page.mouse.move(945,475);await page.mouse.down();await page.mouse.move(990,505,{steps:8});await page.mouse.up();
  let panned=await state();
  assert.ok(panned.zoom>1&&panned.pan.x!==0&&panned.pan.y!==0,'zoom and pan are active');
  const raised=tile(panned,4,1);
  await clickPoint(raised.screen);
  panned=await state();
  assert.deepEqual({x:panned.pending?.x,y:panned.pending?.y},{x:4,y:1},'zoomed/panned hit test agrees with raised surface projection');
  await page.keyboard.press('Escape');
  assert.equal((await state()).pending,null,'route preview can be cancelled after pan');
  await shot('06-zoom-pan-aligned-hit-1920x855.png');

  await moveScenario({side:'x',name:'east/west ascent',start:{x:6,y:1},destination:{x:5,y:1},savePrefix:'x-up'});
  await moveScenario({side:'down-y',name:'north/south descent',start:{x:4,y:1},destination:{x:4,y:2},savePrefix:'y-down'});
  await moveScenario({side:'down-x',name:'east/west descent',start:{x:5,y:1},destination:{x:6,y:1},savePrefix:'x-down'});

  await page.goto(`${base}?debug=1`);await waitForLoaded();
  const normalAfter=await state();
  assert.equal(normalAfter.terrace56,false,'removing experiment query restores normal mode');
  assert.deepEqual({x:unit(normalAfter).x,y:unit(normalAfter).y},{x:3,y:6});
  await shot('10-normal-battle-after-1920x855.png');
  assert.deepEqual(errors,[],'no browser page errors');
  const result={viewport:'1920x855',world:'1824x864',ordinaryHeightStep:14,experiment:{heightDifference:56,logicalTerraceH2:[[4,0],[5,0],[4,1],[5,1]],neighboringH1:'unchanged at their regular visual lift',logicalMapAndRulesChanged:false,stairs:false,startPresets:{y:[4,2],x:[6,1],'down-y':[4,1],'down-x':[5,1]}},scenarios:['H1 (4,2) → H2 (4,1)','H1 (6,1) → H2 (5,1)','H2 (4,1) → H1 (4,2)','H2 (5,1) → H1 (6,1)'],normalBeforeAfterPreserved:true,undoRestoresPositionAndMovedState:true,wallHitRejected:true,zoomPanHitAligned:true,pageErrors:errors,evidence};
  fs.writeFileSync(path.join(evidence,'terrace56-browser-results.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result,null,2));
}finally{await browser.close()}
