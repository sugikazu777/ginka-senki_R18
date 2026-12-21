import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome', args:['--mute-audio']});
try {
  const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4219';
  const url = base+'/campaign-battle.html?story=ep03&art=floating-bridge&detail=windows-hd&demo=meteor';
  for (const mode of ['full','skip','missing','reduced']) {
    const p = await browser.newPage({reducedMotion:mode === 'reduced'?'reduce':'no-preference'});
    const errors=[];
    p.on('pageerror', e=>errors.push(e.message));
    p.setDefaultTimeout(10000);
    await p.addInitScript(()=>{
      window.cues = {levels:[], clips:[]};
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){
        if(this.src.includes('meteor')) window.cues.clips.push(this.src);
        return play.call(this);
      };
      const gain=AudioParam.prototype.setTargetAtTime;
      AudioParam.prototype.setTargetAtTime=function(v,...args){
        window.cues.levels.push(v);
        return gain.call(this,v,...args);
      };
    });
    if(mode==='missing') await p.route('**/mina-meteor.mp4',route=>route.abort());
    await p.goto(url);
    const run=p.getByRole('button',{name:'発動する'});
    await run.waitFor();
    assert.match(await p.locator('.arts-preview').innerText(),/黒狼 1.*21 → 10/s);
    await run.click();
    if(mode==='skip'){
      await p.locator('.meteor-cut.playing').waitFor();
      await p.getByRole('button',{name:'演出をスキップ'}).click();
    }
    if(mode==='full') {
      const subtitle = p.locator('.meteor-cut.speaking .meteor-line');
      await subtitle.filter({hasText:'ちょっと、見ててね！'}).waitFor();
      await p.locator('.meteor-cut.calling:not(.finishing)').waitFor();
      await p.locator('.meteor-cut.calling.finishing').waitFor();
      await p.waitForFunction(()=>document.querySelector('.meteor-cut.firing'));
      const release = await p.locator('.meteor-frame video').evaluate(v=>v.currentTime);
      assert.ok(release >= 5.8 && release < 6.2);
      await subtitle.filter({hasText:'どう？　すごいでしょ！'}).waitFor();
    }
    const done=p.getByRole('button',{name:'その場で終える'});
    await done.waitFor();
    assert.equal(await p.locator('.meteor-cut').count(),0);
    assert.match(await p.locator('[data-unit="soldier#1"]').innerText(),/10\/21/);
    const {clips,levels}=await p.evaluate(()=>window.cues);
    assert.equal(clips.filter(s=>s.endsWith('.mp4')).length,mode==='reduced'?0:1);
    assert.equal(clips.filter(s=>s.endsWith('.wav')).length,mode==='reduced'?0:1);
    if(mode==='full'){
      assert.ok(Math.min(...levels)<.12);
      assert.equal(levels.at(-1),.35);
    }
    await done.click();
    await done.waitFor({state:'detached'});
    assert.equal(await p.locator('.card').filter({hasText:'ミーナ'}).getByText('行動済み').count(),1);
    assert.deepEqual(errors,[]);
    console.log(mode, 'OK');
    await p.close();
  }
} finally { await browser.close(); }
