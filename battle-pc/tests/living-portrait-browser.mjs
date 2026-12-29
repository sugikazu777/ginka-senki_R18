// Run with Vite, Chrome and real local assets; no persisted campaign state.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.SLG_BASE??'http://127.0.0.1:4486';
const url=base+'/campaign-battle.html?story=ep05&art=floating-honey-pass&demo=selection';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const page=await browser.newPage({viewport:{width:1366,height:792}});
  page.setDefaultTimeout(12000);
  const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  // Vite also serves tiny JS modules exporting the URL of each clip.
  page.on('request',req=>{if(req.resourceType()==='media' && req.url().includes('/battle/portrait/'))requests.push(req.url());});
  const face=page.locator('#details img.detail-portrait');
  const live=page.locator('#details video.living-portrait:visible');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(url);
  await face.waitFor();
  assert.equal(requests.length,0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(()=>document.querySelector('video[data-take="idle"]')?.currentTime>.15);
  assert.deepEqual(await live.evaluate(v=>[v.duration,v.loop,v.muted]),[5,true,true]);
  assert.equal(await face.isVisible(),false);
  const result=await live.evaluate(v=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=64;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(v,0,0,64,64);
    return [ctx.getImageData(63,0,1,1).data[3],ctx.getImageData(32,32,1,1).data[3]];
  });
  assert.ok(result[0]<10 && result[1]>245,'transparent margin and opaque face: '+result);
  const details=page.locator('#details');
  await details.evaluate(d=>d.dataset.condition='hurt');
  await face.waitFor();
  await details.evaluate(d=>d.dataset.condition='well');
  await live.waitFor();
  await face.evaluate(img=>img.dispatchEvent(new Event('flinch')));
  await face.waitFor();
  await live.waitFor();
  assert.ok(requests.length && requests.every(r=>r.includes('idle.webm')));
  // At the initial formation, combo-ready characters keep their special expression.
  for(const uid of ['mina','eris','fiona','rosa','serena']){
    await page.locator('#cards [data-uid="'+uid+'"]').click();
    await page.locator('#details[data-uid="'+uid+'"]').waitFor();
    if(uid==='eris'||uid==='rosa'){
      assert.equal(await details.getAttribute('data-mood'),'trust');
      assert.equal(await live.count(),0);
      await face.evaluate(img=>img.dataset.expression='normal');
    }
    await live.waitFor();
    assert.equal(await live.getAttribute('data-character'),uid==='eris'?'elis':uid);
  }
  await page.goto(url+'&living=party');
  await live.waitFor();
  for(const [uid,id] of Object.entries({mina:'mina',eris:'elis',fiona:'fiona',rosa:'rosa',serena:'serena',lilia:'lilia'})){
    await page.locator('#cards [data-uid="'+uid+'"]').click();
    await page.waitForFunction(hero=>{
      const v=document.querySelector('#details video.living-portrait:not([hidden])');
      return v?.dataset.character===hero && v.currentTime>.2;
    },id);
    assert.equal(await live.count(),1);
    assert.deepEqual(await live.evaluate(v=>[v.duration,v.loop,v.muted,v.dataset.take]),[5,true,true,'idle']);
    assert.ok((await live.evaluate(v=>v.currentSrc)).includes('/'+id+'/battle/portrait/idle.webm'));
    assert.equal(await face.isVisible(),false);
  }
  await page.goto(url+'&living=lilia');
  await live.waitFor();
  await face.evaluate(img=>img.dispatchEvent(new Event('flinch')));
  await page.locator('video[data-take="hurt"]:visible').waitFor();
  await page.locator('video[data-take="idle"]:visible').waitFor();
  await page.locator('#cards [data-uid="mina"]').click();
  await page.locator('#details img[data-character="mina"]').waitFor();
  assert.equal(await live.count(),0);
  await page.locator('#cards [data-uid="lilia"]').click();
  await live.waitFor();
  await page.emulateMedia({reducedMotion:'reduce'});
  await face.waitFor();
  assert.equal(await live.count(),0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/battle/portrait/**',route=>route.request().resourceType()==='media'?route.abort():route.continue());
  await page.goto(url);
  await page.waitForLoadState('networkidle');
  assert.ok(await face.isVisible());
  assert.equal(await live.count(),0);
  assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[]);
  assert.deepEqual(errors,[]);
  console.log('Default idle v2, six party idles, alpha, wounded face, flinch, preview hit, unit switch, reduced motion, fallback and save isolation OK');
}finally{await browser.close()}
