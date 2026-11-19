import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1672,height:941}});
 const state=()=>page.evaluate(()=>window.s01Debug.snapshot());
 const select=id=>page.locator('[data-unit='+id+']').click();
 const wait=()=>page.locator('#wait').click();
 const undo=()=>page.locator('#cancel').click();
 for(const stage of ['ep01','default','ep02']){
  await page.goto((process.env.EP02_URL||'http://127.0.0.1:4193')+'/stage01.html?story='+stage+'&debug=1');
  await page.waitForFunction(()=>window.s01Debug);
  await select('lilia');
  const start=await state(),actor=start.units.find(u=>u.id==='lilia');
  const to=start.map.find(t=>Math.abs(t.x-actor.x)+Math.abs(t.y-actor.y)===1&&start.reachable.includes(t.x+','+t.y)&&t.screen.y<640);
  await page.mouse.click(to.screen.x,to.screen.y);
  await page.waitForFunction(()=>!s01Debug.snapshot().busy);
  await wait();
  await select('mina');
  await page.mouse.click(850,350,{button:'right'});
  assert.ok((await state()).units.find(u=>u.id==='lilia').acted);
  await undo();
  let s=await state();
  assert.equal(s.selected,actor.id);assert.equal(s.command,'move');
  assert.deepEqual(s.units,start.units);assert.equal(s.pendingMove,null);
  const allies=s.units.filter(u=>u.team==='ally'&&u.joined);
  for(const u of allies){await select(u.id);await wait()}
  assert.equal((await state()).phase,'ally');
  const dialog=page.getByRole('dialog',{name:'敵のフェーズへ'});
  const box=await dialog.boundingBox(),size=page.viewportSize();
  assert.ok(box&&Math.abs(box.x+box.width/2-size.width/2)<2&&Math.abs(box.y+box.height/2-size.height/2)<2);
  if(stage==='default')await undo();else await dialog.getByRole('button',{name:'取消'}).click();
  assert.ok(!await dialog.isVisible());
  s=await state();assert.equal(s.selected,allies.at(-1).id);
  assert.equal(s.units.filter(u=>u.team==='ally'&&u.joined&&!u.acted).length,1);
  await page.waitForTimeout(3200);
  assert.equal((await state()).phase,'ally');
  await wait();
  if(stage==='ep01'){
   for(const seconds of [3,2,1])await dialog.getByText(seconds+'秒後に自動で進みます。',{exact:true}).waitFor({timeout:1800});
  }
  if(stage==='ep02')await dialog.getByRole('button',{name:'今すぐ進む'}).click();
  await page.waitForFunction(()=>s01Debug.snapshot().phase==='enemy');
  assert.ok(await page.locator('#cancel').isDisabled());
  console.log(stage,'undo and phase transition passed');
 }
}finally{await browser.close()}
