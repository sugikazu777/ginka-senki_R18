import {chromium} from '@playwright/test';import assert from 'node:assert/strict';
const b=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu']});const p=await b.newPage({viewport:{width:1672,height:941}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
const state=()=>p.evaluate(()=>window.s01Debug.snapshot());
const click=async(s,dy=0)=>{const r=await p.locator('#stage').boundingBox();await p.mouse.click(r.x+s.x*r.width/1672,r.y+(s.y+dy)*r.height/941)};
try{
await p.goto('http://127.0.0.1:4191/stage01.html?debug=1');await p.waitForFunction(()=>window.s01Debug);
await p.locator('[data-unit=lilia]').click();await click((await state()).map.find(t=>t.x===4&&t.y===6).screen);await p.waitForFunction(()=>!window.s01Debug.snapshot().busy);
let s=await state();assert.ok(s.pendingMove);assert.equal(s.command,null);const target=s.units.find(u=>u.id==='w1');
await click(s.units.find(u=>u.id==='w2').screen);s=await state();assert.equal(s.selected,'lilia');assert.ok(s.pendingMove);assert.equal(s.preview,undefined);
await click(target.screen,-30);s=await state();assert.equal(s.preview,'w1');assert.equal(s.command,'attack');assert.equal(s.selected,'lilia');assert.equal(s.units.find(u=>u.id==='w1').hp,target.hp);assert.equal(await p.locator('#execute').textContent(),'攻撃');
await p.screenshot({path:'evidence/s01-direct-attack/forecast.png'});
await p.locator('#back').click();assert.ok((await state()).pendingMove);assert.equal((await state()).preview,undefined);
await p.setViewportSize({width:1280,height:720});await click((await state()).units.find(u=>u.id==='w1').screen,-30);
const rect=await p.locator('#forecast').boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=1280&&rect.y>=0&&rect.y+rect.height<=720);
await p.locator('#execute').click();await p.waitForFunction(()=>!window.s01Debug.snapshot().busy);s=await state();assert.ok(s.units.find(u=>u.id==='w1').hp<target.hp);assert.ok(s.units.find(u=>u.id==='lilia').acted);assert.equal(s.pendingMove,null);assert.deepEqual(errors,[]);console.log('PASS direct body click after move, out-of-range protection, preview without damage, back, 1280 layout, attack execution');
}finally{await b.close()}
