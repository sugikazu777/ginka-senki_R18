import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const here=path.dirname(fileURLToPath(import.meta.url));
const evidence=path.resolve(here,'../evidence/terrace56-current-regression-20261020');
fs.mkdirSync(evidence,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1920,height:855},deviceScaleFactor:1,recordVideo:{dir:evidence,size:{width:1920,height:855}}});
const page=await context.newPage(),video=page.video(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
const base=process.env.BATTLE_URL||'http://127.0.0.1:4173/';
const state=()=>page.evaluate(()=>window.battleDebug.snapshot());
const unit=(s,id)=>{const v=s.units.find(u=>u.id===id);assert.ok(v,`unit ${id} exists`);return v};
const tile=(s,x,y)=>{const v=s.tiles.find(t=>t.x===x&&t.y===y);assert.ok(v,`tile ${x},${y} exists`);return v};
const click=async p=>page.mouse.click(p.x,p.y);
const shot=name=>page.screenshot({path:path.join(evidence,name),animations:'disabled'});
const waitLoaded=()=>page.waitForFunction(()=>typeof window.battleDebug==='object');
const waitIdle=()=>page.waitForFunction(()=>!window.battleDebug.snapshot().busy);
const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
function assertLabelsReadable(s,label){
  const rects=s.hpLabels.map(h=>({name:h.name,left:h.screen.x-35,right:h.screen.x+35,top:h.screen.y-18,bottom:h.screen.y+12}));
  for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++)assert.equal(intersects(rects[i],rects[j]),false,`${label}: HP tags for ${rects[i].name} and ${rects[j].name} do not overlap`);
  if(s.turnBadge){const badge={left:s.turnBadge.x-s.turnBadge.width/2,right:s.turnBadge.x+s.turnBadge.width/2,top:s.turnBadge.y-s.turnBadge.height/2,bottom:s.turnBadge.y+s.turnBadge.height/2};for(const r of rects)assert.equal(intersects(r,badge),false,`${label}: ${r.name} HP tag does not cover the current actor badge`)}
}

try{
  await page.goto(`${base}?debug=1`);await waitLoaded();
  const normal=await state();assert.equal(normal.terrace56,false);assert.deepEqual({x:unit(normal,0).x,y:unit(normal,0).y},{x:3,y:6});await shot('00-normal-before-1920x855.png');

  await page.goto(`${base}?terrace56=1&terrace56-side=multi-y&debug=1`);await waitLoaded();
  let s=await state();assert.equal(s.terrace56,true);assert.deepEqual({x:unit(s,0).x,y:unit(s,0).y},{x:2,y:2});assertLabelsReadable(s,'initial experiment');await shot('01-overlap-before-adjustment-reference-1920x855.png');
  await page.locator('#wait').click();await page.waitForFunction(()=>window.battleDebug.snapshot().active===0);
  s=await state();assertLabelsReadable(s,'Lilia selected');await shot('02-hp-and-active-layout-1920x855.png');
  const up=tile(s,4,1);await click(up.screen);s=await state();assert.deepEqual({x:s.pending.x,y:s.pending.y},{x:4,y:1});
  assert.equal(s.activePath.length,4,'route uses multiple distinct steps');
  const pathHeights=s.activePath.map(p=>tile(s,p.x,p.y).h);assert.equal(pathHeights[0],pathHeights[1]);assert.equal(pathHeights[1],pathHeights[2]);assert.equal(Math.abs(pathHeights[2]-pathHeights[3]),1,'the final route segment is one level up');
  await shot('03-multitile-route-preview-1920x855.png');await click(up.screen);
  await page.waitForFunction(()=>!window.battleDebug.snapshot().motion.some(m=>m.id===0),{timeout:10000});
  const trace=(await state()).terraceTrace.filter(v=>v.id===0);const flat=trace.find(v=>v.progress>.05&&v.progress<.65&&v.shadow.visible),edge=trace.find(v=>v.progress>.65&&v.progress<.95&&!v.shadow.visible);assert.ok(flat,'a captured rendered frame shows the ground shadow on the flat part');assert.ok(Math.hypot(flat.shadow.x-flat.foot.x,flat.shadow.y-flat.foot.y)<20,'shadow remains anchored near the feet along the flat ground');assert.ok(edge,`a captured rendered frame shows the contact shadow hidden at the raised edge; samples=${trace.map(v=>`${v.progress.toFixed(2)}:${v.shadow.visible}`).join(',')}`);assert.equal(edge.shadow.alpha,0,'contact shadow is fully hidden while the foot crosses the vertical step face');const last=edge.path,upper=last.at(-1),before=last.at(-2),edgeY=145+((upper.x+before.x)/2)*35+((upper.y+before.y)/2)*43-70;assert.ok(edge.foot.y<edgeY-4,`rendered foot clears the upper walk-surface edge before landing; progress=${edge.progress}, footY=${edge.foot.y}, edgeY=${edgeY}`);
  await shot('04-flat-leg-shadow-follows-ground-1920x855.png');await shot('05-shared-edge-crossing-shadow-hidden-1920x855.png');
  await page.waitForFunction(()=>{const s=window.battleDebug.snapshot(),u=s.units.find(v=>v.id===0);return !s.busy&&u.x===4&&u.y===1});s=await state();assertLabelsReadable(s,'after landing');await shot('06-upper-landing-1920x855.png');
  await page.locator('#undo-move').click();await waitIdle();s=await state();assert.deepEqual({x:unit(s,0).x,y:unit(s,0).y},{x:2,y:2});assert.equal(unit(s,0).moved,false);await shot('07-after-undo-1920x855.png');

  await page.goto(`${base}?terrace56=1&terrace56-side=x&debug=1`);await waitLoaded();await page.locator('#wait').click();await page.waitForFunction(()=>window.battleDebug.snapshot().active===0);
  s=await state();const landing=tile(s,5,1);await click(landing.screen);s=await state();assert.deepEqual({x:s.pending.x,y:s.pending.y},{x:5,y:1});await shot('08-combat-up-route-preview-1920x855.png');await click(landing.screen);await waitIdle();s=await state();assert.deepEqual({x:unit(s,0).x,y:unit(s,0).y},{x:5,y:1});assert.equal(unit(s,0).moved,true);assertLabelsReadable(s,'combat landing');await shot('09-combat-upper-landing-1920x855.png');
  const enemyBefore=unit(s,5);assert.equal(enemyBefore.name,'敵弓兵');assert.equal(enemyBefore.hp,17);assert.equal(unit(s,0).atk,10);assert.equal(enemyBefore.def,1);const expectedDamage=Math.max(1,unit(s,0).atk-enemyBefore.def);assert.equal(expectedDamage,9);assert.equal(unit(s,0).exp,0);
  const aim={x:enemyBefore.screen.x,y:enemyBefore.screen.y-45};await click(aim);s=await state();assert.equal(s.enemy,5);assert.match((await page.locator('#stage-guide').innerText()),/9ダメージ/);await shot('10-attack-prediction-9-damage-1920x855.png');
  await click(aim);await page.waitForFunction(()=>{const s=window.battleDebug.snapshot();return !s.busy&&s.active===3});s=await state();assert.equal(unit(s,5).hp,8,'archer HP changes 17 to 8');assert.equal(unit(s,0).exp,10,'Lilia gains 10 EXP for a non-lethal attack');assert.equal(unit(s,0).done,true);assert.equal(s.undoableMoveActor,undefined,'attack commitment clears movement undo');await shot('11-after-attack-hp-exp-1920x855.png');
  await page.locator('#wait').click();await page.waitForFunction(()=>window.battleDebug.snapshot().active===1);await shot('12-celes-turn-1920x855.png');
  const enemyPositions=s=>s.units.filter(u=>u.side==='enemy').map(u=>[u.id,u.x,u.y]);const enemiesBefore=enemyPositions(s);await page.locator('#wait').click();await page.waitForFunction(()=>window.battleDebug.snapshot().phase==='enemy');await shot('13-enemy-phase-1920x855.png');
  await page.waitForFunction(()=>{const s=window.battleDebug.snapshot();return s.phase==='ally'&&s.round===2},{timeout:20000});s=await state();assert.ok(enemyPositions(s).some((p,i)=>p[1]!==enemiesBefore[i][1]||p[2]!==enemiesBefore[i][2]),'at least one enemy moves during the enemy phase');assert.ok(s.log.some(line=>line.includes('ダメージ')),'enemy phase includes a real attack');assert.equal(s.active,2,'next ally phase returns to Fiona, the fastest actor');assertLabelsReadable(s,'round two');const enemyPhaseSummary={roundAfter:s.round,phase:s.phase,nextActor:s.active,enemiesMoved:true,enemyAttackLogged:true};await shot('14-round-two-after-enemy-actions-1920x855.png');
  await page.goto(`${base}?debug=1`);await waitLoaded();s=await state();assert.equal(s.terrace56,false);assert.deepEqual({x:unit(s,0).x,y:unit(s,0).y},{x:3,y:6});await shot('15-normal-after-1920x855.png');assert.deepEqual(errors,[]);
  const result={viewport:'1920x855',experimentOnly:true,scope:'H2 (4,0),(5,0),(4,1),(5,1) and adjacent H1',shadowAssertions:['follows continuous flat segment','hidden at shared-edge wall crossing'],multiTilePath:[[2,2],[3,2],[4,2],[4,1]],undoRestored:true,attack:{target:'敵弓兵',hpBefore:17,damage:expectedDamage,hpAfter:8,liliaExpBefore:0,liliaExpAfter:10},enemyPhase:enemyPhaseSummary,normalModeRestored:true,pageErrors:errors,evidence};
  fs.writeFileSync(path.join(evidence,'terrace56-finalization-results.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
}finally{await context.close();if(video)await video.saveAs(path.join(evidence,'combat-sequence-automated-playwright-1920x855.webm'));await browser.close()}
