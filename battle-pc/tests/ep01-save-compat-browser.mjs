/**
 * 第1話: ブラウザ上での保存データの互換確認(ローカル実行)。
 *   node tests/ep01-save-compat-browser.mjs   (EP01_BASE で開発サーバーを指定。既定 http://127.0.0.1:4194)
 * 戦闘の途中(仮移動中・攻撃後)でページを読み込み直し、選択・仮移動・HP・経験値・取り消しの可否が保たれることを、
 * 「新→新」「旧→旧」「旧で保存→新で再開」「新で保存→旧で再開」の4通りで確かめる。
 */
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const base = process.env.EP01_BASE || 'http://127.0.0.1:4194';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const q = (impl) => '/stage01.html?story=ep01&debug=1' + (impl === 'old' ? '&battle=old' : '');
try {
  for (const [from, to] of [['new', 'new'], ['old', 'old'], ['old', 'new'], ['new', 'old']]) {
    const page = await browser.newPage({ viewport: { width: 1672, height: 941 } });
    page.setDefaultTimeout(45000);
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => { if (location.pathname.endsWith('stage01.html')) { const u = new URL(location.href); u.searchParams.set('debug', '1'); history.replaceState(null, '', u); } });
    const ready = () => page.waitForFunction(() => window.s01Debug && !s01Debug.snapshot().busy);
    const snap = () => page.evaluate(() => { const s = s01Debug.snapshot(); return { round: s.round, phase: s.phase, selected: s.selected, command: s.command, pendingMove: s.pendingMove, units: s.units.map((u) => ({ id: u.id, x: u.x, y: u.y, hp: u.hp, acted: u.acted, growth: u.growth })), cancel: document.getElementById('cancel').disabled, notice: document.getElementById('notice').textContent }; });
    const cell = async (key) => { const p = await page.evaluate((k) => s01Debug.snapshot().map.find((t) => t.x + ',' + t.y === k).screen, key); await page.mouse.click(p.x, p.y); await ready(); };
    await page.goto(base + '/ep01-preview.html');
    await page.click(`[data-save="battle-start"][data-impl="${from}"]`);
    await page.waitForURL(/stage01\.html/); await ready();
    // リリアが移動して攻撃 → ミーナを仮移動した状態で止める
    await page.click('[data-unit=lilia]'); await cell('4,6'); await cell('4,5'); await page.click('#execute'); await ready();
    await page.click('[data-unit=mina]'); await cell('3,7'); await ready();
    const before = await snap();
    assert.equal(before.selected, 'mina'); assert.deepEqual(before.pendingMove, { id: 'mina', from: { x: 3, y: 9 } });
    assert.deepEqual(before.units.find((u) => u.id === 'lilia').growth, { name: 'リリア', level: 1, exp: 10, speed: 0 });
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ginka.ep01.v1')).battle);
    // もう一方の実装で開き直す
    await page.goto(base + q(to)); await ready();
    const after = await snap();
    assert.deepEqual({ ...after, notice: '' }, { ...before, notice: '' }, `${from} → ${to}: 再開後の盤面`);
    const resaved = await page.evaluate(() => JSON.parse(localStorage.getItem('ginka.ep01.v1')).battle);
    assert.deepEqual(resaved, saved, `${from} → ${to}: 保存データがそのまま保たれる`);
    // 再開後も続けられる: 仮移動を戻す → リリアの攻撃を取り消す(HPと経験値が戻る)
    await page.mouse.click(800, 400, { button: 'right' }); await ready();
    assert.equal((await snap()).pendingMove, null);
    await page.click('#cancel'); await ready();
    const undone = await snap();
    assert.equal(undone.units.find((u) => u.id === 'w1').hp, 18);
    assert.equal(undone.units.find((u) => u.id === 'lilia').growth.exp, 0);
    assert.deepEqual(errors, []);
    console.log(`${from} で保存 → ${to} で再開: OK`);
    await page.close();
  }
} finally { await browser.close(); }
