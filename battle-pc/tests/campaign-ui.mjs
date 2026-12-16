import assert from 'node:assert/strict';
import {chromium} from 'playwright';

// Run against Vite with SLG_BASE=http://127.0.0.1:4219. Each tab has an isolated save.
const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4219';
const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  for (const [episode,art,count] of [
    ['ep01','floating-valley',2],
    ['ep02','floating-hollow',3],
    ['ep03','floating-bridge&detail=windows-hd',4],
  ]) {
    const p = await browser.newPage({viewport:{width:1672,height:941}});
    const errors = [];
    p.on('pageerror',err => errors.push(err.message));
    p.setDefaultTimeout(10000);
    const shot = async name => {
      if (process.env.SLG_SHOTS) await p.screenshot({path:process.env.SLG_SHOTS+'/'+episode+'-'+name+'.jpg',quality:94});
    };
    await p.goto(base+'/campaign-battle.html?story='+episode+'&art='+art);
    const cards = p.locator('#cards .card');
    await cards.first().waitFor();
    assert.equal(await cards.count(),count);
    assert.equal(await p.locator('.card-portrait-window .portrait').count(),count);
    assert.equal(await p.locator('#zoom-reset').innerText(),'100%');
    const stats = await p.locator('#details .stats span').evaluateAll(items => items.map(e => {
      const {x,y} = e.getBoundingClientRect();
      return {x,y,label:e.firstChild.textContent};
    }));
    for (const [x,labels] of [[stats[0].x,['攻撃','守備','速さ','技量']],[stats[1].x,['魔防','射程','移動']]]) {
      assert.deepEqual(stats.filter(s=>s.x===x).sort((a,b)=>a.y-b.y).map(s=>s.label),labels);
    }
    assert.ok(stats[0].x < stats[1].x);
    await p.waitForTimeout(500);
    await shot('start');
    if (episode === 'ep03') {
      const bubble = p.locator('#battle-talk .battle-bubble');
      assert.match(await bubble.innerText(),/8ターン/);
      await bubble.waitFor({state:'detached'});
      const bridge = await p.locator('[data-cell="7,4"]').boundingBox();
      assert.ok(bridge.x > 0 && bridge.x+bridge.width < 1672 && bridge.y > 60 && bridge.y+bridge.height < 660);
    }
    await shot('map');
    await cards.first().click();
    assert.notEqual(await cards.first().locator('.card-portrait-window').evaluate(e=>getComputedStyle(e).clipPath),'none');
    await shot('select');
    for (let n=0;n<7;n++) await p.click('#zoom-out');
    assert.equal(await p.locator('#zoom-reset').innerText(),'30%');
    assert.ok(await p.isDisabled('#zoom-out'));
    await p.click('#zoom-reset');
    assert.equal(await p.locator('#zoom-reset').innerText(),'100%');
    if (episode === 'ep02') {
      // Resume a battle with Mina down and Eris still available.
      await p.evaluate(async () => {
        const {initial,saveKey} = await import('/src/ep02/progress.ts');
        const {defaultRules} = await import('/src/campaign/encounter.ts');
        localStorage.setItem(saveKey,JSON.stringify({...initial(),rules:defaultRules,mode:'battle',scene:4}));
      });
      await p.goto(base+'/campaign-battle.html?story=ep02');
      await cards.first().waitFor();
      await p.evaluate(() => {
        const key='ginka.ep02.v1', state=JSON.parse(localStorage.getItem(key));
        Object.assign(state.labSnapshot.state.units.find(u=>u.id==='mina'),{alive:false,hp:0});
        localStorage.setItem(key,JSON.stringify(state));
      });
      await p.reload();
      await cards.first().waitFor();
      assert.equal(await cards.count(),3);
      const down = cards.nth(1);
      assert.ok(await down.isDisabled());
      assert.match(await down.innerText(),/戦闘不能/);
      assert.match(await down.locator('.portrait').evaluate(e=>getComputedStyle(e).filter),/brightness\(0\./);
      assert.ok(await cards.last().isEnabled());
      await shot('down');
    }
    assert.deepEqual(errors,[]);
    console.log(episode,'OK');
    await p.close();
  }
} finally {
  await browser.close();
}
