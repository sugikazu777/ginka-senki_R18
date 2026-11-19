import {chromium} from '@playwright/test';import assert from 'node:assert/strict';import fs from 'node:fs';
const browser=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu']});const page=await browser.newPage({viewport:{width:1280,height:720}});const errors=[];page.on('pageerror',e=>errors.push(e.message));const state=()=>page.evaluate(()=>window.s01Debug.snapshot());
try{
 await page.goto('http://127.0.0.1:4191/stage01.html?debug=1');await page.waitForFunction(()=>window.s01Debug);await page.locator('[data-unit=lilia]').click();
 assert.ok(!/\bA[1-6]\b/.test(await page.locator('body').innerText()));
 const before=await state(),footer=await page.locator('footer').boundingBox();
 await page.mouse.move(700,280);await page.mouse.down({button:'right'});await page.mouse.move(620,230,{steps:8});await page.mouse.up({button:'right'});
 const after=await state();assert.ok(after.pan.x<before.pan.x-90&&after.pan.y<before.pan.y-50);assert.equal(after.selected,before.selected);assert.equal(after.pendingMove,null);assert.deepEqual(after.units.map(u=>[u.id,u.x,u.y,u.hp,u.acted]),before.units.map(u=>[u.id,u.x,u.y,u.hp,u.acted]));assert.deepEqual(await page.locator('footer').boundingBox(),footer);
 const box=await page.locator('#stage').boundingBox(),tile=after.map.find(t=>t.x===4&&t.y===7);await page.mouse.click(box.x+tile.screen.x*box.width/1672,box.y+tile.screen.y*box.height/941);await page.waitForFunction(()=>!window.s01Debug.snapshot().busy);assert.ok((await state()).pendingMove,'panned cell click moves actor');
 await page.screenshot({path:'evidence/s01-pan-v7/panned-1280.png'});await page.locator('#cancel').click();await page.waitForFunction(()=>!window.s01Debug.snapshot().busy);assert.equal((await state()).units.find(u=>u.id==='lilia').y,8);
 await page.keyboard.press('Home');assert.deepEqual((await state()).pan,{x:0,y:0});await page.locator('[data-unit=lilia]').click();await page.mouse.move(1250,10);await page.setViewportSize({width:1672,height:941});await page.screenshot({path:'evidence/s01-pan-v7/selected.png'});assert.deepEqual(errors,[]);
 fs.writeFileSync('evidence/s01-pan-v7/pan-results.json',JSON.stringify({rightDrag:true,fixedFooter:true,noRightClickSelection:true,moveAfterPan:true,undoAfterPan:true,homeReset:true,noAllyCodes:true,errors},null,2));
}finally{await browser.close()}
