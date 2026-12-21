import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4219';
const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  for (const mode of ['normal','reduced','missing']) {
    const page = await browser.newPage({reducedMotion:mode === 'reduced' ? 'reduce' : 'no-preference'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      window.audioCues = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function(...args) {
        // Heal voices use the same start signature but a separate, longer bank.
        if (args.length === 3 && this.buffer?.duration < 60) window.audioCues.push(args[1]);
        return start.call(this,...args);
      };
    });
    if (mode === 'missing') await page.route('**/combat.wav', r => r.abort());
    await page.goto(base+'/campaign-battle.html?story=ep03&art=floating-bridge&detail=windows-hd&demo=heal');
    const hp = page.locator('[data-unit="lilia"] .map-hp');
    const heal = page.locator('#commands button.active').filter({hasText:'回復'});
    await heal.waitFor();
    assert.equal(await hp.innerText(),'13/27');
    assert.equal(await page.locator('.targetable.healing').count(),1);
    await page.evaluate(() => {
      window.trace = [];
      new MutationObserver(records => {
        for (const record of records) for (const el of record.addedNodes) {
          if (el instanceof HTMLElement && el.matches('[data-effect="heal"],.combat-number.heal'))
            window.trace.push([el.dataset.effect || el.textContent, document.querySelector('[data-unit="lilia"] .map-hp').textContent]);
        }
      }).observe(document.querySelector('#board'), {subtree:true, childList:true});
    });

    await heal.click();
    await page.locator('[data-unit="eris"].acted').waitFor();
    assert.equal(await hp.innerText(),'27/27');
    assert.equal(await page.locator('.combat-fx,.map-hp i').count(),0);
    const {trace, audioCues} = await page.evaluate(() => ({trace:window.trace, audioCues:window.audioCues}));
    assert.deepEqual(trace,mode==='reduced'?[]:[['heal','13/27'],['+14','27/27']]);
    assert.deepEqual(audioCues,mode==='normal'?[8.14,9.02]:[]);
    assert.deepEqual(errors,[]);
    console.log('staff',mode,'OK');
    await page.close();
  }
} finally { await browser.close(); }
