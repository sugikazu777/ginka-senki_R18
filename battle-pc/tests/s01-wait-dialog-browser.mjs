import {chromium} from '@playwright/test';import assert from 'node:assert/strict';
const b=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu']});const p=await b.newPage({viewport:{width:1672,height:941}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
const state=()=>p.evaluate(()=>window.s01Debug.snapshot());
try{
await p.goto('http://127.0.0.1:4191/stage01.html?debug=1');await p.waitForFunction(()=>window.s01Debug);await p.locator('[data-unit=lilia]').click();const dest=(await state()).map.find(t=>t.x===4&&t.y===7).screen;
await p.mouse.click(dest.x,dest.y);await p.waitForFunction(()=>!window.s01Debug.snapshot().busy);assert.ok((await state()).pendingMove);assert.equal(await p.locator('#wait-dialog').isVisible(),false);
await p.mouse.click(dest.x,dest.y);await p.locator('#wait-dialog').waitFor({state:'visible'});await p.screenshot({path:'evidence/s01-wait-dialog/dialog.png'});await p.locator('#wait-back').click();let s=await state();assert.ok(s.pendingMove);assert.equal(s.selected,'lilia');assert.equal(s.units[0].y,7);assert.equal(s.units[0].acted,false);
await p.mouse.click(dest.x+18,dest.y+8);await p.locator('#wait-dialog').waitFor({state:'visible'});await p.keyboard.press('Escape');assert.equal(await p.locator('#wait-dialog').isVisible(),false);assert.ok((await state()).pendingMove);
await p.mouse.click(dest.x,dest.y);await p.locator('#wait-yes').click();s=await state();assert.equal(s.pendingMove,null);assert.equal(s.units[0].acted,true);assert.equal(s.units[0].y,7);await p.mouse.click(dest.x,dest.y);assert.equal(await p.locator('#wait-dialog').isVisible(),false);assert.deepEqual(errors,[]);console.log('PASS arrival click, back preserves movement, diamond edge click, Escape, wait commits and cannot repeat');
}finally{await b.close()}
