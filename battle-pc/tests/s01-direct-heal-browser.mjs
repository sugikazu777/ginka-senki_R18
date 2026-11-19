import {chromium} from '@playwright/test';import assert from 'node:assert/strict';
const b=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu']});const p=await b.newPage({viewport:{width:1672,height:941}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
const state=()=>p.evaluate(()=>window.s01Debug.snapshot());
const click=async(s,dy=0)=>{const r=await p.locator('#stage').boundingBox();await p.mouse.click(r.x+s.x*r.width/1672,r.y+(s.y+dy)*r.height/941)};
try{
await p.goto('http://127.0.0.1:4191/stage01.html?debug=1');await p.waitForFunction(()=>window.s01Debug);await p.locator('[data-panel=settings]').click();await p.locator('#speed').selectOption('3');await p.locator('#close-drawer').click();
for(let round=1;round<4;round++){
 await p.locator('#end').click();if(await p.locator('#confirm').isVisible())await p.locator('#confirm-yes').click();
 for(let i=0;i<80;i++){await p.waitForTimeout(200);if(await p.locator('.adv-next').count())await p.locator('.adv-next').click();const s=await state();if(!s.busy&&s.phase==='ally'&&s.round>round)break;}
 const s=await state();if(s.units.some(u=>u.team==='ally'&&u.hp>0&&u.hp<u.maxHp))break;
}
await p.locator('[data-unit=elis]').click();let s=await state();const elis=s.units.find(u=>u.id==='elis');let choice;
for(const t of s.units.filter(u=>u.team==='ally'&&u.id!=='elis'&&u.hp>0&&u.hp<u.maxHp)){
 const tile=s.map.find(c=>s.reachable.includes(`${c.x},${c.y}`)&&(c.x!==elis.x||c.y!==elis.y)&&Math.abs(c.x-t.x)+Math.abs(c.y-t.y)>0&&Math.abs(c.x-t.x)+Math.abs(c.y-t.y)<=3);if(tile){choice={t,tile};break;}
}
assert.ok(choice,'wounded ally reachable by healer');await click(choice.tile.screen);await p.waitForFunction(()=>!window.s01Debug.snapshot().busy);s=await state();assert.equal(s.command,null);assert.ok(s.pendingMove);
const t=s.units.find(u=>u.id===choice.t.id);await click(t.screen,-30);s=await state();assert.equal(s.selected,'elis');assert.equal(s.command,'skill');assert.equal(s.preview,t.id);assert.equal(s.units.find(u=>u.id===t.id).hp,t.hp);assert.equal(await p.locator('#execute').textContent(),'回復');await p.screenshot({path:'evidence/s01-direct-heal/forecast.png'});
await p.locator('#back').click();assert.ok((await state()).pendingMove);await click(t.screen);await p.locator('#execute').click();await p.waitForFunction(()=>!window.s01Debug.snapshot().busy);s=await state();assert.equal(s.units.find(u=>u.id===t.id).hp,Math.min(t.maxHp,t.hp+12));assert.ok(s.units.find(u=>u.id==='elis').acted);assert.equal(s.pendingMove,null);assert.deepEqual(errors,[]);console.log('PASS moved healer direct body click, healing preview, no early HP change, back, healing execution');
}finally{await b.close()}
