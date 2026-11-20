// ADV→SLG entry: the battle UI must not be visible while the map canvas is still empty.
// Usage: SLG_URL=http://127.0.0.1:4191 node tests/slg-entry-sync-browser.mjs
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const base = process.env.SLG_URL || 'http://127.0.0.1:4191';
const strict = process.env.SLG_BASELINE !== '1';
const b = await chromium.launch({ channel: 'chrome' });
const results = [];
try {
  for (const story of ['ep01', 'ep02', '']) {
    const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
    // Sample every animation frame from the first script that runs on the page.
    await p.addInitScript(() => {
      const samples = [];
      window.__slgSamples = samples;
      const visible = (el) => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.01;
      };
      const tick = () => {
        const stage = document.getElementById('stage');
        const boot = document.getElementById('boot');
        samples.push({
          t: performance.now(),
          ui: !!stage && visible(stage) && !!document.querySelector('header .title'),
          map: !!document.getElementById('cards')?.children.length,
          canvas: !!document.querySelector('#map canvas'),
          boot: visible(boot),
        });
        if (samples.length < 2000 && !(samples.at(-1).map && samples.at(-1).ui && !samples.at(-1).boot)) requestAnimationFrame(tick);
      };
      tick();
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(String(e)));
    await p.goto(base + '/stage01.html' + (story ? '?story=' + story : ''));
    await p.waitForFunction(() => { const s = window.__slgSamples.at(-1); return s && s.map && s.ui && !s.boot; }, null, { timeout: 60000 });
    // The first revealed frame must already contain the drawn map (set SLG_SHOT_DIR to keep it).
    if (process.env.SLG_SHOT_DIR) await p.screenshot({ path: `${process.env.SLG_SHOT_DIR}/reveal-${story || 's01'}.png` });
    const samples = await p.evaluate(() => window.__slgSamples);
    const firstUi = samples.find((s) => s.ui);
    const firstMap = samples.find((s) => s.map);
    const uiWithoutMap = samples.filter((s) => s.ui && !s.map);
    const row = {
      story: story || 's01',
      firstUiMs: Math.round(firstUi.t),
      mapReadyMs: Math.round(firstMap.t),
      uiWithoutMapMs: uiWithoutMap.length ? Math.round(uiWithoutMap.at(-1).t - uiWithoutMap[0].t) : 0,
      bootShown: samples.some((s) => s.boot),
      errors,
    };
    results.push(row);
    console.log(JSON.stringify(row));
    if (strict) {
      assert.equal(errors.length, 0, 'page errors: ' + errors.join('\n'));
      assert.equal(uiWithoutMap.length, 0, `${row.story}: battle UI was visible ${row.uiWithoutMapMs}ms before the map`);
      assert.ok(row.bootShown, `${row.story}: a loading cover must cover the wait`);
    }
    await p.close();
  }
} finally {
  await b.close();
}
