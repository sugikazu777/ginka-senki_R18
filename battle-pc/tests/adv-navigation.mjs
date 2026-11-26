import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome'});
const base=process.env.GINKA_TEST_URL||'http://127.0.0.1:4286';
async function check(chapter){
 const page=await browser.newPage();
 try{
  const errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  const wolf=chapter==='wolf',ep2=chapter==='ep2';
  await page.goto(base+(ep2?'/chapter02.html':'/chapter01.html'));
  if(ep2){
   await page.evaluate(()=>localStorage.setItem('ginka.ep02.v1',JSON.stringify({scene:1,line:0,mode:'adv',event:'story'})));
   await page.reload();
  }
  const entry=wolf?'#begin':ep2?'#resume':'#episode-begin';
  await page.waitForFunction(selector=>typeof document.querySelector(selector)?.onclick==='function',entry);
  await page.locator(entry).click();
  const root=page.locator(wolf?'.adv-root[data-node]':'.spatial-root[data-beat]');
  await root.waitFor();
  const toolbar=root.locator('nav');
  const labels=['戻る','オート：切','履歴','スキップ','音：入','画像を鑑賞'];
  const buttons=()=>toolbar.locator('button:visible').allTextContents();
  const button=name=>toolbar.getByRole('button',{name,exact:true});
  const beat=()=>root.getAttribute(wolf?'data-node':'data-beat');
  const first=await beat();
  assert.deepEqual(await buttons(),labels);
  await page.mouse.click(14,20);const second=await beat();assert.notEqual(second,first);
  await page.mouse.click(14,20,{button:'right'});assert.equal(await beat(),first);
  await button('画像を鑑賞').click();assert.deepEqual(await buttons(),['ボタン表示']);
  await button('ボタン表示').click();assert.equal(await beat(),first);
  await button('履歴').click();await root.locator('[role=dialog]:visible').waitFor();
  await page.mouse.click(14,20,{button:'right'});assert.equal(await beat(),first);
  await page.mouse.click(14,20);await button('戻る').click();assert.equal(await beat(),first);
  assert.deepEqual(errors,[]);console.log(chapter,'OK');
 }finally{await page.close()}
}
try{await Promise.all(['ep1','ep2','wolf'].map(check))}finally{await browser.close()}
