import {chromium} from '@playwright/test';import assert from 'node:assert/strict';import fs from 'node:fs';
const out='evidence/ch01-dinner';const browser=await chromium.launch(),page=await browser.newPage({viewport:{width:1600,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
const next=async()=>{await page.locator('.spatial-root').focus();await page.keyboard.press('ArrowRight')};
const overlap=(a,b)=>Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));
const audit=async()=>{const r=await page.evaluate(()=>{const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}};return {w:innerWidth,h:innerHeight,bubbles:[...document.querySelectorAll('.spatial-dialogue:not([hidden])')].map(rect),faces:[...document.querySelectorAll('.spatial-actor:not([hidden])')].map(e=>{const r=rect(e);return {x:r.x+r.width*.36,y:r.y+r.height*.025,width:r.width*.28,height:r.height*.25}})}});for(const b of r.bubbles){assert.ok(b.x>=0&&b.y>=70&&b.x+b.width<=r.w+1&&b.y+b.height<r.h-50);for(const f of r.faces)assert.ok(overlap(b,f)<1,JSON.stringify({b,f}))}};
try{
 await page.goto('http://127.0.0.1:4191/chapter01.html');await page.locator('#dinner-begin').click();await page.waitForSelector('.spatial-root[data-beat]');await page.locator('[data-spatial=instant]').click();const beats=[],texts=[];
 for(let i=0;i<13;i++){
  const id=await page.locator('.spatial-root').getAttribute('data-beat');beats.push(id);await page.waitForTimeout(id==='homecoming'?2100:1500);
  for(const id of ['fiona','mina','lilia','serena','elis','celia'])assert.equal(await page.locator(`[data-actor=${id}]`).getAttribute('data-posture'),'sit');
  if(id==='elis-lulu')assert.equal(await page.locator('[data-actor=elis]').getAttribute('data-performance'),'lulu-lift');
  texts.push(await page.locator('.spatial-dialogue span').textContent());await audit();await page.screenshot({path:`${out}/${id}.png`});
  if(['gift','mina-tease','elis-lulu','serena-concern','celia-soup'].includes(id)){for(const [width,height] of [[1280,720],[1920,910],[2560,1080]]){await page.setViewportSize({width,height});await page.waitForTimeout(120);await audit()}await page.setViewportSize({width:1600,height:900})}
  if(id==='serena-concern'){await page.locator('[data-spatial=log]').click();assert.ok((await page.locator('.spatial-log').textContent()).includes('森の魔力'));await page.locator('[data-spatial=log-close]').click()}
  if(id==='home'){await page.waitForTimeout(1900);await page.locator('[data-spatial=log]').click();const opacity=await page.locator('.spatial-fade').evaluate(e=>e.style.opacity);await page.waitForTimeout(300);assert.equal(await page.locator('.spatial-fade').evaluate(e=>e.style.opacity),opacity);await page.locator('[data-spatial=log-close]').click()}
  await next();
 }
 assert.deepEqual(texts.filter(Boolean),['ハンスさんから、今日のお礼ですって','まあ……！','フィオナ、もうおかわりのこと考えてる？','……わかりますか？','わかるよ！','こら、ルル。熱いですよ','……でも、森の魔力は気になりますね','ええ。明日、もう一度調べましょう','そうしましょう。……でも、その前に','隊長、スープが冷めてしまうわ','……そうね。いただきましょう！']);
 await page.locator('.spatial-end').waitFor({state:'visible'});assert.equal(await page.locator('.spatial-fade').evaluate(e=>e.style.opacity),'1');await page.locator('[data-spatial=replay]').click();assert.equal(await page.locator('.spatial-fade').evaluate(e=>e.style.opacity),'0');await page.locator('[data-spatial=skip]').click();await page.locator('.spatial-end').waitFor({state:'visible'});assert.equal(await page.locator('.spatial-fade').evaluate(e=>e.style.opacity),'1');await page.locator('[data-spatial=continue]').click();assert.equal(await page.locator('.spatial-root').count(),0);
 assert.deepEqual(errors,[]);fs.writeFileSync(`${out}/browser-results.json`,JSON.stringify({beats,scriptVerbatim:true,sixSeated:true,luluLift:true,viewports:[1280,1600,1920,2560],faceAvoidance:true,fadePauseResetSkip:true,errors},null,2));console.log('PASS dinner script, six seats, Lulu, layout, fade/pause/skip');
}catch(e){await page.screenshot({path:`${out}/failure.png`});throw e}finally{await browser.close()}
