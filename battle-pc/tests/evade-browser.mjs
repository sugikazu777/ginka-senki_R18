// Run against the local Vite server. The bridge demo uses a real enemy phase.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=process.env.SLG_BASE??'http://127.0.0.1:4485';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const page=await browser.newPage({viewport:{width:1280,height:760}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(18000);
  for(const reduced of [false,true]){
    await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
    await page.goto(base+'/campaign-battle.html?story=ep03&demo=evade');
    const start=page.locator('.phase-demo-start');
    await start.waitFor();
    await page.evaluate(()=>{
      const seen=window.evadeSeen=new Set();
      const watch=()=>{
        const pick=s=>document.querySelector(s);
        const echo=pick('.piece[data-unit="lilia"] .dodge-echo');
        if(echo?.style.opacity>.35 && echo.firstChild.style.maskImage.startsWith('url('))seen.add('echo');
        if(pick('.combat-number.miss')?.textContent==='回避')seen.add('evade');
        if(pick('.reply-mark.riposte')?.textContent==='斬り返し')seen.add('counter');
        if(echo && pick('.reply-mark.riposte'))seen.add('overlap');
      };
      new MutationObserver(watch).observe(document.querySelector('#field'),{childList:true,subtree:true,attributes:true,attributeFilter:['class','style']});
    });
    await start.click();
    await page.locator('footer:not([inert]) .card').first().waitFor();
    const seen=await page.evaluate(()=>Array.from(window.evadeSeen).sort());
    assert.deepEqual(seen,reduced?[]:['counter','echo','evade']);
    assert.match(await page.locator('.piece[data-unit="lilia"] .map-hp').innerText(),/27\/27/);
    assert.match(await page.locator('.piece.enemy .map-hp').innerText(),/10\/21/);
    assert.equal(await page.locator('.dodge-echo,.answer-pose,.reply-mark,.combat-fx').count(),0);
  }
  assert.deepEqual(errors,[]);
  console.log('Evade, counter, damage, reduced motion and cleanup OK');
} finally {await browser.close()}
