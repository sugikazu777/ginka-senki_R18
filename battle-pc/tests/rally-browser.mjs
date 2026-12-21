import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4219';
const url = base + '/campaign-battle.html?story=ep03&art=floating-bridge&detail=windows-hd&demo=rally';
const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
try {
  for (const mode of ['full','skip','missing','reduced']) {
    const p = await browser.newPage({reducedMotion:mode === 'reduced' ? 'reduce' : 'no-preference'});
    p.setDefaultTimeout(14000);
    const errors = [], clips = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('request', r => { if (r.url().includes('lilia-rally.mp4')) clips.push(r.url()); });
    if (mode === 'missing') await p.route('**/lilia-rally.mp4', route => route.abort());
    await p.goto(url);
    const card = id => p.locator('#cards .card[data-uid="' + id + '"]');
    const run = p.getByRole('button',{name:'発動する'});
    await run.waitFor();
    assert.match(await p.locator('.arts-preview').innerText(), /ミーナがもう一度行動できる/);
    assert.match(await card('mina').innerText(), /行動済み/);
    await run.click();
    if (mode === 'full') {
      const line = p.locator('.rally-cut.speaking .art-line');
      await line.filter({hasText:'まだ、いける？'}).waitFor();
      await p.locator('.rally-cut.calling:not(.finishing)').waitFor();
      await p.locator('.rally-cut.calling.finishing').waitFor();
      await line.filter({hasText:'お願い！'}).waitFor();
      await p.locator('.rally-bloom b').filter({hasText:'ミーナ　再行動'}).waitFor();
    }
    if (mode === 'skip') await p.getByRole('button',{name:'演出をスキップ'}).click();
    await p.locator('#battle-hud footer:not([inert])').waitFor();
    assert.equal(await p.locator('.art-movie, .rally-bloom').count(), 0);
    assert.equal(clips.length > 0, mode !== 'reduced');
    assert.match(await card('lilia').innerText(), /行動済み/);
    assert.match(await card('mina').innerText(), /行動可能/);
    await card('mina').click();
    assert.equal(await card('mina').getAttribute('aria-pressed'), 'true');
    await p.locator('#commands').getByRole('button',{name:'待機',exact:true}).click();
    await card('mina').getByText('行動済み').waitFor();
    assert.deepEqual(errors, []);
    console.log(mode, 'OK');
    await p.close();
  }
} finally { await browser.close(); }
