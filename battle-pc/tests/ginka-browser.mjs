import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4219';
const url = base + '/campaign-battle.html?story=ep03&art=floating-bridge&detail=windows-hd&demo=ginka';
const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
try {
  for (const mode of ['full', 'arrow', 'skip', 'skipBloom', 'missing', 'reduced']) {
    const p = await browser.newPage({reducedMotion:mode === 'reduced' ? 'reduce' : 'no-preference'});
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.setDefaultTimeout(13000);
    await p.addInitScript(() => {
      window.fx = [];
      window.lastCutTime = 0;
      const trackCut = () => {
        const video = document.querySelector('.ginka-cut video');
        if (video) window.lastCutTime = Math.max(window.lastCutTime, video.currentTime);
        requestAnimationFrame(trackCut);
      };
      trackCut();
      new MutationObserver(records => {
        for (const r of records) for (const n of r.addedNodes)
          if (n.dataset?.effect?.startsWith('ginka-')) window.fx.push(n.dataset.effect);
      }).observe(document, {childList:true, subtree:true});
    });
    if (mode === 'missing') await p.route('**/ginka-meteor.mp4', r => r.abort());
    await p.goto(mode === 'arrow' ? url + '-arrow' : url, {timeout: 60000});
    await p.locator('.arts-preview strong').filter({hasText:'銀花流星'}).waitFor();
    await p.getByRole('button', {name:'発動する'}).click();
    if (mode === 'skipBloom') {
      await p.waitForFunction(() => window.lastCutTime >= 5.54);
      await p.getByRole('button', {name:'演出をスキップ'}).click();
      assert.ok(await p.evaluate(() => window.lastCutTime < 6.21), 'missed the bloom');
    }
    if (mode === 'skip') await p.getByRole('button', {name:'演出をスキップ'}).click();
    if (mode === 'full' || mode === 'arrow') {
      await p.locator('.ginka-cut.speaking .art-line').filter({hasText:'いつもの'}).waitFor();
      await p.locator('.ginka-cut.calling.finishing .art-movie-title').waitFor();
      assert.equal(await p.locator('.ginka-cut canvas').count(), 0);
      const subtitle = p.locator('.ginka-cut.speaking .art-line');
      await subtitle.filter({hasText:'さすが、ミーナ！'}).waitFor();
      await subtitle.filter({hasText:'えへへっ'}).waitFor();
      assert.deepEqual(await p.evaluate(()=>window.fx), []);
      await p.locator('.ginka-cut').waitFor({state:'detached'});
      const t = await p.evaluate(() => window.lastCutTime);
      assert.ok(t > 9.9, 'movie stopped at ' + t);
    }
    await p.locator('#battle-hud footer:not([inert])').waitFor();
    assert.equal(await p.locator('.art-movie, .ginka-reply').count(), 0);
    const expected = mode === 'arrow' ? ['ginka-arrow'] :
      ['full','skip','skipBloom'].includes(mode) ? ['ginka-arrow','ginka-blade'] : [];
    assert.deepEqual(await p.evaluate(()=>window.fx), expected);
    const log = await p.locator('#notice').innerText();
    assert.match(log, /ミーナ → 黒狼 1/);
    assert.equal(log.includes('リリア → 黒狼 1'), mode !== 'arrow');
    for (const id of ['lilia','mina'])
      assert.match(await p.locator('#cards [data-uid="'+id+'"]').innerText(),/行動済み/);
    assert.deepEqual(errors, []);
    console.log(mode, 'OK');
    await p.close();
  }
} finally { await browser.close(); }
