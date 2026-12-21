import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4219';
const url = base + '/campaign-battle.html?story=ep03&art=floating-bridge&detail=windows-hd&demo=sanctuary';
const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
try {
  for (const mode of ['full','skip','missing','reduced']) {
    const p = await browser.newPage({reducedMotion:mode === 'reduced' ? 'reduce' : 'no-preference'});
    p.setDefaultTimeout(14000);
    const errors = [], clips = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('request', r => { if (r.url().includes('eris-sanctuary.mp4')) clips.push(r.url()); });
    if (mode === 'missing') await p.route('**/eris-sanctuary.mp4', route => route.abort());
    await p.goto(url);
    const card = id => p.locator('#cards .card[data-uid="' + id + '"]');
    const run = p.getByRole('button',{name:'発動する'});
    await run.waitFor();
    assert.match(await p.locator('.arts-menu').innerText(), /聖域の祈り/);
    assert.match(await card('eris').innerText(), /行動可能/);
    await run.click();
    if (mode === 'full') {
      const line = p.locator('.sanctuary-cut.speaking .art-line');
      await line.filter({hasText:'ルル……'}).waitFor();
      await line.filter({hasText:'お願い！'}).waitFor();
      await p.waitForFunction(() => document.querySelector('.sanctuary-cut.calling:not(.finishing)'));
      await p.waitForFunction(() => document.querySelector('.sanctuary-cut.firing'));
      await p.locator('.sanctuary-cut.calling.finishing').waitFor();
      await line.filter({hasText:/^よかった……$/}).waitFor();
      await p.locator('.sanctuary-ring[data-uid="eris"]').waitFor({state:'attached'});
      await p.waitForFunction(() => document.querySelector('.combat-number.heal'));
      assert.deepEqual(await p.locator('.sanctuary-bloom').evaluateAll(els => els.map(e => e.dataset.uid).sort()),
        ['eris','fiona','lilia','mina']);
    }
    if (mode === 'skip') await p.getByRole('button',{name:'演出をスキップ'}).click();
    await p.locator('#battle-hud footer:not([inert])').waitFor();
    assert.equal(await p.locator('.art-movie, .sanctuary-ring, .sanctuary-bloom').count(), 0);
    assert.equal(clips.length > 0, mode !== 'reduced');
    assert.match(await card('eris').innerText(), /行動済み/);
    for (const [id,hp] of Object.entries({lilia:26, mina:17, eris:19, fiona:24})) {
      assert.equal(await card(id).locator('meter').evaluate(el => el.value), hp);
    }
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
