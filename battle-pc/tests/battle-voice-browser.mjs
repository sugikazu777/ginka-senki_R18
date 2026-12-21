import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4219';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  for (const mode of ['sword','bow','heal','meteor','muted']) {
    const page=await browser.newPage({reducedMotion:'no-preference'});
    const errors=[], files=[];
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if (/combat-drama3(?:-[\w-]+)?\.mp3/.test(r.url())) files.push(r.url())});
    await page.addInitScript(()=>{
      window.spoken=[];
      const start=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args) {
        if(args.length===3 && this.buffer?.duration>60) window.spoken.push(args[1]);
        return start.call(this,...args);
      };
    });
    if(mode==='muted'){
      // Isolated browser context, using the actual episode 2 mute preference.
      await page.addInitScript(() => localStorage.setItem('ginka.ep02.v1',JSON.stringify({
        scene:3, line:0, mode:'battle', event:'story', rules:'ginka_v7', muted:true, ch2_battle_healed:false
      })));
      await page.goto(base+'/campaign-battle.html?story=ep02');
      await page.locator('.card[data-uid="lilia"]').click();
      await page.locator('.cell.reachable').first().waitFor({state:'attached'});
    } else {
      await page.goto(base+'/campaign-battle.html?story=ep03&art=floating-bridge&detail=windows-hd&demo='+mode);
    }
    if(mode==='meteor'){
      await page.getByRole('button',{name:'発動する'}).click();
      await page.locator('.meteor-cut.playing').waitFor();
      await page.getByRole('button',{name:'演出をスキップ'}).click();
      await page.getByRole('button',{name:'その場で終える'}).waitFor();
    } else if(mode!=='muted'){
      const button=page.locator('#commands button.active').filter({hasText:mode==='heal'?'回復':'攻撃'});
      await button.click();
      const actor=mode==='bow'?'mina':mode==='heal'?'eris':'lilia';
      await page.locator('.piece[data-unit="'+actor+'"].acted').waitFor();
    }
    const spoken=await page.evaluate(()=>window.spoken);
    console.log(mode,files.length,spoken);
    assert.equal(files.length,mode==='muted'?0:1);
    if(mode==='muted'||mode==='meteor') assert.deepEqual(spoken,[]);
    else assert.ok(spoken.length>0);
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally {await browser.close();}
