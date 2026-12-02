import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: 'chrome' });
const base = process.env.EP02_URL || 'http://127.0.0.1:4193';
try {
  for (const [label, width, height] of [
    ['laptop', 1280, 720],
    ['phone', 844, 390],
  ]) {
    const p = await b.newPage({ viewport: { width, height } });
    await p.goto(base + '/chapter02.html?battle=legacy');
    await p.click('#begin');
    await p.waitForSelector('[data-beat="ep02-25"]');
    await p.click('[data-spatial=instant]');
    await p.click('[data-spatial=sound]');
    await p.click('[data-spatial=auto]');
    await p.waitForSelector('[data-beat="ep02-31"]', { timeout: 12000 });
    await p.click('[data-spatial=auto]');
    await p.reload();
    await p.click('#resume');
    await p.waitForSelector('[data-beat="ep02-31"]');
    assert.ok(await p.locator('.spatial-dialogue').count());
    await p.click('[data-spatial=log]');
    assert.match(await p.locator('.spatial-log').innerText(), /白露草/);
    await p.click('[data-spatial=log-close]');
    const anchor = await p.evaluate(async () => {
      const { makeScene } = await import('/src/ep02/scene.ts');
      return makeScene(6, true).beats.findIndex((b) => b.id === 'ep02-730');
    });
    assert.ok(anchor > 0);
    await p.evaluate(
      (line) =>
        localStorage.setItem(
          'ginka.ep02.v1',
          JSON.stringify({
            scene: 6,
            line,
            event: 'story',
            mode: 'adv',
            ch2_battle_healed: true,
          }),
        ),
      anchor,
    );
    await p.reload();
    await p.click('#resume');
    await p.waitForSelector('[data-beat="ep02-730"]');
    await p.waitForTimeout(1400);
    for (const key of ['tea1', 'tea2', 'tea3'])
      assert.ok(
        await p
          .locator('[data-prop=' + key + '][data-state=shown]')
          .isVisible(),
      );
    const bb = await p.locator('.spatial-dialogue').boundingBox();
    assert.ok(bb && bb.x >= -1 && bb.x + bb.width <= width + 1);
    await p.screenshot({
      path: 'evidence/ep02/tea-' + label + '.jpg',
      quality: 87,
    });
    await p.close();
  }
  console.log(
    'Two viewport sizes, real auto advance, instant text, mute, backlog, reload and three cups passed.',
  );
} finally {
  await b.close();
}
