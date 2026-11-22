import {chromium} from '@playwright/test';import assert from 'node:assert/strict';import fs from 'node:fs';
const b=await chromium.launch(),p=await b.newPage();try{
 await p.goto('http://127.0.0.1:4191/chapter01.html');
 const result=await p.evaluate(async()=>{const {DialogueVoice}=await import('/src/adv/spatial/voice.ts');const host=document.createElement('div');document.body.append(host);const v=new DialogueVoice(host);
 v.prepare({src:'/missing-dialogue.wav',durationMs:100});v.start();await new Promise(r=>setTimeout(r,700));const failed=host.dataset.voiceState,finished=v.finished;
 v.prepare({src:'/assets/audio/voices/dinner-v1/fiona-shy.wav',durationMs:1000});host.querySelector('audio').play=()=>Promise.reject(new DOMException('blocked','NotAllowedError'));v.start();await new Promise(r=>setTimeout(r,30));const rejected=v.finished;
 v.prepare({src:'/assets/audio/voices/dinner-v1/fiona-shy.wav',durationMs:1000});const old=host.querySelector('audio');let resolve;old.play=()=>new Promise(r=>resolve=r);v.start();v.stop();resolve();await new Promise(r=>setTimeout(r,30));const stale=old.paused&&!old.isConnected&&v.finished;
 host.remove();return {failed,finished,rejected,stale}});
 assert.equal(result.failed,'failed');assert.ok(result.finished&&result.rejected&&result.stale);fs.writeFileSync('evidence/ch01-dinner-six-voice/failure-results.json',JSON.stringify(result,null,2));console.log('PASS unavailable audio and stale play promise fallback');
}finally{await b.close()}
