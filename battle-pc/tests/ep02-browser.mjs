import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const base = process.env.EP02_URL || 'http://127.0.0.1:4193';
const routes = JSON.parse(fs.readFileSync('tests/ep02-routes.json', 'utf8'));
const dir = 'evidence/ep02';
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 810 },
  });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on('pageerror', (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  const progress = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('ginka.ep02.v1')));
  const snap = async (name) => {
    const skip = page.locator('[data-spatial=skip][aria-pressed=true]');
    const playing = (await skip.count()) > 0;
    if (playing) {
      await page.evaluate(() => {
        document.querySelector('[data-spatial=auto]').click();
      });
      await page.waitForTimeout(1250);
    }
    await page.screenshot({ path: dir + '/' + name + '.jpg', quality: 85 });
    if (playing) await page.locator('[data-spatial=skip]').click();
  };
  const loc = (s) => page.locator(s);
  const check = async (s) => {
    await page
      .waitForFunction(
        (s) => {
          const node = document.querySelector(s);
          return node && node.getClientRects().length > 0;
        },
        s,
        { polling: 'raf', timeout: 15000 },
      )
      .catch(async (e) => {
        console.log(
          page.url(),
          (await page.locator('body').innerText()).slice(0, 600),
          await progress(),
        );
        throw e;
      });
  };
  const click = async (s) => {
    await loc(s).first().click();
  };
  const skip = async () => {
    await check('.spatial-root[data-beat]');
    await click('[data-spatial=skip]');
  };
  const savedFirst = JSON.stringify({
    scene: 7,
    line: 0,
    episode01Completed: true,
    collaborators: ['mina'],
  });
  await page.goto(base + '/chapter01.html');
  await page.evaluate(
    (v) => localStorage.setItem('ginka.ep01.v1', v),
    savedFirst,
  );
  await page.reload();
  await click('#episode-clear a');
  await page.waitForURL('**/chapter02.html');
  await click('#begin');
  await check('[data-beat="ep02-25"]');
  await click('[data-spatial=log]');
  await check('.spatial-log p');
  await click('[data-spatial=log-close]');
  await page.waitForTimeout(500);
  await snap('scene01');
  for (let scene = 1; scene <= 4; scene++) {
    await check('.scene-' + scene + '[data-beat]');
    await skip();
    if (scene === 3 || scene === 4) {
      const suffix = scene === 3 ? '303' : '421';
      await check('[data-beat="ep02-' + suffix + '"]');
      await snap('scene0' + scene);
    }
  }
  await check('[data-beat="ep02-467"]');
  await skip();
  await check('[data-action=end]');
  await click('[data-action=diag]');
  await snap('grid');
  await click('[data-action=diag]');
  const initialBattle = await progress();
  async function resume(state) {
    await page.evaluate(
      (s) => localStorage.setItem('ginka.ep02.v1', JSON.stringify(s)),
      state,
    );
    await page.reload();
    await click('#resume');
  }
  async function cell(p) {
    await click('[data-cell="' + p + '"] polygon');
  }
  const act = async (command) => click('[data-action=' + command + ']');
  async function replay(route) {
    for (const [id, to, target] of route.steps) {
      if (id === 'end') {
        await act('end');
        continue;
      }
      const b = (await progress()).battle;
      const u = b.units.find((a) => a.id === id);
      const pos = (o) => o.x + ',' + o.y;
      await cell(pos(u));
      if (to !== pos(u)) await cell(to);
      if (target) {
        await cell(pos(b.units.find((a) => a.id === target)));
        await click('dialog .confirm');
        if (target === 'lilia') {
          await check('[data-beat="ep02-473"]');
          await skip();
          await check('[data-action=end]');
        }
      } else await act('wait');
    }
    assert.equal((await progress()).battle.outcome, route.outcome);
  }
  for (const [heal, outcome] of [
    [false, 'breach'],
    [false, 'fallen'],
    [true, 'withdrawn'],
    [false, 'held'],
  ]) {
    await resume(initialBattle);
    await replay(routes.find((r) => r.heal === heal && r.outcome === outcome));
    await act('result');
    if (['fallen', 'breach'].includes(outcome)) {
      await check('[data-beat="ep02-467"]');
      continue;
    }
    await check('[data-beat="ep02-483"]');
    await skip();
    await check('.scene-5[data-beat]');
    await skip();
    const line = heal ? 562 : 579;
    await check('[data-beat="ep02-' + line + '"]');
    await snap(heal ? 'scene05-a' : 'scene05-b');
    await check('.scene-6[data-beat]');
    await skip();
    await check('[data-beat="ep02-722"]');
    await snap('scene06');
    await check('#complete');
    assert.equal((await progress()).mode, 'clear');
    assert.equal((await progress()).ch2_battle_healed, heal);
  }
  assert.equal(
    await page.evaluate(() => localStorage.getItem('ginka.ep01.v1')),
    savedFirst,
  );
  assert.deepEqual(errors, []);
  console.log(
    'Episode 1 entry, scenes 1–6, four full battle routes, defeat retry, resume and both endings passed.',
  );
} finally {
  await browser.close();
}
