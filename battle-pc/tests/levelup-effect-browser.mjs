/**
 * レベルアップ演出の確認(ローカル実行)。
 *   node tests/levelup-effect-browser.mjs [画像の出力先]   (LEVELUP_BASE で開発サーバーを指定。既定 http://127.0.0.1:4194)
 * 第1話のテスト用セーブ「レベルアップの直前」から、ミーナで狼を倒してレベルアップさせる。
 * 演出が出て、内容(名前、Lv の変化、上がった能力値)が正しく、終わると操作に戻れることを確かめる。新旧の両方で行う。
 */
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const dir = process.argv[2] || 'evidence/levelup';
fs.mkdirSync(dir, { recursive: true });
const base = process.env.LEVELUP_BASE || 'http://127.0.0.1:4194';
try {
 for (const impl of ['new', 'old']) {
  const page = await browser.newPage({ viewport: { width: 1672, height: 941 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { if (location.pathname.endsWith('stage01.html')) { const u = new URL(location.href); u.searchParams.set('debug', '1'); history.replaceState(null, '', u); } });
  const ready = () => page.waitForFunction(() => window.s01Debug && !s01Debug.snapshot().busy);
  await page.goto(base + '/ep01-preview.html');
  await page.click(`[data-save="near-levelup"][data-impl="${impl}"]`);
  await page.waitForURL(/stage01\.html/); await ready();
  await page.click('[data-unit=mina]');
  const p = await page.evaluate(() => s01Debug.snapshot().map.find((t) => t.x === 4 && t.y === 7).screen);
  await page.mouse.click(p.x, p.y); await page.waitForSelector('#execute'); await page.click('#execute');
  await page.waitForSelector('.levelup', { timeout: 20000 });
  assert.equal((await page.evaluate(() => s01Debug.snapshot().busy)), true, '演出中は操作を受け付けない');
  for (const [ms, name] of [[150, 'a'], [500, 'b'], [900, 'c']]) { await page.waitForTimeout(ms); await page.screenshot({ path: `${dir}/levelup-${impl}-${name}.png` }); }
  assert.equal(await page.locator('.levelup-title').innerText(), 'LEVEL UP!');
  assert.equal(await page.locator('.levelup-name').innerText(), 'ミーナ');
  assert.equal((await page.locator('.levelup-level').innerText()).split(/\s+/).join(''), 'Lv.1➜2');
  assert.deepEqual((await page.locator('.levelup-stats span').allInnerTexts()).map((t) => t.split(/\s+/).join(' ')), ['HP 26 → 28 +2', '攻撃 11 → 12 +1', '防御 3']);
  await page.waitForSelector('.levelup', { state: 'detached', timeout: 10000 }); await ready();
  const s = await page.evaluate(() => { const s = s01Debug.snapshot(); return { phase: s.phase, busy: s.busy, mina: s.units.find((u) => u.id === 'mina').growth }; });
  assert.deepEqual(s, { phase: 'ally', busy: false, mina: { name: 'ミーナ', level: 2, exp: 20, speed: 0 } });
  assert.deepEqual(errors, []);
  console.log(impl + ': レベルアップ演出 OK');
  await page.close();
 }
} finally { await browser.close(); }
