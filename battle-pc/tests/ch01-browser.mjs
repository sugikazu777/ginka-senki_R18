import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const story=JSON.parse(fs.readFileSync('src/adv/scenario.json','utf8'));const byId=new Map(story.nodes.map(n=>[n.id,n]));
const out=process.env.CH01_EVIDENCE_DIR||'evidence/ch01-adv';fs.mkdirSync(out,{recursive:true});const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--enable-unsafe-swiftshader']});const page=await browser.newPage({viewport:{width:1672,height:941}});page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
const base=process.env.CH01_URL||'http://127.0.0.1:4191';const seen=[];const captures=new Set();
async function imagesReady(){await page.waitForFunction(()=>Array.from(document.querySelectorAll('.spatial-root.finale[data-node] img')).every(i=>i.complete&&i.naturalWidth>0));}
async function screenshot(name){await imagesReady();await page.waitForTimeout(400);await page.screenshot({path:`${out}/${name}.png`})}
async function readCurrent(){const root=page.locator('.spatial-root.finale[data-node]');const id=await root.getAttribute('data-node');const n=byId.get(id);assert.ok(n);if(n.kind==='dialogue'||n.kind==='narration'){
 const expected=n.text.replaceAll('【プレイヤー名】','テスト従者');
 await page.waitForFunction(s=>document.querySelector('.spatial-dialogue span')?.textContent===s,expected);
 assert.equal(await page.locator('.spatial-dialogue span').textContent(),n.text.replaceAll('【プレイヤー名】','テスト従者'));seen.push(id)}return n}
try{
 await page.goto(`${base}/chapter01.html?debug=1`);await page.locator('#player-name').fill('テスト従者');
 await page.screenshot({path:`${out}/00-title.png`});await page.locator('#begin').click();await page.waitForSelector(".spatial-root.finale[data-node]");
 // Reload/resume restores the current source node and player name.
 await page.locator('.spatial-dialogue').click();const savedId=await page.locator('.spatial-root.finale[data-node]').getAttribute('data-node');await page.reload();await page.locator('#continue').click();await page.waitForSelector('.finale[data-node]');assert.equal(await page.locator('.spatial-root.finale[data-node]').getAttribute('data-node'),savedId);await page.waitForSelector(".spatial-root.finale[data-node]");
 // Restart for complete coverage.
 await page.goto(`${base}/chapter01.html?debug=1`);await page.locator('#begin').click();await page.waitForSelector(".spatial-root.finale[data-node]");
 for(let i=0;i<150&&await page.locator('.spatial-root.finale[data-node]').count();i++){
  const n=await readCurrent();if(n.kind==='choice'){assert.equal(await page.locator('[data-spatial=skip]').getAttribute('aria-pressed'),'false');await screenshot('03-choice');await page.locator('dialog.berna-return[open] button').nth(1).click();continue}
  if(n.kind==='dialogue'&&!captures.has(n.scene)){captures.add(n.scene);await screenshot(`scene-${n.scene}`)}
  if(n.speaker==='elis'&&n.scene==='scene1'&&!captures.has('apron')){captures.add('apron');assert.match(await page.locator('[data-character=elis]').getAttribute('src'),/elis-1/);await screenshot('02-elis-apron')}
  if(n.speaker==='lilia'&&n.expression==='blush'&&!captures.has('log')){captures.add('log');await page.locator('[data-spatial=log]').click();assert.ok((await page.locator('.spatial-log p').count())>2);await screenshot('04-backlog');await page.keyboard.press('Escape');}
  if(n.scene==='optional'&&!captures.has('responsive')){captures.add('responsive');await page.setViewportSize({width:1280,height:720});await screenshot('05-1280x720');assert.ok(await page.locator('.spatial-toolbar').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight));await page.setViewportSize({width:1672,height:941})}
  if(n.next==='battle'){await page.locator('.spatial-dialogue').click();break}await page.locator('.spatial-dialogue').click();
  if(await page.locator('.spatial-root.finale[data-node].adv-leaving').count())break;
 }
 await page.waitForURL('**/stage01.html?story=ch01&debug=1');await page.waitForFunction(()=>window.s01Debug&&!window.s01Debug.snapshot().busy);
 const state=()=>page.evaluate(()=>window.s01Debug.snapshot());assert.equal((await state()).units.filter(u=>u.team==='ally'&&u.joined).length,3);await page.screenshot({path:`${out}/06-battle-start.png`});
 await page.locator('[data-panel=settings]').click();await page.locator('#speed').selectOption('3');await page.locator('#close-drawer').click();
 for(const round of [2,3]){
  await page.locator('#end').click();if(await page.locator('#confirm').isVisible())await page.locator('#confirm-yes').click();await page.waitForSelector(`.spatial-root.finale[data-node][data-scene=round${round}]`,{timeout:30000});assert.equal((await state()).round,round);assert.equal((await state()).busy,true);assert.ok(await page.locator('#end').isDisabled());await page.waitForSelector(".spatial-root.finale[data-node]");await screenshot(`07-round${round}-arrival`);
  while(await page.locator('.spatial-root.finale[data-node]').count()){const n=await readCurrent();if(n.speaker==='rosa'&&!captures.has('rosa-arrival')){captures.add('rosa-arrival');await screenshot('09-rosa-arrival')}await page.locator('.spatial-dialogue').click()}
  await page.waitForFunction(()=>!window.s01Debug.snapshot().busy);const s=await state();assert.equal(s.units.filter(u=>u.team==='ally'&&u.joined).length,round===2?5:6);
  for(const id of round===2?['serena','elis']:['rosa']){await page.locator(`[data-unit=${id}]`).click();assert.equal((await state()).selected,id);assert.ok(await page.locator('#move').isEnabled());assert.ok(!(await state()).units.find(u=>u.id===id).acted)}
  await page.screenshot({path:`${out}/08-round${round}-playable.png`});
 }
 const expected=story.nodes.filter(n=>['dialogue','narration'].includes(n.kind)).map(n=>n.id);assert.deepEqual([...new Set(seen)].sort(),expected.sort());
 // Skip stops at the optional choice. Direct route bypasses courtyard and reaches scene 2.
 await page.goto(`${base}/chapter01.html`);await page.locator('#begin').click();await page.waitForSelector('.finale[data-node]');await page.locator('[data-spatial=skip]').click();await page.waitForSelector('dialog.berna-return[open]:not([hidden])',{timeout:15000});assert.equal(await page.locator('[data-spatial=skip]').getAttribute('aria-pressed'),'false');await page.waitForTimeout(500);assert.ok(await page.locator('dialog.berna-return[open]').isVisible());await page.locator('dialog.berna-return[open] button').first().click();assert.equal(await page.locator('.spatial-root.finale[data-node]').getAttribute('data-scene'),'scene2');await page.locator('[data-spatial=sound]').click();assert.equal(await page.locator('[data-spatial=sound]').getAttribute('aria-pressed'),'true');
 assert.deepEqual(errors,[]);fs.writeFileSync(`${out}/results.json`,JSON.stringify({dialogue:61,narration:21,seen:new Set(seen).size,optionalRoutes:2,arrivalRounds:[2,3],joined:[3,5,6],resume:true,skipStopsAtChoice:true,errors},null,2));console.log('Chapter 1: 82 source text nodes, both branches, battle 3→5→6, resume/backlog/skip/mute passed');
}catch(e){await page.screenshot({path:`${out}/failure.png`});throw e}finally{await browser.close()}
