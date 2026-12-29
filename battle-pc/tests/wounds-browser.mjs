import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base = (process.env.SLG_BASE ?? 'http://127.0.0.1:4486') + '/campaign-battle.html?story=';
const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
try {
  const page = await browser.newPage({viewport:{width:1366,height:792}});
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const open = async (mode) => {
    await page.goto(base + 'ep05&art=floating-honey-pass&demo=wounds&' + mode);
    await page.waitForFunction(() => document.querySelectorAll('.piece.player .idle-clip').length === 6);
  };
  const visible = page.locator('.wound-clip:visible');
  await open('hp=full');
  assert.equal(await visible.count(),0);
  assert.deepEqual(await page.evaluate(async () => {
    const {condition} = await import('/src/campaign/fieldLife.ts');
    return [0,1,25,26,50,51,100].map(hp => condition(hp,100));
  }), ['down','critical','critical','hurt','hurt','well','well']);
  for (const [index,face] of ['back-left','back-right','front-left','front-right'].entries()) {
    await open('face='+face);
    await visible.nth(5).waitFor();
    const states = await visible.evaluateAll(nodes => nodes.map(layer => {
      const style = getComputedStyle(layer);
      const row = Math.round(parseFloat(style.backgroundPositionY)*7/100);
      return [layer.closest('.piece').dataset.condition,layer.parentElement.dataset.facing,Math.floor(row/2)];
    }));
    for(const state of states) assert.deepEqual(state,['critical',face,index]);
    assert.equal(await page.locator('.idle-clip:visible').count(),0);
    assert.equal(await page.evaluate(()=>localStorage.length),0);
  }
  await open('hp=half');
  await visible.nth(5).waitFor();
  assert.equal(await page.locator('[data-condition=hurt] .wound-clip').count(),6);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await visible.count(),0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(base+'ep03&demo=rescue&relief');
  const patient = page.locator('.piece[data-hero=lilia]');
  await patient.locator('.wound-clip').waitFor();
  await page.evaluate(() => {
    window.sequence = [];
    new MutationObserver(records => {
      for(const record of records) for(const node of record.addedNodes) {
        if(node.dataset?.response === 'thanks') window.sequence.push('thanks');
      }
      if(recordedRise()) window.sequence.push('rise');
    }).observe(document.querySelector('.board-world'),{childList:true,attributes:true,subtree:true});
    function recordedRise() {
      return !window.sequence.includes('rise') && document.querySelector('.piece[data-condition=well] .wound-clip.rising');
    }
  });
  await page.locator('#commands button.active').first().click();
  await page.locator('footer:not([inert]) .card').first().waitFor();
  assert.deepEqual(await page.evaluate(()=>window.sequence),['rise','thanks']);
  assert.equal(await patient.locator('.wound-clip').count(),0);
  assert.equal(await patient.locator('.map-hp').textContent(),'27/27');
  assert.deepEqual(errors,[]);
  console.log('HP thresholds, 6 allies x 4 directions, reduced motion, rescue and thanks OK');
} finally {
  await browser.close();
}
