import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const out='evidence/s01-bgm';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu']});
const page=await browser.newPage({viewport:{width:1672,height:941}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
const state=()=>page.evaluate(()=>window.s01Debug.snapshot().bgm);
try{
 await page.goto('http://127.0.0.1:4191/stage01.html?debug=1');
 await page.waitForFunction(()=>window.s01Debug);
 assert.equal((await state()).state,'locked');
 await page.click('[data-panel=settings]');
 await page.waitForFunction(()=>window.s01Debug.snapshot().bgm.loaded);
 let s=await state();assert.equal(s.state,'running');assert.equal(s.starts,1);assert.equal(s.failed,false);
 await page.locator('#bgm-volume').fill('0');await page.locator('#bgm-volume').dispatchEvent('input');
 assert.equal((await state()).volume,0);
 await page.locator('#bgm-volume').fill('0.35');await page.locator('#bgm-volume').dispatchEvent('input');
 await page.selectOption('#speed','3');await page.click('#close-drawer');
 await page.click('[data-panel=menu]');await page.click('#pause');
 await page.waitForFunction(()=>window.s01Debug.snapshot().bgm.state==='suspended');
 const paused=(await state()).position;await page.waitForTimeout(250);assert.equal((await state()).position,paused);
 await page.click('#pause');await page.waitForFunction(()=>window.s01Debug.snapshot().bgm.state==='running');
 assert.equal((await state()).starts,1);await page.click('#close-drawer');
 await page.click('#end');await page.click('#confirm-yes');
 await page.waitForSelector('.adv-root');
 await page.waitForFunction(()=>window.s01Debug.snapshot().bgm.state==='suspended');
 for(let i=0;i<15&&await page.locator('.adv-next').count();i++){await page.locator('.adv-next').click();await page.waitForTimeout(80)}
 await page.waitForFunction(()=>!document.querySelector('.adv-root')&&window.s01Debug.snapshot().bgm.state==='running');
 assert.equal((await state()).starts,3,'ally source resumes after enemy phase');
 assert.equal((await state()).track,'ally');
 const seam=await page.evaluate(async()=>{
  const meta=await (await fetch('/assets/audio/music/battle/loop.json')).json();
  const c=new OfflineAudioContext(2,48000*.4,48000);
  const buffer=await c.decodeAudioData(await (await fetch('/assets/audio/music/battle/ginka-kaze-full.mp3')).arrayBuffer());
  const source=c.createBufferSource();source.buffer=buffer;source.loop=true;
  source.loopStart=meta.selected.loopStartSeconds;source.loopEnd=meta.selected.loopEndSeconds;
  source.connect(c.destination);source.start(0,source.loopEnd-.12);
  const rendered=await c.startRendering(),data=rendered.getChannelData(0),boundary=Math.round(.12*48000);
  const rms=(a,b)=>Math.sqrt(data.slice(a,b).reduce((n,v)=>n+v*v,0)/(b-a));
  return {duration:buffer.duration,loopEnd:source.loopEnd,sourceEnd:meta.sourceEndSeconds,
   beforeRms:rms(boundary-2400,boundary),afterRms:rms(boundary,boundary+2400),
   boundaryStep:Math.abs(data[boundary]-data[boundary-1]),
   maxStep:Math.max(...data.slice(1).map((v,i)=>Math.abs(v-data[i])))};
 });
 assert.equal(seam.sourceEnd,177.2);assert.ok(Math.abs(seam.duration-seam.loopEnd)<.01);
 assert.equal((await state()).loopStart,0);assert.ok(seam.boundaryStep<.08);assert.ok(seam.maxStep<.25);
 assert.deepEqual(errors,[]);
 await page.click('[data-panel=settings]');await page.screenshot({path:`${out}/settings.png`});
 const result={state:await state(),seam,errors};fs.writeFileSync(`${out}/browser-results.json`,JSON.stringify(result,null,2));console.log(result);
}finally{await browser.close()}
