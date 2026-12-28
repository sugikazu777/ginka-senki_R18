// Real inputs on the original deployment, using only the isolated chapter 5 preview.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.SLG_BASE??'http://127.0.0.1:4486';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  for(const reducedMotion of ['no-preference','reduce']){
    const page=await browser.newPage({viewport:{width:1366,height:792},reducedMotion});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(15000);
    await page.goto(base+'/campaign-battle.html?story=ep05&art=floating-honey-pass&demo=pack');
    const dest=page.locator('.cell[data-cell="4,4"]');
    const original=page.locator('.chosen[data-cell="1,4"]');
    const looks=page.locator('.pack-look');
    await original.waitFor();
    await page.waitForLoadState('networkidle');
    await dest.hover();
    assert.equal(await looks.count(),0);
    await dest.click();
    await page.locator('.arrived').waitFor();
    if(reducedMotion==='no-preference'){
      await looks.first().waitFor();
      const pack=await looks.evaluateAll(nodes=>nodes.map(n=>[
        n.parentElement.dataset.unit,n.getAnimations()[0].effect.getTiming().delay,
        getComputedStyle(n.parentElement.querySelector('img')).visibility,
      ]));
      assert.deepEqual(pack,[['soldier#1',0,'visible'],['soldier#2',190,'visible']]);
    }else assert.equal(await looks.count(),0);
    await page.keyboard.press('Escape');
    await original.waitFor();
    assert.equal(await looks.count(),0);

    await page.evaluate(()=>{
      window.chase=[];
      new MutationObserver(records=>{
        for(const r of records)for(const n of r.addedNodes){
          if(n.matches?.('.beast-stride'))window.chase.push([
            n.dataset.enemy,!!n.parentElement?.querySelector('.pack-look'),
            n.getAnimations().some(a=>a.effect.getKeyframes().length>3)
          ]);
        }
      }).observe(document.querySelector('.board-world'),{subtree:true,childList:true});
    });
    await page.click('#end');
    await page.locator('footer:not([inert]) .card').first().waitFor({timeout:45000});
    const moves=await page.evaluate(()=>window.chase);
    if(reducedMotion==='reduce')assert.deepEqual(moves,[]);
    else{
      for(const id of ['soldier','archer','merc'])assert.ok(moves.some(([kind])=>kind===id),id);
      assert.ok(moves.every(([,overlap,animated])=>!overlap&&animated));
    }
    assert.equal(await page.locator('.pack-look,.beast-stride,.hunting').count(),0);
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[]);
    assert.deepEqual(errors,[]);
    console.log(reducedMotion,moves.length,'moves, staggered alert, undo, cleanup and save isolation OK');
    await page.close();
  }
} finally {await browser.close()}
