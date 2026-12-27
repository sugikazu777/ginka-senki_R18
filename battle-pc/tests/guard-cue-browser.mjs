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
    await page.goto(base+'/campaign-battle.html?story=ep03&demo=guard');
    const start=page.locator('.phase-demo-start');
    await start.waitFor();
    await page.evaluate(()=>{
      const seen=window.guardSeen=new Set();
      const watch=()=>{
        const pick=s=>document.querySelector(s);
        if(pick('.piece[data-unit="eris"] .wolf-sight'))seen.add('original target');
        if(pick('.piece[data-unit="fiona"] .wolf-sight'))seen.add('wrong target');
        if(pick('.guard-cue[data-guard="fiona"][data-ward="eris"] .guard-crest'))seen.add('shield');
        if(pick('.guard-hit'))seen.add('impact');
        if(pick('.guard-caption')?.textContent.includes('フィオナがエリスをかばった'))seen.add('caption');
        if(pick('.piece[data-unit="fiona"] .map-hp')?.textContent.includes('25/26'))seen.add('absorbed');
      };
      new MutationObserver(watch).observe(document.querySelector('#field'),{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
    });
    await start.click();
    await page.locator('footer:not([inert]) .card').first().waitFor();
    const seen=await page.evaluate(()=>Array.from(window.guardSeen).sort());
    assert.deepEqual(seen,reduced?['absorbed']:['absorbed','caption','impact','original target','shield']);
    assert.match(await page.locator('.piece[data-unit="eris"] .map-hp').innerText(),/4\/19/);
    assert.equal(await page.locator('.guard-caption,.guard-cue,.guarded-now,.wolf-sight').count(),0);
  }
  assert.deepEqual(errors,[]);
  console.log('Guard, original target, damage, reduced motion and cleanup OK');
} finally {await browser.close()}
