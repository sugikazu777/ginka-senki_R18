import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const out='evidence/s01-art-v2';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1672,height:941}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`)});
const state=()=>page.evaluate(()=>window.s01Debug.snapshot());
const idle=()=>page.waitForFunction(()=>window.s01Debug&&!window.s01Debug.snapshot().busy);
const select=async id=>{await page.locator(`[data-unit="${id}"]`).click();assert.equal((await state()).selected,id)};
try{
 await page.goto('http://127.0.0.1:4191/stage01.html?debug=1');await idle();await select('lilia');
 await page.waitForFunction(()=>[...document.querySelectorAll('.card .portrait')].every(i=>i.complete&&i.naturalWidth>0));
 const map=JSON.stringify((await state()).map);
 for(const width of [1672,1280]){
  await page.setViewportSize({width,height:width===1672?941:720});
  assert.equal(JSON.stringify((await state()).map),map,'Resizing must not affect projection or logic');
  const bounds=await page.locator('#cards, #commands, #details').evaluateAll(nodes=>nodes.map(n=>({id:n.id,box:n.getBoundingClientRect().toJSON(),client:n.clientHeight,scroll:n.scrollHeight})));
  for(const item of bounds){assert.ok(item.box.x>=0&&item.box.right<=width+1,`${item.id} horizontal overflow`);assert.ok(item.box.bottom<=(width===1672?941:720)+1,`${item.id} vertical overflow`);assert.ok(item.scroll<=item.client+2,`${item.id} content overflow: ${item.scroll}/${item.client}`)}
  await page.screenshot({path:`${out}/after-${width}.png`});
 }
 await page.setViewportSize({width:1672,height:941});
 await page.locator('[data-panel="settings"]').click();await page.locator('#speed').selectOption('3');await page.locator('#close-drawer').click();
 for(let round=2;round<=3;round++){await page.locator('#end').click();await page.locator('#confirm-yes').click();await idle();assert.equal((await state()).round,round);}
 const joined=(await state()).units.filter(u=>u.team==='ally'&&u.joined);assert.equal(joined.length,6);
 for(const unit of joined){await select(unit.id);assert.equal(await page.locator('#details h2').textContent(),unit.name);assert.ok((await page.locator('#details .health').textContent()).includes(`${unit.hp} / ${unit.maxHp}`));assert.ok((await page.locator('#details .detail-portrait').getAttribute('src')).includes(`portrait-${unit.id}`));}
 await page.screenshot({path:`${out}/after-round3-six-units.png`});
 await page.locator('[data-panel="intel"]').click();await page.locator('#threat').check();await page.locator('#close-drawer').click();await select('lilia');
 await page.screenshot({path:`${out}/after-round3-threats.png`});
 assert.deepEqual(errors,[]);fs.writeFileSync(`${out}/art-results.json`,JSON.stringify({viewports:[1672,1280],joined:joined.map(u=>u.id),mapUnchangedOnResize:true,errors},null,2));
 console.log('Art verification passed: six identities, shared HP, responsive bounds, R3, no missing resources');
}catch(e){await page.screenshot({path:`${out}/art-failure.png`});throw e}finally{await browser.close()}
