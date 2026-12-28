// Run with SLG_BASE set to Vite. Only the isolated chapter five preview is used.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=process.env.SLG_BASE??'http://127.0.0.1:4486';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  for(const mode of ['video','atlas','reduce']){
    const page=await browser.newPage({viewport:{width:1366,height:792},
      reducedMotion:mode==='reduce'?'reduce':'no-preference'});
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+'/campaign-battle.html?story=ep05&art=floating-honey-pass&demo=selection'+
      (mode==='atlas'?'&walk-video=0':''));
    await page.locator('.card[data-uid=lilia]').waitFor();
    await page.waitForLoadState('networkidle');
    await page.evaluate(()=>{
      window.blends=[];
      new MutationObserver(records=>{
        for(const record of records)for(const frame of record.addedNodes){
          if(!frame.matches?.('.stride-frame') || !frame.isConnected)continue;
          const piece=frame.closest('.piece');
          const child=frame.querySelector('canvas');
          const rect=(child??frame).getBoundingClientRect(),parent=piece.getBoundingClientRect();
          window.blends.push({video:!!child,arrived:!!document.querySelector('.cell.arrived'),
            drift:Math.abs(rect.x+rect.width/2-parent.x-parent.width/2)});
        }
      }).observe(document.querySelector('.board-world'),{childList:true,subtree:true});
    });
    for(const [id,from,to] of [['lilia','1,4','3,6'],['fiona','2,4','4,5']]){
      await page.locator('.card[data-uid="'+id+'"]').click();
      if(mode!=='reduce')await page.locator('.selection-pose').waitFor();
      await page.evaluate(()=>window.blends.length=0);
      await page.locator('.cell.reachable[data-cell="'+to+'"]').click();
      await page.locator('.cell.arrived[data-cell="'+to+'"]').waitFor();
      await page.keyboard.press('Escape');
      await page.locator('.cell.chosen[data-cell="'+from+'"]').waitFor();
      await page.locator('.stride-frame').first().waitFor({state:'detached'});
      assert.equal(await page.locator('.piece.walking,.selection-cue,.stride-frame').count(),0);
      const clips=await page.evaluate(()=>window.blends);
      if(mode==='reduce')assert.deepEqual(clips,[]);
      else{
        assert.ok(clips.some(c=>c.arrived),id+' lands');
        assert.ok(clips.length>=5,id+' turns and retraces route');
        assert.ok(clips.every(c=>c.drift<12),id+' stays centred');
        assert.equal(clips.some(c=>c.video),mode==='video');
      }
      await page.keyboard.press('Escape');
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[]);
    console.log(mode,'walk, turn, immediate undo and save isolation OK');
    await page.close();
  }
} finally {await browser.close()}
