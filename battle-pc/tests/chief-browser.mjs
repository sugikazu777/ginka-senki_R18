// A real enemy turn in the isolated Honey Pass rehearsal.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=process.env.SLG_BASE??'http://127.0.0.1:4486';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try{
  for(const reducedMotion of ['no-preference','reduce']){
    const page=await browser.newPage({viewport:{width:1366,height:792},reducedMotion});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(18000);
    await page.goto(base+'/campaign-battle.html?story=ep05&art=floating-honey-pass&demo=chief');
    const start=page.locator('.phase-demo-start');
    await start.waitFor();
    await page.waitForLoadState('networkidle');
    await page.evaluate(()=>{
      window.shots=[];
      const observer=new MutationObserver(records=>{
        for(const record of records)for(const n of record.addedNodes){
          if(n.matches?.('.chief-entrance'))window.shots.push(n.querySelector('strong').textContent);
        }
      });
      observer.observe(document.querySelector('#field'),{childList:true});
    });
    await start.click();
    if(reducedMotion==='no-preference'){
      await page.waitForFunction(()=>{
        const band=document.querySelector('.chief-entrance');
        const bear=document.querySelector('.boss .beast-signal');
        return bear && band && document.querySelector('.enemy:not(.boss) .beast-signal') &&
          band.getBoundingClientRect().bottom<bear.parentElement.getBoundingClientRect().top;
      });
      // A canvas accidentally styled like a walking sprite would be hidden here.
      await page.waitForFunction(()=>{
        const wake=document.querySelector('.boss .chief-wake canvas');
        return wake && getComputedStyle(wake).visibility==='visible' &&
          wake.getContext('2d').getImageData(0,190,320,1).data.some(v=>v>0);
      });
      await page.locator('.boss.hunting').waitFor();
    }
    await page.locator('footer:not([inert]) .card').first().waitFor();
    assert.deepEqual(await page.evaluate(()=>window.shots),reducedMotion==='reduce'?[]:['白傷の大熊']);
    assert.equal(await page.locator('.chief-wake,.chief-entrance,.chief-shade,.wolf-sight,.hunting').count(),0);
    assert.match(await page.locator('.boss .map-hp').textContent(),/35\/42/);
    assert.match(await page.locator('[data-unit="lilia"] .map-hp').textContent(),/16\/30/);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('Bear entrance, pack response, ground contact, retaliation and reduced motion OK');
}finally{
  await browser.close();
}
