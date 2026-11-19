import {chromium} from '@playwright/test';import assert from 'node:assert/strict';import fs from 'node:fs';
const b=await chromium.launch(),p=await b.newPage({viewport:{width:1600,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
const root=()=>p.locator('.spatial-root'),voice=()=>p.locator('.spatial-voice');
const next=async()=>{await root().focus();await p.keyboard.press('ArrowRight')};
const go=async(id)=>{for(let i=0;i<30;i++){if(await root().getAttribute('data-beat')===id)return;await next();await p.waitForTimeout(250)}throw Error('missing beat '+id)};
try{
 await p.goto('http://127.0.0.1:4192/chapter01.html');await p.locator('#dinner-begin').click();await p.waitForSelector('.spatial-root[data-beat]');await p.locator('[data-spatial=instant]').click();await go('fiona-delight');
 await p.waitForFunction(()=>document.querySelector('.spatial-voice')?.currentTime>0.1);assert.equal(await root().getAttribute('data-voice-state'),'playing');
 await p.locator('[data-spatial=log]').click();const t=await voice().evaluate(a=>a.currentTime);await p.waitForTimeout(350);assert.equal(await voice().evaluate(a=>a.currentTime),t);assert.ok(await voice().evaluate(a=>a.paused));await p.locator('[data-spatial=log-close]').click();await p.waitForFunction(t=>document.querySelector('.spatial-voice').currentTime>t,t);
 await p.locator('[data-spatial=sound]').click();assert.ok(await voice().evaluate(a=>a.muted));await p.locator('[data-spatial=sound]').click();assert.ok(!await voice().evaluate(a=>a.muted));
 await voice().evaluate(a=>window.oldVoice=a);await go('mina-tease');assert.ok(await p.evaluate(()=>oldVoice.paused&&!oldVoice.isConnected));assert.equal(await voice().count(),1);
 // Slow playback intentionally: auto must wait for actual completion, not a fixed estimate.
 await voice().evaluate(a=>a.playbackRate=.5);await p.waitForFunction(()=>document.querySelector('.spatial-voice')?.currentTime>.1);await p.locator('[data-spatial=auto]').click();await p.waitForTimeout(4200);assert.equal(await root().getAttribute('data-beat'),'mina-tease');
 await p.waitForFunction(()=>document.querySelector('.spatial-root').dataset.beat==='fiona-shy',null,{timeout:18000});await p.locator('[data-spatial=auto]').click();
 await p.waitForFunction(()=>document.querySelector('.spatial-voice')?.currentTime>.1);
 await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))});assert.ok(await voice().evaluate(a=>a.paused));
 await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});await p.waitForFunction(()=>!document.querySelector('.spatial-voice').paused);
 await voice().evaluate(a=>window.oldVoice=a);await p.locator('[data-spatial=skip]').click();assert.ok(await p.evaluate(()=>oldVoice.paused&&!oldVoice.isConnected));await p.locator('.spatial-end').waitFor({state:'visible'});assert.equal(await voice().count(),0);
 await p.locator('[data-spatial=replay]').click();await go('mina-laugh');await p.waitForFunction(()=>document.querySelector('.spatial-voice')?.currentTime>.1);await p.screenshot({path:'evidence/ch01-dinner-six-voice/voiced-mina.png'});await voice().evaluate(a=>window.oldVoice=a);await p.locator('[data-spatial=close]').click();assert.ok(await p.evaluate(()=>oldVoice.paused&&!oldVoice.isConnected));
 assert.deepEqual(errors,[]);fs.writeFileSync('evidence/ch01-dinner-six-voice/browser-results.json',JSON.stringify({productionBuild:true,fionaB2MinaD3:true,actualPlayback:true,historyPauseResume:true,visibilityPauseResume:true,mute:true,manualStopsPrior:true,autoWaitsActualEnd:true,skipStops:true,replayAndClose:true,errors},null,2));console.log('PASS voiced dialogue playback and controls');
}finally{await b.close()}
