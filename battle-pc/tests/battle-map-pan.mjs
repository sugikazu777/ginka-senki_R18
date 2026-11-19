import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage({viewport:{width:1672,height:941}});
 const state=()=>p.evaluate(()=>s01Debug.snapshot());
 for(const stage of ['default','ep01','ep02']){
  await p.goto((process.env.EP02_URL||'http://127.0.0.1:4193')+'/stage01.html?debug=1&story='+stage);
  await p.waitForFunction(()=>window.s01Debug);
  await p.locator('[data-unit=mina]').click();
  const initial=await state(),mina=initial.units.find(u=>u.id==='mina');
  for(const button of ['left','right']){
   const {x,y}=mina.screen;
   await p.mouse.move(x,y);await p.mouse.down({button});
   await p.mouse.move(x+40,y+18,{steps:4});
   const moved=await state();
   assert.deepEqual(moved.pan,{x:initial.pan.x+40,y:initial.pan.y+18});
   await p.mouse.move(x,y,{steps:4});await p.mouse.up({button});
   const after=await state();
   assert.deepEqual(after.pan,initial.pan);assert.equal(after.selected,'mina');
   assert.equal(after.pendingMove,null);assert.deepEqual(after.units,initial.units);
   assert.equal(await p.locator('dialog[open]').count(),0);
  }
  for(const [key,dx,dy] of [['ArrowRight',-32,0],['ArrowDown',0,-32],['ArrowLeft',32,0],['ArrowUp',0,32]]){
   const before=await state();await p.keyboard.press(key);const after=await state();
   assert.deepEqual(after.pan,{x:before.pan.x+dx,y:before.pan.y+dy});assert.equal(after.selected,'mina');
  }
  await p.mouse.click(mina.screen.x,mina.screen.y);
  await p.locator('#confirm').waitFor({state:'visible'});await p.keyboard.press('ArrowLeft');assert.deepEqual((await state()).pan,initial.pan);
  await p.locator('#confirm-no').click();
  await p.mouse.click(mina.screen.x,mina.screen.y,{button:'right'});assert.equal((await state()).selected,null);
  const center=mina.screen;
  await p.mouse.move(center.x,center.y);
  await p.mouse.wheel(0,-120);
  await p.waitForFunction(()=>document.querySelector('#zoom-reset').textContent!=='100%');
  const enlarged=(await state()).units.find(u=>u.id==='mina').screen;
  assert.ok(Math.hypot(enlarged.x-center.x,enlarged.y-center.y)<1);
  await p.mouse.click(center.x,center.y);
  assert.equal((await state()).selected,'mina');
  const commands=await p.locator('#commands').boundingBox();
  const controls=await p.locator('.map-zoom').boundingBox();
  assert.ok(controls.y+controls.height<=commands.y+1);
  for(const [id,label] of [['zoom-in','200%'],['zoom-out','80%']]){
   const button=p.locator('#'+id);
   for(let step=0;step<15&&await button.isEnabled();step++)await button.click();
   assert.equal(await button.isEnabled(),false);
   assert.equal(await p.locator('#zoom-reset').textContent(),label);
   assert.deepEqual(await p.locator('#commands').boundingBox(),commands);
   const iconWidths=async()=> (await state()).badges.map(b=>b.iconWidth);
   const baseline=initial.badges[0].iconWidth;
   const gentle=label==='200%'?1.5:.8;
   assert.ok((await iconWidths()).every(w=>Math.abs(w-baseline*gentle)<.01));
   await p.locator('[data-panel=settings]').click();
   await p.locator('#badge-mode').selectOption('map');
   assert.ok((await iconWidths()).every(w=>Math.abs(w-baseline*parseInt(label)/100)<.01));
   await p.locator('#badge-mode').selectOption('fixed');
   assert.ok((await iconWidths()).every(w=>Math.abs(w-baseline)<.01));
   await p.locator('#badge-mode').selectOption('gentle');
   await p.locator('#close-drawer').click();
  }
  await p.locator('#zoom-reset').click();
  assert.equal(await p.locator('#zoom-reset').textContent(),'100%');
  for(let step=0;step<5;step++)await p.locator('#zoom-in').click();
  assert.ok((await state()).badges.every(b=>Math.abs(b.iconWidth-initial.badges[0].iconWidth*1.25)<.01));
  console.log(stage,'passed');
 }
}finally{await browser.close()}
