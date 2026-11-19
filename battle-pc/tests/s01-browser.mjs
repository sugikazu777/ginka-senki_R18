import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const out=process.env.S01_EVIDENCE_DIR||'evidence/s01-20261116';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:process.env.S01_GPU==='d3d11'?['--use-angle=d3d11','--enable-gpu']:[]});const page=await browser.newPage({viewport:{width:1672,height:941}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
const state=()=>page.evaluate(()=>window.s01Debug.snapshot());
async function idle(){for(let i=0;i<12;i++){await page.waitForFunction(()=>window.s01Debug&&(!window.s01Debug.snapshot().busy||document.querySelector('.adv-root')),{},{timeout:25000});if(!await page.locator('.adv-root').count())return;await page.locator('.adv-next').click()}throw new Error('Arrival dialogue did not finish')}
async function clickPoint(p){const box=await page.locator('#stage').boundingBox();await page.mouse.click(box.x+p.x*box.width/1672,box.y+p.y*box.height/941)}
async function cell(x,y){await idle();const s=await state();await clickPoint(s.map.find(t=>t.x===x&&t.y===y).screen);await idle()}
async function target(u){await clickPoint(u.screen)}
async function hoverTarget(u){
 if(!process.env.S01_CHECK_HOVER)return;
 const box=await page.locator('#stage').boundingBox();
 const move=async(dx,dy)=>{await page.mouse.move(box.x+(u.screen.x+dx)*box.width/1672,box.y+(u.screen.y+dy)*box.height/941);await page.waitForTimeout(100)};
 await move(0,0);assert.equal((await state()).focus,u.id,'badge hover');
 await move(55,5);assert.equal((await state()).focus,u.id,'retain target inside occupied cell');
 await page.mouse.move(box.x+10,box.y+500);await page.waitForTimeout(100);assert.equal((await state()).focus,null,'clear after leaving target');
 await move(0,0);
}
async function select(id){await idle();await page.locator(`[data-unit="${id}"]`).click()}
async function end(){await page.locator('#end').click();if(await page.locator('#confirm').isVisible())await page.locator('#confirm-yes').click();await idle()}
try{
 await page.goto(process.env.S01_URL||'http://127.0.0.1:4191/stage01.html?debug=1');await idle();assert.equal(await page.locator('.card').count(),6);
 await page.screenshot({path:`${out}/01-initial.png`});
 await select('celia');assert.ok(await page.locator('#move').isDisabled());
 await select('lilia');await cell(4,7);assert.ok((await state()).pendingMove);await page.locator('#cancel').click();await idle();assert.equal((await state()).units[0].y,8);
 await cell(4,7); // cancel clears command; select again to enter move mode
 await select('lilia');await cell(4,7);await page.locator('#wait').click();assert.ok((await state()).units[0].acted);assert.ok(await page.locator('#move').isDisabled());
 await page.locator('[data-panel="intel"]').click();await page.locator('#threat').check();await page.locator('#close-drawer').click();
 await page.screenshot({path:`${out}/02-overlays.png`});
 await page.locator('[data-panel="settings"]').click();await page.locator('#speed').selectOption('3');await page.locator('#close-drawer').click();
 await end();assert.equal((await state()).round,2);assert.equal((await state()).units.filter(u=>u.team==='ally'&&u.joined).length,5);await page.screenshot({path:`${out}/03-round2.png`});
 await page.setViewportSize({width:1280,height:720});await page.screenshot({path:`${out}/04-1280x720.png`});
 const commandBox=await page.locator('#commands').boundingBox();assert.ok(commandBox.x+commandBox.width<=1280&&commandBox.y+commandBox.height<=720);
 // Real controls only: move, select targets, forecast, confirm, and phase advance.
 let actions=0,intercepts=0,cardHeals=0,listTargets=0;
 page.on('dialog',d=>d.dismiss());
 let handlingInterrupt=false;
 const interval=setInterval(async()=>{if(handlingInterrupt)return;handlingInterrupt=true;try{if(await page.locator('#intercept').isVisible()){await page.locator('#rose-use').click();intercepts++}}catch{}finally{handlingInterrupt=false}},100);
 while((await state()).phase==='ally'&&actions++<85){
  let s=await state();console.log('action',actions,'round',s.round);const allies=s.units.filter(u=>u.team==='ally'&&u.joined&&u.hp>0&&!u.acted);
  if(!allies.length){await end();continue}
  // Spread actions; ranged attackers and healer first, leader last.
  const a=[...allies].sort((a,b)=>(b.skill==='heal'?10:b.range)-(a.skill==='heal'?10:a.range))[0];await select(a.id);s=await state();
  const dist=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y),enemies=s.units.filter(u=>u.team==='enemy'&&u.joined&&u.hp>0);
  if(a.skill==='heal'){
   const wounded=s.units.filter(u=>u.team==='ally'&&u.joined&&u.hp>0&&u.hp<u.maxHp&&dist(a,u)<=3&&dist(a,u)>0).sort((a,b)=>a.hp-b.hp)[0];
   if(wounded){
    await page.locator('#skill').click();await hoverTarget(wounded);await page.locator(`[data-unit="${wounded.id}"]`).click();
    assert.equal((await state()).selected,a.id,'healing card must retain caster');
    assert.equal((await state()).preview,wounded.id);cardHeals++;
    await page.screenshot({path:`${out}/06-heal-target.png`});
    await page.locator('#execute').click();await idle();continue
   }
  }
  const cells=s.reachable.map(k=>{const [x,y]=k.split(',').map(Number);return{x,y}});let best={x:a.x,y:a.y,score:-Infinity};
  for(const p of cells){const targets=enemies.filter(e=>dist(p,e)<=a.range&&dist(p,e)>0);let score=-Math.min(...enemies.map(e=>Math.max(0,dist(p,e)-a.range)))*10-dist(a,p)*.05;if(targets.length)score+=100+Math.max(...targets.map(e=>e.hp<=a.atk-e.def?60:20-e.hp));if(a.id==='lilia')score-=enemies.filter(e=>dist(p,e)<=4).length*3;if(score>best.score)best={...p,score}}
  if(best.x!==a.x||best.y!==a.y){await cell(best.x,best.y);s=await state();assert.ok(s.pendingMove,`move failed ${a.id} ${best.x},${best.y}`)}
  const actor=s.units.find(u=>u.id===a.id),targets=s.units.filter(e=>e.team==='enemy'&&e.joined&&e.hp>0&&dist(actor,e)<=actor.range&&dist(actor,e)>0).sort((a,b)=>a.hp-b.hp);
  if(targets.length){await page.locator(a.skill==='magic'?'#skill':'#attack').click();const before=await state();
   await cell(0,11);assert.equal((await state()).selected,a.id,'empty click retains actor');assert.equal((await state()).command,before.command);
   await page.locator(`[data-unit="${a.id}"]`).click();assert.equal((await state()).command,before.command,'invalid target retains mode');
   await hoverTarget(targets[0]);await page.locator(`[data-target="${targets[0].id}"]`).click();assert.equal((await state()).preview,targets[0].id);listTargets++;
   assert.deepEqual((await state()).badges,before.badges,'HP anchors must not rearrange on target selection');
   await page.locator('#back').click();await target(targets[0]);assert.equal((await state()).preview,targets[0].id,'cell badge selects intended target');
   assert.ok(await page.locator('#forecast').isVisible());
   if(listTargets===1)await page.screenshot({path:`${out}/07-attack-target.png`});await page.locator('#execute').click();await idle()}else await page.locator('#wait').click();
 }
 clearInterval(interval);const final=await state();await page.screenshot({path:`${out}/05-result.png`});assert.equal(final.phase,'victory');assert.ok(cardHeals>0);assert.ok(listTargets>0);assert.equal(errors.length,0,errors.join('\n'));fs.writeFileSync(`${out}/results.json`,JSON.stringify({actions,intercepts,cardHeals,listTargets,round:final.round,phase:final.phase,errors},null,2));console.log({actions,intercepts,cardHeals,listTargets,round:final.round,phase:final.phase,errors});
}catch(e){await page.screenshot({path:`${out}/failure.png`});console.error(JSON.stringify(await state()));throw e}finally{await browser.close()}
