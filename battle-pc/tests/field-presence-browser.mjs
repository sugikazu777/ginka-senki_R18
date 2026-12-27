// Standalone Vite rehearsal. No campaign save, balance change or real-time seed needed.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=(process.env.SLG_BASE??'http://127.0.0.1:4485')+'/campaign-battle.html?story=ep03&demo=presence';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const page=await browser.newPage({viewport:{width:1280,height:760}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const start=page.locator('.phase-demo-start');
  const pieces=page.locator('.piece[data-unit]');
  for(const reducedMotion of ['no-preference','reduce']){
    await page.emulateMedia({reducedMotion});
    await page.goto(base);
    await start.waitFor();
    const positions=await pieces.evaluateAll(ns=>ns.map(n=>[n.style.left,n.style.top].join(':')));
    assert.equal(new Set(positions).size,positions.length,'distinct deployment cells');
    assert.equal(await page.locator('.sun-cast').count(),positions.length);
    assert.equal(await page.locator('.field-light').count(),1);
    assert.ok(await page.locator('.by-water.player').count());
    await page.evaluate(()=>{
      window.seen=new Set();
      new MutationObserver(records=>{
        for(const rec of records)for(const n of rec.addedNodes)if(n instanceof HTMLElement){
          for(const cls of ['aimed','drawing-bow','trace-shaft','trace-chips','trace-cut','dodge','brace','beast-signal']){
            if(n.matches('.'+cls)||n.querySelector('.'+cls))window.seen.add(cls);
          }
        }
      }).observe(document.querySelector('#board'),{subtree:true,childList:true});
    });
    await start.click();
    await start.waitFor({state:'detached'});
    await page.waitForFunction(()=>!document.querySelector('#field').inert,null,{timeout:60000});
    const seen=await page.evaluate(()=>[...window.seen]);
    assert.ok(seen.includes('aimed') && seen.includes('drawing-bow'));
    assert.equal(await page.locator('.piece.player').count(),4);
    assert.equal(await page.locator('.piece.enemy').count(),5);
    assert.ok(await page.locator('.piece.watchful').count());
    if(reducedMotion==='reduce'){
      assert.equal(await page.locator('.trace,.spell-reflection').count(),0);
      assert.ok(!seen.some(cls=>['brace','dodge','beast-signal'].includes(cls)));
    }else{
      for(const cls of ['brace','dodge','beast-signal'])assert.ok(seen.includes(cls),cls+' in combat');
      for(const kind of ['shaft','cut','chips']){
        assert.ok(seen.includes('trace-'+kind));
        assert.equal(await page.locator('.trace-'+kind+'.faded').count(),1);
      }
      await page.locator('#zoom-out').click();
      await page.locator('#cards [data-uid="mina"]').click();
      assert.equal(await page.locator('.trace-shaft').count(),1);
      await page.locator('#cancel').click();
    }
    await page.locator('#rewind').click();
    await page.locator('dialog.rewind .accept').last().click();
    await page.locator('.piece.enemy').nth(6).waitFor();
    assert.equal(await page.locator('.trace,.spell-reflection,.aimed,.answer-pose,.beast-signal').count(),0);
    console.log(reducedMotion,'deployment, attack, enemy phase, traces and rewind passed');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
