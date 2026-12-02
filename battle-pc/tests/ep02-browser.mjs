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
    viewport: { width: 1672, height: 941 },
  });
  page.setDefaultTimeout(45000);
  await page.addInitScript(()=>{if(location.pathname.endsWith('stage01.html')){const u=new URL(location.href);u.searchParams.set('debug','1');history.replaceState(null,'',u)}});
  const game=page.frameLocator('#defense iframe');
  async function ready(){await game.locator('#map canvas').waitFor();const frame=page.frames().find(f=>f.url().includes('stage01.html'));await frame.waitForFunction(()=>window.s01Debug&&!s01Debug.snapshot().busy);return frame}
  async function fast(){await ready();await game.locator('[data-panel=settings]').click();await game.locator('#speed').selectOption('3');await game.locator('#close-drawer').click()}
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
  await page.locator('#episode-clear').getByRole('link', {name: /^第2話へ/}).click();
  await page.waitForURL('**/chapter02.html');
  await page.goto(base + '/chapter02.html?battle=legacy');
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
  await ready();await game.locator('[data-panel=intel]').click();await game.locator('#diagnostic').check();await game.locator('#close-drawer').click();await snap('grid');
  const initialBattle = await progress();
  async function resume(state) {
    await page.evaluate(
      (s) => localStorage.setItem('ginka.ep02.v1', JSON.stringify(s)),
      state,
    );
    await page.reload();
    await click('#resume');
  }
  async function cell(key) {
    const frame = await ready();
    const bounds = await page.locator('#defense iframe').boundingBox();
    // Map coordinates already include zoom and pan. Move HUD-covered cells into view.
    for (let attempt = 0; attempt < 5; attempt++) {
      const point = await frame.evaluate(key => {
        const tile = s01Debug.snapshot().map.find(t => t.x + ',' + t.y === key);
        const {x, y} = tile.screen;
        return {x, y, visible: !!document.elementFromPoint(x, y)?.closest('#map')};
      }, key);
      if (point.visible) {
        await page.mouse.click(bounds.x + point.x, bounds.y + point.y);
        await ready();
        return;
      }
      const centerX = bounds.width * .49, centerY = bounds.height * .45;
      await page.mouse.move(bounds.x + centerX, bounds.y + centerY);
      await page.mouse.down();
      await page.mouse.move(
        bounds.x + centerX + Math.max(-320, Math.min(320, centerX - point.x)),
        bounds.y + centerY + Math.max(-200, Math.min(200, centerY - point.y)),
        {steps: 12},
      );
      await page.mouse.up();
    }
    throw new Error('Cell remains under the HUD: ' + key);
  }
  async function replay(route) {
    await fast();
    let round=(await progress()).battle.round;
    for (const [id, to, target] of route.steps) {
      if (id === 'end') {
        await ready();
        const current=(await progress()).battle;
        round++;
        if (current.outcome || current.round >= round) continue;
        await game.locator('#end').click();if(await game.locator('#confirm').isVisible())await game.locator('#confirm-yes').click();await ready();
        continue;
      }
      const b = (await progress()).battle;
      const u = b.units.find((a) => a.id === id);
      const pos = (o) => o.x + ',' + o.y;
      await game.locator('[data-unit='+id+']').click();
      if (to !== pos(u)) await cell(to);
      if (target) {
        if (to === pos(u)) await game.locator(target === 'lilia' ? '#skill' : '#attack').click();
        await cell(pos(b.units.find((a) => a.id === target)));
        await game.locator('#execute').click();
        if (target === 'lilia') {
          await check('[data-beat="ep02-473"]');
          await skip();
          await fast();
        } else await ready();
      } else await game.locator('#wait').click();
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
    await game.locator(['fallen','breach'].includes(outcome)?'#retry':'#return').click();
    if (['fallen', 'breach'].includes(outcome)) {
      await ready();
      assert.deepEqual((await progress()).battle, initialBattle.battle);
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
