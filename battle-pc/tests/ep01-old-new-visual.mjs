/**
 * 第1話の戦闘画面を、新実装(戦闘API)と旧実装(?battle=old)で同じ操作をして見比べる(ローカル実行)。
 *
 *   開発サーバーを2つ起動してから実行する(セーブを分けるため、ポートを分ける):
 *     npm run dev -- --port 4194 --strictPort      # 新実装用
 *     npm run dev -- --port 4195 --strictPort      # 旧実装用
 *     node tests/ep01-old-new-visual.mjs [出力先フォルダ]
 *
 * 同じテスト用セーブ(ep01-preview.html の「戦闘の最初」)から、決まった手順(tests/ep01-routes.json)を標準速度で操作し、
 * 操作が落ち着くたびに 画面の状態(ラウンド、フェイズ、各ユニットの位置・HP・画面上の座標、選択、カメラ位置、
 * 通知文、ユニットカードの表示、レベルと経験値)と画面の画像を記録する。勝利後は、ADV へ戻った時点の保存データを比べる。敵フェイズ中は、通知文の移り変わりと所要時間を記録する。
 * 旧実装をもう1回動かして「同じ実装どうしでも出る揺れ」を測り、新旧の差と比べる。
 */
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

const NEW = process.env.EP01_NEW || 'http://127.0.0.1:4194', OLD = process.env.EP01_OLD || 'http://127.0.0.1:4195';
const out = process.argv[2] || 'evidence/ep01-old-new';
fs.mkdirSync(out, { recursive: true });
const routes = JSON.parse(fs.readFileSync('tests/ep01-routes.json', 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run(browser, base, impl, tag) {
  const page = await browser.newPage({ viewport: { width: 1672, height: 941 } });
  page.setDefaultTimeout(45000);
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { if (location.pathname.endsWith('stage01.html')) { const u = new URL(location.href); u.searchParams.set('debug', '1'); history.replaceState(null, '', u); } });
  const game = page;
  async function ready() { await page.locator('#map canvas').waitFor(); await page.waitForFunction(() => window.s01Debug && !s01Debug.snapshot().busy); return page; }
  const look = (frame) => frame.evaluate(() => {
    const s = s01Debug.snapshot(), t = (id) => document.getElementById(id)?.textContent ?? '';
    return {
      round: t('round'), phase: t('phase'), remaining: t('remaining'), enemies: t('enemy-count'), notice: t('notice'),
      cards: [...document.querySelectorAll('#cards [data-unit]')].map((c) => c.className + '|' + c.textContent),
      buttons: ['move', 'attack', 'skill', 'wait', 'end', 'cancel'].map((id) => id + ':' + document.getElementById(id).disabled),
      selected: s.selected, command: s.command, pendingMove: s.pendingMove, pan: s.pan,
      details: t('details'),
      units: s.units.map((u) => ({ id: u.id, x: u.x, y: u.y, hp: u.hp, maxHp: u.maxHp, atk: u.atk, def: u.def, growth: u.growth, acted: u.acted, exposed: u.exposed, screen: { x: Math.round(u.screen.x), y: Math.round(u.screen.y) } })),
      result: document.getElementById('result').open ? t('result-title') + '/' + t('result-text') : null,
    };
  });
  const trace = [];
  async function mark(name, shot = true) {
    const frame = await ready();
    await sleep(350); // 演出の後始末(効果の消去)を待つ
    const state = await look(frame);
    let hash = null;
    if (shot) { const png = await page.screenshot(); hash = createHash('sha1').update(png).digest('hex'); if (/結果|開始/.test(name)) fs.writeFileSync(`${out}/${tag}-${name}.png`, png); }
    trace.push({ name, state, hash });
  }
  async function cell(key) {
    const frame = await ready(), bounds = { x: 0, y: 0, width: 1672, height: 941 };
    for (let attempt = 0; attempt < 5; attempt++) {
      const point = await frame.evaluate((k) => { const tile = s01Debug.snapshot().map.find((t) => t.x + ',' + t.y === k); const { x, y } = tile.screen; return { x, y, visible: !!document.elementFromPoint(x, y)?.closest('#map') }; }, key);
      if (point.visible) { await page.mouse.click(bounds.x + point.x, bounds.y + point.y); await ready(); return; }
      const cx = bounds.width * .49, cy = bounds.height * .45;
      await page.mouse.move(bounds.x + cx, bounds.y + cy); await page.mouse.down();
      await page.mouse.move(bounds.x + cx + Math.max(-320, Math.min(320, cx - point.x)), bounds.y + cy + Math.max(-200, Math.min(200, cy - point.y)), { steps: 12 });
      await page.mouse.up();
    }
    throw new Error('マスが操作部品の下にある: ' + key);
  }
  const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('ginka.ep01.v1')));
  const live = () => page.evaluate(() => { const s = s01Debug.snapshot(); return { phase: s.phase, units: s.units }; });

  for (const [ri, route] of routes.entries()) {
    const R = 'r' + (ri + 1);
    await page.goto(base + '/ep01-preview.html');
    await page.click(`[data-save="battle-start"][data-impl="${impl}"]`);
    await page.waitForURL(/stage01.html/);
    assert.equal(page.url().includes('battle=old'), impl === 'old', '実装の切り替え');
    await mark(`${R}-開始`);
    let n = 0;
    for (const [id, to, target] of route.steps) {
      n++;
      const last = n === route.steps.length;
      if (id === 'end') {
        const frame = await ready();
        if ((await live()).phase !== 'ally') continue;
        const notices = [], banners = [], t0 = Date.now();
        if (await page.locator('#phase-transition').evaluate((d) => d.open)) await page.locator('#phase-proceed').click();
        else { await page.locator('#end').click(); if (await page.locator('#confirm').isVisible()) await page.locator('#confirm-yes').click(); }
        for (;;) {
          const s = await frame.evaluate(() => ({ busy: s01Debug.snapshot().busy, notice: document.getElementById('notice').textContent, banner: document.getElementById('banner').hidden ? '' : document.getElementById('banner').textContent }));
          if (s.notice && notices.at(-1) !== s.notice) notices.push(s.notice);
          if (s.banner && banners.at(-1) !== s.banner) banners.push(s.banner);
          if (!s.busy && Date.now() - t0 > 400) break;
          await sleep(40);
        }
        trace.push({ name: `${R}-${n}-敵フェイズ`, notices: { notices, banners }, ms: Date.now() - t0 });
        await mark(`${R}-${n}-敵フェイズ後`);
        continue;
      }
      const b = await live(), u = b.units.find((a) => a.id === id), pos = (o) => o.x + ',' + o.y;
      await page.locator('[data-unit=' + id + ']').click();
      await mark(`${R}-${n}-${id}-選択`, false);
      if (to !== pos(u)) { await cell(to); await mark(`${R}-${n}-${id}-移動`); }
      if (target) {
        if (to === pos(u)) await page.locator('#attack').click();
        await cell(pos(b.units.find((a) => a.id === target)));
        const forecast = await page.locator('#forecast').innerText();
        trace.push({ name: `${R}-${n}-${id}-予測`, forecast });
        await page.locator('#execute').click();
      } else await page.locator('#wait').click();
      // 勝利の一手の後は、余韻のあと自動で ADV へ戻る。戻った時点の保存データを記録する
      if (last && route.outcome === 'victory') {
        await page.waitForURL(/chapter01.html/, { timeout: 45000 });
        const s = await progress();
        assert.equal(page.url().includes('battle=old'), impl === 'old', 'ADV へ戻る時も実装の指定が引き継がれる');
        trace.push({ name: `${R}-勝利後の保存データ`, state: { scene: s.scene, line: s.line, result: s.result, eastFarmWolvesRepelled: s.eastFarmWolvesRepelled, battle: s.battle ?? null, allies: s.allies } });
        const got = s.allies.map((x) => ({ id: x.id, level: x.growth.level, exp: x.growth.exp, hp: x.hp, maxHp: x.maxHp, atk: x.atk, def: x.def }));
        assert.deepEqual(got, route.allies, tag + ' ' + route.name + ' 戦闘後の味方');
      } else await mark(`${R}-${n}-${id}-行動後`);
    }
    if (route.outcome !== 'victory') { await mark(`${R}-結果`); assert.equal((await live()).phase, route.outcome, tag + ' ' + route.name); }
  }
  await page.close();
  return { trace, errors };
}

function compare(a, b) {
  const diffs = []; let shots = 0, sameShots = 0; const times = [];
  assert.equal(a.trace.length, b.trace.length, '記録の数');
  a.trace.forEach((x, i) => {
    const y = b.trace[i];
    if (x.name !== y.name) diffs.push(`${x.name}: 記録の種類が違う(${y.name})`);
    for (const k of ['state', 'notices', 'forecast']) if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) diffs.push(`${x.name}: ${k}\n    A ${JSON.stringify(x[k])}\n    B ${JSON.stringify(y[k])}`);
    if (x.hash && y.hash) { shots++; if (x.hash === y.hash) sameShots++; }
    if (x.ms !== undefined) times.push([x.name, x.ms, y.ms]);
  });
  return { diffs, shots, sameShots, times };
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const neu = await run(browser, NEW, 'new', 'new');
  const old = await run(browser, OLD, 'old', 'old');
  const old2 = await run(browser, OLD, 'old', 'old2');
  const main = compare(neu, old), noise = compare(old, old2);
  const lines = [];
  lines.push(`手順: ${routes.map((r) => r.name).join(' / ')}(標準速度)`);
  lines.push(`記録点: ${neu.trace.length}`);
  lines.push(`実行時エラー: 新 ${neu.errors.length} / 旧 ${old.errors.length}`);
  lines.push(`画面の状態・通知文・予測表示の違い: 新と旧 ${main.diffs.length} 件 / 旧と旧(揺れの基準) ${noise.diffs.length} 件`);
  lines.push(`画像が完全に同じだった記録点: 新と旧 ${main.sameShots}/${main.shots} / 旧と旧 ${noise.sameShots}/${noise.shots}`);
  lines.push('敵フェイズの所要時間(ミリ秒): 記録点, 新, 旧, 旧2回目');
  main.times.forEach(([name, a, b], i) => lines.push(`  ${name}: ${a}, ${b}, ${noise.times[i][2]}`));
  if (main.diffs.length) lines.push('', '新と旧の違い:', ...main.diffs.slice(0, 40));
  if (noise.diffs.length) lines.push('', '旧と旧の違い(揺れ):', ...noise.diffs.slice(0, 10));
  fs.writeFileSync(`${out}/RESULT.txt`, lines.join('\n') + '\n');
  console.log(lines.join('\n'));
  assert.equal(neu.errors.length + old.errors.length, 0, '実行時エラー');
} finally { await browser.close(); }
