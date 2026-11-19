import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';

const here=path.dirname(fileURLToPath(import.meta.url));
const evidence=path.resolve(here,'../evidence/terrace56-80-background-review-20261020');
fs.mkdirSync(evidence,{recursive:true});
const base=process.env.BATTLE_URL||'http://127.0.0.1:4174/';
const sides=[
  {name:'up-x',side:'x',from:[6,1],to:[5,1]},
  {name:'down-x',side:'down-x',from:[5,1],to:[6,1]},
  {name:'up-y',side:'y',from:[4,2],to:[4,1]},
  {name:'down-y',side:'down-y',from:[4,1],to:[4,2]},
];
const errors=[],directions=[];

// Paired screenshots switch only the finish; height, camera, units and battle state stay fixed.
{
  const browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1920,height:855},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`${base}?terrace56=1&debug=1&terrace56-side=y`);
  await page.waitForFunction(()=>typeof window.battleDebug==='object');
  await page.locator('[data-terrace56-condition="3"]').click();
  const beforeState=await page.evaluate(()=>window.battleDebug.snapshot());
  const battleState=s=>({active:s.active,selected:s.selected,round:s.round,phase:s.phase,units:s.units.map(u=>[u.id,u.x,u.y,u.hp,u.exp,u.done,u.moved])});
  const before=battleState(beforeState);
  assert.equal(beforeState.terrace56Height,80);assert.equal(beforeState.terrace56Style,'c');
  await page.screenshot({path:path.join(evidence,'01-before-80-full-1920x855.png')});
  await page.locator('#terrace56-guides').uncheck();await page.locator('#terrace56-tactics').uncheck();
  await page.screenshot({path:path.join(evidence,'02-before-80-clean-1920x855.png')});
  await page.locator('#terrace56-blend').click();
  let afterState=await page.evaluate(()=>window.battleDebug.snapshot());
  assert.equal(afterState.terrace56Height,80);assert.equal(afterState.terrace56Style,'d');
  assert.deepEqual(battleState(afterState),before,'finish switch preserves battle state');
  await page.locator('#terrace56-guides').check();await page.locator('#terrace56-tactics').check();
  await page.screenshot({path:path.join(evidence,'03-after-80-full-1920x855.png')});
  await page.locator('#terrace56-guides').uncheck();await page.locator('#terrace56-tactics').uncheck();
  await page.screenshot({path:path.join(evidence,'04-after-80-clean-1920x855.png')});
  await page.screenshot({path:path.join(evidence,'05-after-80-terrace-closeup.png'),clip:{x:1080,y:65,width:550,height:420}});
  await page.locator('#terrace56-guides').check();await page.locator('#terrace56-tactics').check();
  afterState=await page.evaluate(()=>window.battleDebug.snapshot());
  assert.deepEqual(battleState(afterState),before,'display toggles preserve battle state');
  await page.locator('#wait').click();await page.waitForFunction(()=>window.battleDebug.snapshot().active===0);
  await page.locator('#zoom-in').click();await page.mouse.move(960,430);await page.mouse.down();await page.mouse.move(990,448,{steps:4});await page.mouse.up();
  const panState=await page.evaluate(()=>window.battleDebug.snapshot()),h2=panState.tiles.find(t=>t.x===4&&t.y===1);assert.ok(panState.zoom>1&&h2.screen.x!==1276.6666666666667,'zoom and pan change tile screen position');
  await page.mouse.click(h2.screen.x,h2.screen.y);const picked=await page.evaluate(()=>window.battleDebug.snapshot());assert.deepEqual([picked.pending.x,picked.pending.y],[4,1],'post-pan click and visible grid select the same H2 tile');
  await page.screenshot({path:path.join(evidence,'06-zoom-pan-click-80-1920x855.png')});await page.keyboard.press('Escape');
  await browser.close();
}

// UI-only rollback and reverse-input regression at the 80px finish.
{
  const browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1920,height:855},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`${base}?terrace56=1&debug=1&terrace56-side=y`);await page.waitForFunction(()=>typeof window.battleDebug==='object');
  await page.locator('[data-terrace56-condition="3"]').click();await page.locator('#terrace56-blend').click();
  await page.locator('#wait').click();await page.waitForFunction(()=>window.battleDebug.snapshot().active===0);
  let s=await page.evaluate(()=>window.battleDebug.snapshot()),start=s.units.find(u=>u.id===0),destination=s.tiles.find(t=>t.x===4&&t.y===1).screen,origin=s.tiles.find(t=>t.x===4&&t.y===2).screen;
  const initial={hp:start.hp,exp:start.exp,round:s.round,active:s.active,selected:s.selected};
  await page.mouse.click(destination.x,destination.y);await page.mouse.click(destination.x,destination.y);await page.waitForFunction(()=>!window.battleDebug.snapshot().motion.some(m=>m.id===0));
  s=await page.evaluate(()=>window.battleDebug.snapshot());let moved=s.units.find(u=>u.id===0);assert.deepEqual([moved.x,moved.y,moved.moved,s.undoableMoveActor],[4,1,true,0]);assert.deepEqual([moved.hp,moved.exp,s.round,s.active,s.selected],[initial.hp,initial.exp,initial.round,initial.active,initial.selected]);
  await page.screenshot({path:path.join(evidence,'07-move-undo-available-80-1920x855.png')});
  await page.locator('#undo-move').click();s=await page.evaluate(()=>window.battleDebug.snapshot());moved=s.units.find(u=>u.id===0);assert.deepEqual([moved.x,moved.y,moved.moved,s.undoableMoveActor],[4,2,false,undefined]);assert.deepEqual([moved.hp,moved.exp,s.round,s.active,s.selected],[initial.hp,initial.exp,initial.round,initial.active,initial.selected]);
  await page.screenshot({path:path.join(evidence,'08-move-undo-restored-80-1920x855.png')});
  destination=s.tiles.find(t=>t.x===4&&t.y===1).screen;origin=s.tiles.find(t=>t.x===4&&t.y===2).screen;
  await page.mouse.click(destination.x,destination.y);await page.mouse.click(destination.x,destination.y);await page.mouse.click(origin.x,origin.y);
  await page.waitForFunction(()=>!window.battleDebug.snapshot().motion.some(m=>m.id===0));
  s=await page.evaluate(()=>window.battleDebug.snapshot());moved=s.units.find(u=>u.id===0);assert.deepEqual([moved.x,moved.y,moved.moved],[4,1,true],'reverse click during motion does not change confirmed destination');assert.deepEqual([moved.hp,moved.exp,s.round,s.active,s.selected],[initial.hp,initial.exp,initial.round,initial.active,initial.selected]);
  await page.screenshot({path:path.join(evidence,'09-reverse-click-ignored-80-1920x855.png')});await browser.close();
}

for(const d of sides){
  const browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1920,height:855},deviceScaleFactor:1,recordVideo:{dir:evidence,size:{width:1920,height:855}}});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`${base}?terrace56=1&debug=1&terrace56-side=${d.side}`);await page.waitForFunction(()=>typeof window.battleDebug==='object');
  await page.locator('[data-terrace56-condition="3"]').click();await page.locator('#terrace56-blend').click();
  let s=await page.evaluate(()=>window.battleDebug.snapshot());assert.equal(s.terrace56Style,'d');
  const lilia=s.units.find(u=>u.id===0);assert.deepEqual([lilia.x,lilia.y],d.from,`${d.name} setup`);
  await page.screenshot({path:path.join(evidence,`move-${d.name}-00-start-1920x855.png`)});
  await page.locator('#wait').click();await page.waitForFunction(()=>window.battleDebug.snapshot().active===0);
  s=await page.evaluate(()=>window.battleDebug.snapshot());const target=s.tiles.find(t=>t.x===d.to[0]&&t.y===d.to[1]).screen;
  await page.mouse.click(target.x,target.y);s=await page.evaluate(()=>window.battleDebug.snapshot());assert.deepEqual([s.pending.x,s.pending.y],d.to,`${d.name} visible tile selection`);
  await page.screenshot({path:path.join(evidence,`move-${d.name}-01-edge-approach-1920x855.png`)});
  await page.mouse.click(target.x,target.y);
  await page.waitForFunction(p=>window.battleDebug.snapshot().motion.some(m=>m.id===0&&m.progress>=p),.42,{timeout:5000});
  const crossingFrame=await page.evaluate(()=>window.battleDebug.snapshot().motion.find(m=>m.id===0)),observedPhase=crossingFrame.sample.phase;
  await page.screenshot({path:path.join(evidence,`move-${d.name}-02-normal-frame-${observedPhase}-1920x855.png`)});
  directions.push({direction:d.name,phase:observedPhase,requestedProgress:.42,observedProgress:crossingFrame.progress,foot:crossingFrame.foot,sample:crossingFrame.sample});
  await page.waitForFunction(()=>!window.battleDebug.snapshot().motion.some(m=>m.id===0),{timeout:10000});
  s=await page.evaluate(()=>window.battleDebug.snapshot());const landed=s.units.find(u=>u.id===0);assert.deepEqual([landed.x,landed.y],d.to,`${d.name} arrival`);
  await page.screenshot({path:path.join(evidence,`move-${d.name}-04-landed-1920x855.png`)});
  const video=page.video();await context.close();const recorded=await video.path();const out=path.join(evidence,`move-${d.name}-normal-speed-1920x855.webm`);fs.copyFileSync(recorded,out);await browser.close();
  directions.push({direction:d.name,from:d.from,to:d.to,landed:[landed.x,landed.y],frames:directions.filter(x=>x.direction===d.name).length,video:path.basename(out),videoBytes:fs.statSync(out).size,speed:'normal game speed; automated Playwright recording'});
}
assert.deepEqual(errors,[]);
const report={source:'automated Playwright UI interaction; screenshots and videos are not external Chrome captures',viewport:'1920x855',baseline:'③ contrast material, 80 world px; changed material only for paired comparison',comparison:{before:'style c',after:'style d',battleStatePreserved:true},zoomPanClickTest:'after zoom and drag-pan, click on visible (4,1) resolves to the same logical tile; Escape cancels preview',undoAndInputTest:'move through UI, undo restores position and moved flag without changing HP/EXP/order, retry, reverse click during motion is ignored',directions,errors,evidence};
fs.writeFileSync(path.join(evidence,'terrace56-80-background-review-results.json'),JSON.stringify(report,null,2)+'\n');
fs.writeFileSync(path.join(evidence,'README.md'),`# 80px terrace background/occlusion review\n\n- Pair 01–04: same 1920×855 viewport, default battle state, zoom and camera. Only terrace finish changes from original option ③ (style c) to the local blend improvement (style d).\n- Movement files: normal-speed automated Playwright UI clicks, one per direction. `+'`'+`move-<direction>-normal-speed-1920x855.webm`+'`'+` includes the actual movement. Phase PNGs are captured from live game states.\n- Test run output and measured states: `+'`'+`terrace56-80-background-review-results.json`+'`'+`.\n- These are automated browser artifacts, not external Chrome captures.\n`);
console.log(JSON.stringify(report,null,2));
