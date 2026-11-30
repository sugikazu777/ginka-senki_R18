/**
 * S01 の6人戦の戦闘画面を、新実装(戦闘API)と旧実装(?battle=old)で同じ操作をして見比べる(ローカル実行)。
 *
 *   開発サーバーを起動してから実行する:
 *     npm run dev -- --port 4194 --strictPort
 *     node tests/s01-old-new-visual.mjs [出力先フォルダ]      (S01_BASE でサーバーを指定)
 *
 * 決まった手順(tests/s01-routes.json)を標準速度で実際のクリック操作で進め、操作が落ち着くたびに
 * 画面の状態(ラウンド、フェイズ、各ユニットの位置・HP・合流・隙・画面上の座標、選択、カメラ位置、通知文、
 * ユニットカード、詳細欄、ボタン)と画面の画像を記録する。敵フェイズ中は、通知文の移り変わり、
 * 迎撃の問い合わせの文と答え、合流の会話が出たかどうか、所要時間を記録する。
 * 旧実装をもう1回動かして「同じ実装どうしでも出る揺れ」を測り、新旧の差と比べる。
 */
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

const base = process.env.S01_BASE || 'http://127.0.0.1:4194';
const out = process.argv[2] || 'evidence/s01-old-new';
fs.mkdirSync(out, { recursive: true });
const routes = JSON.parse(fs.readFileSync('tests/s01-routes.json', 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run(browser, impl, tag) {
  const page = await browser.newPage({ viewport: { width: 1672, height: 941 } });
  page.setDefaultTimeout(45000);
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const ready = async () => { await page.locator('#map canvas').waitFor(); await page.waitForFunction(() => window.s01Debug && !s01Debug.snapshot().busy && !document.querySelector('.adv-root')); return page; };
  const look = () => page.evaluate(() => {
    const s = s01Debug.snapshot(), t = (id) => document.getElementById(id)?.textContent ?? '';
    return {
      round: t('round'), phase: t('phase'), remaining: t('remaining'), enemies: t('enemy-count'), notice: t('notice'), details: t('details'),
      cards: [...document.querySelectorAll('#cards [data-unit]')].map((c) => c.className + '|' + c.textContent),
      buttons: ['move', 'attack', 'skill', 'wait', 'end', 'cancel'].map((id) => id + ':' + document.getElementById(id).disabled),
      selected: s.selected, command: s.command, pendingMove: s.pendingMove, pan: s.pan, skillUses: s.skillUses,
      units: s.units.map((u) => ({ id: u.id, x: u.x, y: u.y, hp: u.hp, maxHp: u.maxHp, joined: u.joined, acted: u.acted, exposed: u.exposed, screen: { x: Math.round(u.screen.x), y: Math.round(u.screen.y) } })),
      result: document.getElementById('result').open ? t('result-title') + '/' + t('result-text') : null,
    };
  });
  const trace = [];
  async function mark(name, shot = true) {
    await ready(); await sleep(350);
    const state = await look();
    let hash = null;
    if (shot) { const png = await page.screenshot(); hash = createHash('sha1').update(png).digest('hex'); if (/結果|開始/.test(name)) fs.writeFileSync(`${out}/${tag}-${name}.png`, png); }
    trace.push({ name, state, hash });
  }
  async function cell(key) {
    await ready();
    for (let attempt = 0; attempt < 5; attempt++) {
      const point = await page.evaluate((k) => { const tile = s01Debug.snapshot().map.find((t) => t.x + ',' + t.y === k); const { x, y } = tile.screen; return { x, y, visible: !!document.elementFromPoint(x, y)?.closest('#map') }; }, key);
      if (point.visible) { await page.mouse.click(point.x, point.y); await ready(); return; }
      const cx = 1672 * .49, cy = 941 * .45;
      await page.mouse.move(cx, cy); await page.mouse.down();
      await page.mouse.move(cx + Math.max(-320, Math.min(320, cx - point.x)), cy + Math.max(-200, Math.min(200, cy - point.y)), { steps: 12 });
      await page.mouse.up();
    }
    throw new Error('マスが操作部品の下にある: ' + key);
  }
  const live = () => page.evaluate(() => { const s = s01Debug.snapshot(); return { phase: s.phase, round: s.round, units: s.units, skillUses: s.skillUses }; });

  for (const [ri, route] of routes.entries()) {
    const R = 'r' + (ri + 1), answers = [...route.intercepts];
    await page.goto(base + '/stage01.html?debug=1' + (impl === 'old' ? '&battle=old' : ''));
    await mark(`${R}-開始`);
    let n = 0;
    for (const [id, to, target, skill] of route.steps) {
      n++;
      if (id === 'end') {
        await ready();
        if ((await live()).phase !== 'ally') continue;
        const notices = [], banners = [], asked = [], t0 = Date.now(); let story = 0;
        if (await page.locator('#phase-transition').evaluate((d) => d.open)) await page.locator('#phase-proceed').click();
        else { await page.locator('#end').click(); if (await page.locator('#confirm').isVisible()) await page.locator('#confirm-yes').click(); }
        for (;;) {
          const s = await page.evaluate(() => ({ busy: s01Debug.snapshot().busy, notice: document.getElementById('notice').textContent, banner: document.getElementById('banner').hidden ? '' : document.getElementById('banner').textContent, ask: document.getElementById('intercept').open ? document.getElementById('intercept-text').textContent : '', adv: !!document.querySelector('.adv-root') }));
          if (s.notice && notices.at(-1) !== s.notice) notices.push(s.notice);
          if (s.banner && banners.at(-1) !== s.banner) banners.push(s.banner);
          if (s.ask) { const use = answers.shift(); assert.notEqual(use, undefined, tag + ' 想定外の迎撃の問い合わせ'); asked.push(s.ask + (use ? ' → 発動' : ' → 温存')); await page.locator(use ? '#rose-use' : '#rose-save').click(); await sleep(60); continue; }
          if (s.adv) { story++; await page.locator('.adv-next').click({ timeout: 3000 }).catch(() => { }); await sleep(120); continue; }
          if (!s.busy && Date.now() - t0 > 400) break;
          await sleep(40);
        }
        // 合流の会話が入った回は、会話を送る速さで時間が変わるので所要時間は比べない
        trace.push({ name: `${R}-${n}-敵フェイズ`, notices: { notices, banners, asked, story: story > 0 }, ...(story ? {} : { ms: Date.now() - t0 }) });
        await mark(`${R}-${n}-敵フェイズ後`);
        continue;
      }
      const b = await live(), u = b.units.find((a) => a.id === id), pos = (o) => o.x + ',' + o.y;
      await page.locator('[data-unit=' + id + ']').click();
      await mark(`${R}-${n}-${id}-選択`, false);
      if (to !== pos(u)) { await cell(to); await mark(`${R}-${n}-${id}-移動`); }
      if (target) {
        if (skill) await page.locator('#skill').click(); else if (to === pos(u)) await page.locator('#attack').click();
        await cell(pos(b.units.find((a) => a.id === target)));
        const forecast = await page.locator('#forecast').innerText();
        trace.push({ name: `${R}-${n}-${id}-予測`, forecast });
        await page.locator('#execute').click();
      } else await page.locator('#wait').click();
      await mark(`${R}-${n}-${id}-行動後`);
    }
    await mark(`${R}-結果`);
    const end = await live();
    assert.equal(end.phase, route.outcome, tag + ' ' + route.name + ' の結果');
    assert.equal(end.round, route.rounds, tag + ' ' + route.name + ' のラウンド');
    assert.equal(end.skillUses.silverRoseForesight, route.rose, tag + ' ' + route.name + ' の迎撃の残り回数');
    assert.deepEqual(end.units.map((x) => ({ id: x.id, x: x.x, y: x.y, hp: x.hp, joined: x.joined, exposed: x.exposed })), route.units, tag + ' ' + route.name + ' の最終盤面');
    assert.equal(answers.length, 0, tag + ' ' + route.name + ' 迎撃の問い合わせの回数');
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
    if (x.ms !== undefined && y.ms !== undefined) times.push([x.name, x.ms, y.ms]);
  });
  return { diffs, shots, sameShots, times };
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const neu = await run(browser, 'new', 'new');
  const old = await run(browser, 'old', 'old');
  const old2 = await run(browser, 'old', 'old2');
  const main = compare(neu, old), noise = compare(old, old2);
  const asked = neu.trace.flatMap((t) => t.notices?.asked ?? []);
  const lines = [];
  lines.push(`手順: ${routes.map((r) => r.name + '(' + r.outcome + ')').join(' / ')}(標準速度)`);
  lines.push(`記録点: ${neu.trace.length}`);
  lines.push(`実行時エラー: 新 ${neu.errors.length} / 旧 ${old.errors.length}`);
  lines.push(`迎撃の問い合わせ: ${asked.length} 回(発動 ${asked.filter((a) => a.endsWith('発動')).length}・温存 ${asked.filter((a) => a.endsWith('温存')).length})`);
  lines.push(`合流の会話が入った敵フェイズ: ${neu.trace.filter((t) => t.notices?.story).length} 回`);
  lines.push(`画面の状態・通知文・迎撃の問い合わせ・予測表示の違い: 新と旧 ${main.diffs.length} 件 / 旧と旧(揺れの基準) ${noise.diffs.length} 件`);
  lines.push(`画像が完全に同じだった記録点: 新と旧 ${main.sameShots}/${main.shots} / 旧と旧 ${noise.sameShots}/${noise.shots}`);
  const maxDiff = (t) => Math.max(0, ...t.map(([, a, b]) => Math.abs(a - b)));
  lines.push(`敵フェイズの所要時間の差(会話の入らない ${main.times.length} 回): 新と旧 最大 ${maxDiff(main.times)} ミリ秒 / 旧と旧 最大 ${maxDiff(noise.times)} ミリ秒`);
  main.times.forEach(([name, a, b], i) => lines.push(`  ${name}: ${a}, ${b}, ${noise.times[i]?.[2]}`));
  if (main.diffs.length) lines.push('', '新と旧の違い:', ...main.diffs.slice(0, 40));
  if (noise.diffs.length) lines.push('', '旧と旧の違い(揺れ):', ...noise.diffs.slice(0, 10));
  fs.writeFileSync(`${out}/RESULT.txt`, lines.join('\n') + '\n');
  console.log(lines.join('\n'));
  assert.equal(neu.errors.length + old.errors.length, 0, '実行時エラー');
} finally { await browser.close(); }
