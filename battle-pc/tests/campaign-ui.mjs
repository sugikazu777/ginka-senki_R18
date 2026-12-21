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
    // 敵の絵とHP表示のどちらからでも、選択中の味方を維持して個体を確認できる。
    const enemies = p.locator('.piece.enemy');
    const details = p.locator('#details');
    const allyPortrait = await details.locator('img.detail-portrait').getAttribute('src');
    const cardPortrait = await cards.first().locator('img.portrait').getAttribute('src');
    assert.notEqual(allyPortrait, cardPortrait, 'the angled portrait belongs to the detail panel only');
    for (const img of [details.locator('img.detail-portrait'), cards.first().locator('img.portrait')]) {
      await img.evaluate(node => node.decode());
    }
    const checkEnemy = async piece => {
      const sprite = piece.locator('img');
      const portrait = details.locator('img.enemy-portrait');
      assert.equal(await portrait.getAttribute('src'), await sprite.getAttribute('src'));
      assert.equal(await portrait.getAttribute('alt'), await sprite.getAttribute('alt'));
      assert.ok(await portrait.evaluate(async img => {await img.decode(); return img.naturalWidth > 0;}));
      assert.equal(await details.locator('.unit-gauges span').innerText(),
        'HP '+(await piece.locator('.map-hp').innerText()).split(' ').pop());
      assert.equal(await details.locator('.stats b').count(),7);
      assert.equal(await details.locator('meter').count(),1);
      assert.ok(await piece.evaluate(e => e.classList.contains('inspected')));
    };
    await enemies.first().locator('img').click();
    await checkEnemy(enemies.first());
    assert.equal(await cards.first().getAttribute('aria-pressed'),'true');
    await enemies.nth(1).locator('.map-hp').click();
    await checkEnemy(enemies.nth(1));
    await p.keyboard.press('Escape');
    assert.equal(await details.locator('img.detail-portrait').getAttribute('src'),allyPortrait);
    assert.equal(await cards.first().getAttribute('aria-pressed'),'true');
    await p.keyboard.press('Escape');
    await enemies.first().locator('img').click();
    await checkEnemy(enemies.first());
    assert.ok(await p.locator('.cell.enemy-threat').count() > 0);
    await shot('enemy');
    await enemies.first().locator('img').click();
    assert.equal(await details.locator('.enemy-portrait').count(),0);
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
        // 仮移動先の隣に迅狼を置く。
        Object.assign(state.labSnapshot.state.units.find(u=>u.uid==='merc#1'),{x:5,y:3,hp:13});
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
      await p.emulateMedia({reducedMotion:'reduce'});
      await cards.first().click();
      for (let n=0;n<5;n++) await p.click('#zoom-out');
      await p.locator('.cell.reachable[data-cell="5,4"]').click();
      const near = p.locator('.piece[data-enemy-cell="5,3"]');
      await near.locator('img').click();
      await checkEnemy(near);
      assert.match(await p.innerText('#notice'),/攻撃.*命中/);
      await enemies.nth(1).locator('img').click();
      await checkEnemy(enemies.nth(1));
      assert.match(await p.innerText('#notice'),/攻撃対象外/);
      await p.locator('#board').click({button:'right',position:{x:200,y:200}});
      assert.equal(await details.locator('.enemy-portrait').count(),0);
      assert.equal(await p.locator('.chosen[data-cell="5,4"]').count(),1);
      await near.locator('img').click();
      assert.match(await p.innerText('#notice'),/攻撃.*命中/);
      await near.locator('img').click();
      await p.locator('.piece[data-unit="lilia"].acted').waitFor();
    }
    assert.deepEqual(errors,[]);
    console.log(episode,'OK');
    await p.close();
  }
} finally {
  await browser.close();
}
