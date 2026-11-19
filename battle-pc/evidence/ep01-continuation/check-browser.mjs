import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const variant=process.argv[2], errors=[];
const b=await chromium.launch({channel:'chrome'});
try {
 const p=await b.newPage({viewport:{width:1440,height:810}});p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{window.voices=[];window.shots={};document.addEventListener('playing',e=>{if(e.target.matches?.('.spatial-voice'))voices.push(document.querySelector('.spatial-root').dataset.beat)},true);
 setInterval(()=>{const r=document.querySelector('.spatial-root'),v=r?.querySelector('video.playing');if(r?.dataset.beat&&v?.readyState>=2&&v.currentTime>.05)shots[r.dataset.beat]=[v.currentSrc.split('/').pop(),v.videoWidth,v.videoHeight,v.muted]},120)});
 await p.goto('http://127.0.0.1:4192/chapter01.html?preview=return');
 const launch=p.getByRole('button',{name:new RegExp(variant==='high'?'^High':variant==='standard'?'Standard':'採用前')});
 await launch.click();await p.locator('[data-beat=s05-13]').waitFor();
 const captures=variant==='high'?Promise.all(['s05-14','s06-03','s06-07','walk-home'].map(async id=>{
  await p.locator('[data-beat="'+id+'"] video.playing').waitFor({timeout:110000});
  await p.waitForTimeout(1200);
  await p.screenshot({path:'evidence/ep01-continuation/browser-'+id+'.jpg',quality:85});
 })):Promise.resolve();
 await p.locator('[data-beat=walk-home]').waitFor({timeout:120000});
 await launch.waitFor({state:'visible',timeout:35000});
 await captures;
 const {voices,shots,storage}=await p.evaluate(()=>({voices,shots,storage:localStorage.length}));
 const expect=['s05-13','s05-14',...Array.from({length:9},(_,i)=>'s06-0'+(i+1))];
 assert.deepEqual(voices,expect);assert.equal(storage,0);assert.deepEqual(errors,[]);
 if(variant!=='original')for(const id of expect.filter(id=>id!=='s06-05')){const group=id.startsWith('s05')?'answer-field':id<'s06-05'?'road':'banter';assert.ok(shots[id]?.[0].includes('return-'+group+'-'+variant),id);assert.equal(shots[id][3],true)}
 assert.ok(shots['walk-home'][0].includes(variant==='original'?'homeward':'return-home-'+variant));assert.ok(shots['s06-05'][0].includes('look-back'));
 fs.writeFileSync('evidence/ep01-continuation/browser-'+variant+'.json',JSON.stringify({voices,shots,storage,errors},null,2));console.log(variant,voices.length,'voices, closing verified');
}finally{await b.close()}
