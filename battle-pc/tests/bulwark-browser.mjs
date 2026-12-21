import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4219';
const url = base + '/campaign-battle.html?story=ep03&art=floating-bridge&detail=windows-hd&demo=bulwark';
const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
try {
  for (const mode of ['full','skip','missing','reduced']) {
    const p = await browser.newPage({reducedMotion:mode === 'reduced' ? 'reduce' : 'no-preference'});
    p.setDefaultTimeout(14000);
    const errors = [], clips = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('request', r => { if (r.url().includes('fiona-bulwark.mp4')) clips.push(r.url()); });
    if (mode === 'missing') await p.route('**/fiona-bulwark.mp4', route => route.abort());
    await p.goto(url);
    const card = id => p.locator('#cards .card[data-uid="' + id + '"]');
    const run = p.getByRole('button',{name:'発動する'});
    await run.waitFor();
    assert.match(await p.locator('.arts-menu').innerText(), /不落の白百合/);
    assert.match(await card('fiona').innerText(), /行動可能/);
    await run.click();
    if (mode === 'full') {
      const line = p.locator('.bulwark-cut.speaking .art-line');
      await line.filter({hasText:'大丈夫！'}).waitFor();
      await line.filter({hasText:'私の後ろにいてね！'}).waitFor();
      // Poll each frame so the brief (160 ms) shield flash isn't missed.
      await p.waitForFunction(() => document.querySelector('.bulwark-cut.firing'));
      await p.waitForFunction(() => document.querySelector('.bulwark-cut.calling:not(.finishing)'));
      await p.locator('.bulwark-cut.calling.finishing').waitFor();
      await line.filter({hasText:/^ね？$/}).waitFor();
      await p.locator('.bulwark-dome[data-uid="fiona"]').waitFor({state:'attached'});
      await p.locator('.bulwark-ward[data-uid="lilia"] svg').waitFor();
      assert.equal(await p.locator('.bulwark-ward').count(), 1);
      const inside = await p.locator('.bulwark-dome').evaluate(dome => {
        const rim = getComputedStyle(dome, '::before');
        const rx = parseFloat(rim.width) / 2, ry = parseFloat(rim.height) / 2;
        return [...document.querySelectorAll('.piece[data-unit]')].filter(piece => {
          const x = parseFloat(piece.style.left) - parseFloat(dome.style.left);
          const y = parseFloat(piece.style.top) - parseFloat(dome.style.top);
          return Math.hypot(x / rx, y / ry) < 1;
        }).map(piece => piece.dataset.unit).sort();
      });
      assert.deepEqual(inside, ['fiona', 'lilia']);
    }
    if (mode === 'skip') await p.getByRole('button',{name:'演出をスキップ'}).click();
    await p.locator('#battle-hud footer:not([inert])').waitFor();
    assert.equal(await p.locator('.art-movie, .bulwark-dome, .bulwark-ward').count(), 0);
    assert.equal(clips.length > 0, mode !== 'reduced');
    assert.match(await card('fiona').innerText(), /行動済み/);
    assert.match(await card('lilia').innerText(), /行動可能/);
    await card('lilia').click();
    assert.equal(await card('lilia').getAttribute('aria-pressed'), 'true');
    await p.locator('#commands').getByRole('button',{name:'待機',exact:true}).click();
    await card('lilia').getByText('行動済み').waitFor();
    assert.deepEqual(errors, []);
    console.log(mode, 'OK');
    await p.close();
  }
} finally { await browser.close(); }
