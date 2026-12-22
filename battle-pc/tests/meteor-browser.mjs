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
    p.setDefaultTimeout(16000);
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
    assert.match(await p.locator('.arts-preview').innerText(),/黒狼 1.*21 → 2\b/s);
    await run.click();
    if(mode==='skip'){
      await p.locator('.meteor-cut.playing').waitFor();
      await p.getByRole('button',{name:'演出をスキップ'}).click();
    }
    if(mode==='full') {
      const subtitle = p.locator('.meteor-cut.speaking .art-line');
      await subtitle.filter({hasText:'……逃がさないよ。'}).waitFor();
      await p.locator('.meteor-cut.calling:not(.finishing)').waitFor();
      await p.locator('.meteor-cut.calling.finishing').waitFor();
      const release = await (await p.waitForFunction(()=>document.querySelector('.meteor-cut.firing video')?.currentTime)).jsonValue();
      assert.ok(release >= 8.33 && release < 8.5);
      await p.locator('.meteor-wink').filter({hasText:'どう？　すごいでしょ！'}).waitFor();
      assert.equal(await p.locator('.meteor-cut').count(),0);
      assert.match(await p.locator('#notice').innerText(),/19ダメージ/);
      await p.waitForFunction(()=>document.querySelector('.meteor-wink video')?.currentTime > 1);
    }
    const done=p.getByRole('button',{name:'その場で終える'});
    await p.locator('#battle-hud footer:not([inert])').waitFor();
    await done.waitFor();
    assert.equal(await p.locator('.meteor-cut, .meteor-wink').count(),0);
    assert.match(await p.locator('[data-unit="soldier#1"]').innerText(),/2\/21/);
    const {clips,levels}=await p.evaluate(()=>window.cues);
    assert.equal(clips.filter(s=>s.endsWith('/mina-meteor.mp4')).length,mode==='reduced'?0:1);
    assert.equal(clips.filter(s=>s.endsWith('/mina-meteor-wink.mp4')).length,mode==='full'?1:0);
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
