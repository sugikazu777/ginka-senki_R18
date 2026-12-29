// Isolated episode 2 rehearsal; all poses use the normal battle presentation.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=process.env.SLG_BASE??'http://127.0.0.1:4486';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  for (const reducedMotion of ['no-preference','reduce']) {
    const page=await browser.newPage({viewport:{width:1366,height:792},reducedMotion});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+'/campaign-battle.html?story=ep02&art=floating-hollow&demo=beasts');
    const button=page.locator('.phase-demo-start');
    await button.waitFor();
    await page.waitForLoadState('networkidle');
    await page.evaluate(()=>{
      window.poses=[];
      const seen=new Set();
      function track(){
        for(const layer of document.querySelectorAll('[data-behavior]')){
          if(!layer.offsetWidth || getComputedStyle(layer).visibility==='hidden' || seen.has(layer))continue;
          seen.add(layer);
          window.poses.push([layer.parentElement.dataset.beast,layer.dataset.behavior]);
        }
        requestAnimationFrame(track);
      }
      track();
    });
    await button.click();
    await page.getByText('もう一度再生',{exact:true}).waitFor({timeout:20000});
    const poses=await page.evaluate(()=>window.poses);
    if(reducedMotion==='reduce')assert.deepEqual(poses,[]);
    else {
      assert.equal(poses.filter(([id,pose])=>id==='merc' && pose==='crouch').length,2);
      assert.ok(poses.some(([id,pose])=>id==='bandit' && pose==='pant'));
      assert.deepEqual(poses.filter(([,pose])=>!['crouch','pant'].includes(pose)),[
        ['merc','listen'],['merc','listen'],['merc','flinch'],['archer','dive'],
      ]);
    }
    assert.equal(await page.locator('.beast-signal,.hunting,.wolf-sight,.chief-entrance').count(),0);
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[]);
    assert.deepEqual(errors,[]);
    console.log(reducedMotion,poses,'cleanup and save isolation OK');
    await page.close();
  }
}finally{await browser.close()}
