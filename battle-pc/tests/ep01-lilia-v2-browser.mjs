/**
 * 第1話リリアルート(台本 v2)を実ブラウザで通し、画面写真を evidence/ep01-lilia-v2/ に残す。
 *   EP01_BASE=http://127.0.0.1:4317 node tests/ep01-lilia-v2-browser.mjs [case ...]
 * case を省くと全部。case: intact wounded wagonLost roomIntact roomWounded preRoad battle saves
 */
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const base = process.env.EP01_BASE ?? 'http://127.0.0.1:4317';
const out = fileURLToPath(new URL('../evidence/ep01-lilia-v2/', import.meta.url));
mkdirSync(out, {recursive: true});
const only = process.argv.slice(2);
const browser = await chromium.launch({channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio']});
const results = {};

async function open(path, seed) {
  const context = await browser.newContext({viewport: {width: 1280, height: 720}});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => { errors.push('native dialog: ' + d.message()); void d.dismiss(); });
  await page.addInitScript(seed => {
    if (localStorage.getItem('ginka.playerName') === null) {
      localStorage.setItem('ginka.playerName', 'カイ');
      if (seed) localStorage.setItem('ginka.ep01.v1', JSON.stringify(seed));
    }
  }, seed ?? null);
  await page.goto(base + path);
  return {page, errors, close: () => context.close()};
}
const shot = (page, name) => page.screenshot({path: out + name + '.png'});
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('ginka.ep01.v1') ?? 'null'));

/**
 * 再生中の場面を最後まで送る。通った行(data-beat)の並びを返す。
 * shots: {beatId: ファイル名}、choose: 選択肢が出るたびに呼ばれ、押すボタンの文字(先頭一致)を返す、
 * backAt: {beatId: 回数} その行に着いたら「戻る」(右クリック)を回数ぶん行う(1回だけ)
 */
async function runScene(page, {shots = {}, choose, backAt = {}, until} = {}) {
  await page.locator('.spatial-root[data-beat]').first().waitFor();
  const seq = [], provisional = [];
  const backed = new Set();
  const deadline = Date.now() + 300_000;
  let last = null;
  while (Date.now() < deadline) {
    const state = await page.evaluate(() => {
      const roots = Array.from(document.querySelectorAll('.spatial-root[data-beat]')).filter(n => n.getClientRects().length);
      const root = roots[roots.length - 1];
      const dialog = document.querySelector('dialog.berna-return[open]');
      return {
        beat: root?.getAttribute('data-beat') ?? null,
        provisional: !!root?.hasAttribute('data-provisional'),
        choices: dialog ? Array.from(dialog.querySelectorAll('button')).map(b => b.textContent ?? '') : null,
      };
    });
    if (!state.beat) break;
    if (state.beat !== last) {
      last = state.beat;
      seq.push(state.beat);
      if (state.provisional) provisional.push(state.beat);
      if (shots[state.beat] && !state.choices) {
        await page.waitForTimeout(1300);
        await shot(page, shots[state.beat]);
      }
      if (until === state.beat) break;
      if (backAt[state.beat] && !backed.has(state.beat)) {
        backed.add(state.beat);
        for (let i = 0; i < backAt[state.beat]; i++) {
          await page.mouse.click(14, 20, {button: 'right'});
          await page.waitForTimeout(350);
        }
        last = null;
        continue;
      }
    }
    if (state.choices) {
      const label = choose?.(state.choices, state.beat);
      if (!label) break;
      await page.waitForTimeout(500);
      if (shots[state.beat + ':choice']) { await shot(page, shots[state.beat + ':choice']); delete shots[state.beat + ':choice']; }
      // A / B は並び順(1番目 / 2番目)で押す。それ以外はボタンの文字で探す
      const buttons = page.locator('dialog.berna-return[open] button');
      await (label === 'A' ? buttons.nth(0) : label === 'B' ? buttons.nth(1) : buttons.filter({hasText: label}).first()).click();
      await page.waitForTimeout(300);
      last = null;
      continue;
    }
    await page.mouse.click(14, 20);
    await page.waitForTimeout(160);
  }
  assert.ok(Date.now() < deadline, '場面が終わりませんでした: ' + seq.slice(-3).join(','));
  return {seq, provisional};
}
const rows = (seq, prefix) => seq.filter(id => id.startsWith(prefix)).map(id => id.slice(prefix.length));
const has = (list, yes, no) => {
  for (const id of yes) assert.ok(list.includes(id), '行 ' + id + ' が表示されるはず: ' + list.join(' '));
  for (const id of no) assert.ok(!list.includes(id), '行 ' + id + ' は表示されないはず: ' + list.join(' '));
};
const range = (a, b) => Array.from({length: b - a + 1}, (_, i) => String(a + i));

async function postRoad(name, flags, shots, yes, no) {
  const {page, errors, close} = await open('/chapter01.html?preview=post-road&flags=' + flags);
  await page.locator('#episode-begin').click();
  const {seq, provisional} = await runScene(page, {shots: Object.fromEntries(Object.entries(shots).map(([no, file]) => ['post2-' + no, name + '-' + file]))});
  const shown = rows(seq, 'post2-');
  has(shown, yes, no);
  assert.equal(shown.at(-1), '60');
  // 条件の付かない行は、どのケースでも全部表示される
  has(shown, range(1, 11).concat(range(15, 19), range(21, 54), range(57, 60)), []);
  assert.deepEqual(errors, []);
  results[name] = {flags, rows: shown.join(' '), provisional: rows(provisional, 'post2-').join(' ')};
  await close();
}

async function room(name, flags, yes, no) {
  // 進行データがある状態(戦闘後の帰宿を終えたところ)で開く。選んだ値は、この進行データに保存される
  const {page, errors, close} = await open('/chapter01.html?preview=lilia-light&flags=' + flags, {scene: 5, line: 1059, collaborators: [], rules: 'ginka_v7', scriptVersion: 2, preRoadVersion: 1, minaMet: true});
  const launch = page.locator('#episode-begin');
  // 1回目: A を選んで最後まで
  await launch.click();
  const a = await runScene(page, {
    shots: {'light2-17': name + '-row17', 'light2-18': name + '-row18', 'light2-24:choice': name + '-choice', 'light2-A1': name + '-A1', 'light2-A4': name + '-A4'},
    choose: () => 'A',
  });
  const first = rows(a.seq, 'light2-');
  has(first, range(1, 16).concat(yes, range(19, 24), ['A1', 'A2', 'A3', 'A4']), no.concat(['B1', 'B12']));
  assert.equal(first.at(-1), 'A4');
  await launch.waitFor({state: 'visible'});
  assert.equal((await saved(page))?.routeFlags?.choice, 'A');
  // 2回目: A を選んだあと「戻る」で選択肢まで戻り、B を選び直して最後まで
  await launch.click();
  let picks = 0;
  const b = await runScene(page, {
    shots: {'light2-B1': name + '-B1', 'light2-B4': name + '-B4', 'light2-B9': name + '-B9', 'light2-B12': name + '-B12'},
    choose: () => picks++ ? 'B' : 'A',
    backAt: {'light2-A2': 2},
  });
  const second = rows(b.seq, 'light2-');
  assert.equal(picks, 2, '選択肢へ戻って選び直せる');
  has(second, ['A1', 'A2'].concat(range(1, 12).map(n => 'B' + n)), ['A3', 'A4']);
  assert.equal(second.at(-1), 'B12');
  await launch.waitFor({state: 'visible'});
  const stored = await saved(page);
  assert.equal(stored?.routeFlags?.choice, 'B');
  const campaign = await page.evaluate(() => localStorage.getItem('ginka.campaign.v1') ?? '');
  assert.ok(/"choice":"B"/.test(campaign), 'キャンペーン状態にも choice が入る');
  assert.deepEqual(errors, []);
  results[name] = {flags, first: first.join(' '), second: second.join(' '), provisional: rows(a.provisional.concat(b.provisional), 'light2-').join(' ')};
  await close();
}

const cases = {
  async ledgerContinuity() {
    for (const [name, routeFlags, used] of [
      ['potion', {liliaPotion: true}, true],
      ['wagon', {suppliedBy: 'lilia'}, true],
      ['woundOnly', {liliaWounded: true}, false],
      ['minaWagon', {suppliedBy: 'mina'}, false],
      ['neither', {}, false],
    ]) {
      const {page, errors, close} = await open('/chapter01.html?resume=ep01', {
        scene: 5, line: 1050, scriptVersion: 2, preRoadVersion: 1,
        collaborators: [], rules: 'ginka_v7', minaMet: true, routeFlags,
      });
      try {
        const post = used ? '55' : '56', light = used ? '17' : '18';
        const start = await runScene(page, {until: 'post2-' + post});
        const visible = text => page.locator('.spatial-root:visible').getByText(text, {exact: false}).first().waitFor();
        await visible(used ? '夕暮れの街道で、怪我はないと答えた、あの声を思い出す。' : '俺は小さく息を吐いた。');
        const end = await runScene(page);
        const ledger = rows(start.seq.concat(end.seq.slice(1)), 'post2-');
        assert.deepEqual(ledger.slice(ledger.indexOf('54')), ['54', post, ...range(57, 60)]);
        await page.locator('dialog.berna-return[open] button').filter({hasText: '装備手入れ室'}).click();
        const morning = await runScene(page, {until: 'light2-' + light});
        await visible(used ? '昨夜、傷薬が一つ減っていました' : '肩に、打ち身があります');
        const next = await runScene(page, {until: 'light2-19'});
        const room = rows(morning.seq.concat(next.seq.slice(1)), 'light2-');
        assert.deepEqual(room.slice(-2), [light, '19']);
        has(room, ['1', light], [used ? '18' : '17']);
        assert.deepEqual(errors, []);
        console.log(name, 'POST-' + post, 'LIGHT-' + light);
      } finally {
        await close();
      }
    }
  },
  intact: () => postRoad('1-intact', '', {12: 'post12', 56: 'ledger56'}, ['12', '56'], ['13', '14', '20', '55']),
  wounded: () => postRoad('2-wounded', 'liliaWounded,liliaPotion', {13: 'post13', 14: 'post14', 55: 'ledger55'}, ['13', '14', '55'], ['12', '20', '56']),
  wagonLost: () => postRoad('3-wagonlost', 'wagonLost', {20: 'post20'}, ['12', '20', '56'], ['13', '14', '55']),
  roomIntact: () => room('1-intact-room', '', ['18'], ['17']),
  roomWounded: () => room('2-wounded-room', 'liliaWounded,liliaPotion', ['17'], ['18']),

  async preRoad() {
    const {page, errors, close} = await open('/chapter01.html?preview=pre-road');
    await page.locator('#episode-begin').click();
    const {seq, provisional} = await runScene(page, {shots: {'road2-10': 'pre-row10-provisional', 'road2-17': 'pre-row17', 'road2-38': 'pre-row38'}});
    const shown = rows(seq, 'road2-');
    assert.deepEqual(shown, range(1, 38));
    assert.deepEqual(rows(provisional, 'road2-'), ['10']);
    assert.deepEqual(errors, []);
    results.preRoad = {rows: shown.join(' '), provisional: '10'};
    await close();
  },

  /** 戦闘(荷馬車・補給・会話・待機の確認)→ 戦闘後 → 行き先 → 装備手入れ室 まで、保存されたフラグで通す */
  async battle() {
    const {page, errors, close} = await open('/chapter01.html');
    await page.locator('#episode-battle').click();
    await page.waitForURL(/campaign-battle\.html/);
    await page.locator('#party button').first().waitFor();
    // 開幕の2行(ミーナ → 従者)
    const bubble = page.locator('#battle-talk .battle-bubble');
    await bubble.filter({hasText: '荷馬車は民家の脇'}).waitFor();
    await page.waitForTimeout(300);
    await shot(page, 'battle-01-opening-mina');
    await bubble.filter({hasText: '荷台に傷薬があります'}).waitFor();
    assert.equal(await bubble.locator('b').innerText(), 'カイ', '従者の名前はプレイヤー名で出る');
    await page.waitForTimeout(300);
    await shot(page, 'battle-02-opening-servant');
    // 部隊欄は加入済みの2人だけ。荷馬車は (6,1)
    assert.deepEqual(await page.locator('#cards .card').evaluateAll(cards => cards.map(c => c.textContent.includes('リリア') ? 'リリア' : c.textContent.includes('ミーナ') ? 'ミーナ' : c.textContent)), ['リリア', 'ミーナ']);
    assert.equal(await page.locator('#party').getByText('未出撃').count(), 0);
    const anchor = n => [n.style.left, n.style.top];
    assert.deepEqual(await page.locator('.piece.wagon').evaluate(anchor), await page.locator('[data-cell="6,1"]').evaluate(anchor));
    await bubble.waitFor({state: 'detached'});
    // 待機の確認はゲーム内の表示(ブラウザの confirm は出ない)
    await page.locator('#party button').filter({hasText: 'リリア'}).click();
    const lilia = await page.locator('[data-cell="2,5"]').boundingBox();
    await page.mouse.click(lilia.x + lilia.width / 2, lilia.y + lilia.height / 2);
    const confirm = page.locator('dialog.field-confirm[open]');
    await confirm.waitFor();
    assert.equal(await confirm.locator('p').innerText(), 'リリアはこのマスで待機しますか？');
    await shot(page, 'battle-03-wait-confirm');
    await confirm.getByRole('button', {name: 'やめる'}).click();
    await confirm.waitFor({state: 'detached'});
    assert.equal((await saved(page)).labSnapshot.state.units.find(u => u.id === 'lilia').acted, false);
    // 荷馬車を調べる
    const wagonCell = await page.locator('[data-cell="6,1"]').boundingBox();
    await page.mouse.click(14, 300, {button: 'right'});
    await page.mouse.click(wagonCell.x + wagonCell.width / 2, wagonCell.y + wagonCell.height / 2);
    await page.waitForTimeout(200);
    await shot(page, 'battle-04-wagon-inspect');
    // 誰も動かずに行動終了 → 最初の荒狼が荷馬車を襲う(戦う味方に届かない時だけ荷馬車を狙う)
    await page.getByRole('button', {name: '行動終了', exact: true}).click();
    await bubble.filter({hasText: '荷馬車には、近づけさせません'}).waitFor({timeout: 30_000});
    await page.waitForTimeout(300);
    await shot(page, 'battle-05-wagon-hit');
    await page.waitForFunction(() => /味方フェーズ/.test(document.querySelector('#round')?.textContent ?? '') && !document.querySelector('footer[inert]'));
    let one = await saved(page);
    assert.equal(one.routeFlags.wagonHit, true);
    assert.equal(one.routeFlags.wagonLost, false);
    assert.ok(one.battleEvents.includes('wagonFirstHit') && one.battleEvents.includes('battleStart'));
    // 補給: 傷ついたリリアを荷馬車の隣(5,1)に置いた途中データから再開する
    const edit = fn => page.evaluate(([source]) => {
      const one = JSON.parse(localStorage.getItem('ginka.ep01.v1'));
      new Function('units', 'state', source)(one.labSnapshot.state.units, one.labSnapshot.state);
      localStorage.setItem('ginka.ep01.v1', JSON.stringify(one));
    }, [fn]);
    await edit(`const l = units.find(u => u.id === 'lilia'); l.x = 5; l.y = 1; l.hp = 8; l.acted = false;`);
    await page.reload();
    await page.locator('#party button').first().waitFor();
    await page.waitForTimeout(600);
    assert.equal(await bubble.count(), 0, '再開では開幕の会話を繰り返さない');
    await page.locator('#party button').filter({hasText: 'リリア'}).click();
    const supply = page.locator('#targets button').filter({hasText: '補給を受ける'});
    await supply.waitFor();
    await shot(page, 'battle-06-supply-command');
    await supply.click();
    await bubble.filter({hasText: '王都から運んできたばかりの品です'}).waitFor();
    await page.waitForTimeout(300);
    await shot(page, 'battle-07-supply-servant');
    await bubble.filter({hasText: 'そこから動かないでください'}).waitFor();
    await page.waitForTimeout(300);
    await shot(page, 'battle-08-supply-lilia');
    one = await saved(page);
    assert.equal(one.routeFlags.suppliedBy, 'lilia');
    assert.equal(one.labSnapshot.state.units.find(u => u.id === 'lilia').hp, 18);
    assert.equal(one.labSnapshot.state.units.find(u => u.team === 'neutral').supplies, 0);
    await bubble.waitFor({state: 'detached'});
    // 補給は1戦闘に1回: もう一度隣にいても、コマンドは出ない
    await edit(`const l = units.find(u => u.id === 'lilia'); l.hp = 8; l.acted = false;`);
    await page.reload();
    await page.locator('#party button').first().waitFor();
    await page.locator('#party button').filter({hasText: 'リリア'}).click();
    await page.waitForTimeout(300);
    assert.equal(await supply.count(), 0);
    // 頭目だけを残し、リリアを隣に置いて撃退する(演出と、勝利後のフラグの引き継ぎを見る)
    await edit(`
      const boss = units.find(u => u.boss);
      for (const u of units) if (u.team === 'enemy' && u !== boss) { u.hp = 0; u.alive = false; }
      boss.hp = 1;
      const l = units.find(u => u.id === 'lilia'); l.x = boss.x - 1; l.y = boss.y; l.hp = l.maxhp; l.acted = false; l.skl = 60;
    `);
    await page.reload();
    await page.locator('#party button').first().waitFor();
    await page.locator('#party button').filter({hasText: 'リリア'}).click();
    const attack = page.getByRole('button', {name: '攻撃', exact: true});
    await attack.click();
    await attack.click();
    await bubble.filter({hasText: '退きなさい。ここは、人の通る道です'}).waitFor({timeout: 30_000});
    await page.waitForTimeout(250);
    await shot(page, 'battle-09-boss-retreat');
    const proceed = page.getByRole('button', {name: '物語へ進む'});
    await proceed.waitFor({timeout: 60_000});
    await shot(page, 'battle-10-result');
    assert.equal(await page.getByText('討伐').count(), 0, '頭目は「討伐」と表示しない');
    await proceed.click();
    await page.waitForURL(/chapter01\.html\?resume=ep01/);
    one = await saved(page);
    assert.deepEqual({suppliedBy: one.routeFlags.suppliedBy, wagonHit: one.routeFlags.wagonHit, wagonLost: one.routeFlags.wagonLost, liliaWounded: one.routeFlags.liliaWounded, liliaPotion: one.routeFlags.liliaPotion},
      {suppliedBy: 'lilia', wagonHit: true, wagonLost: false, liliaWounded: false, liliaPotion: false});
    assert.equal(one.labSnapshot, undefined);
    const campaign = await page.evaluate(() => localStorage.getItem('ginka.campaign.v1') ?? '');
    assert.ok(/"suppliedBy":"lilia"/.test(campaign), 'キャンペーン状態にもフラグが入る');
    // 戦闘後: 保存されたフラグで分岐する(リリアが補給を受けた → 帳簿は行55)。行き先選択まで
    const post = await runScene(page, {shots: {'post2-12': 'battle-11-post12', 'post2-55': 'battle-12-ledger55'}, choose: () => null});
    const shown = rows(post.seq, 'post2-');
    has(shown, ['12', '55', '60'], ['13', '14', '20', '56']);
    const places = await page.locator('dialog.berna-return[open] button').allTextContents();
    await shot(page, 'battle-13-destinations');
    assert.ok(places.some(t => t.includes('装備手入れ室')), places.join(' / '));
    assert.ok(!places.some(t => t.includes('私室')), '私室は行き先に出ない: ' + places.join(' / '));
    // ?private=1 の時だけ私室が出る
    await page.goto(base + '/chapter01.html?resume=ep01&private=1');
    await page.locator('dialog.berna-return[open] button').first().waitFor();
    const withPrivate = await page.locator('dialog.berna-return[open] button').allTextContents();
    assert.ok(withPrivate.some(t => t.includes('私室')), withPrivate.join(' / '));
    await page.goto(base + '/chapter01.html?resume=ep01');
    await page.locator('dialog.berna-return[open] button').filter({hasText: '装備手入れ室'}).click();
    // 装備手入れ室: リリアが荷馬車で補給 → 行17。B を選ぶ
    const light = await runScene(page, {choose: (choices) => choices.some(c => c.includes('装備手入れ室') || c.includes('食堂')) ? null : 'B'});
    const lightRows = rows(light.seq, 'light2-');
    has(lightRows, ['17', 'B1', 'B12'], ['18', 'A1']);
    one = await saved(page);
    assert.equal(one.routeFlags.choice, 'B');
    assert.deepEqual(errors, []);
    results.battle = {places: places.join(' / '), withPrivate: withPrivate.join(' / '), post: shown.join(' '), room: lightRows.join(' '), routeFlags: one.routeFlags};
    await close();
  },

  /** v1 の途中データは、その場面の冒頭から v2 で始まる(データは消えない) */
  async saves() {
    for (const [name, seed, first] of [
      ['road', {scene: 1, line: 30, preRoadVersion: 1, collaborators: [], rules: 'ginka_v7'}, 'road2-1'],
      ['post', {scene: 5, line: 1040, preRoadVersion: 1, collaborators: [], rules: 'ginka_v7', minaMet: true}, 'post2-1'],
    ]) {
      const {page, errors, close} = await open('/chapter01.html?resume=ep01', seed);
      const root = page.locator('.spatial-root[data-beat]').first();
      await root.waitFor();
      assert.equal(await root.getAttribute('data-beat'), first, name);
      const one = await saved(page);
      assert.equal(one.scriptVersion, 2);
      assert.equal(one.rules, 'ginka_v7');
      assert.deepEqual(errors, []);
      await close();
    }
    results.saves = 'v1 の途中データ(街道 行30 / 戦闘後 行40)は、どちらも場面の冒頭から再開';
  },
};

let failed = 0;
try {
  for (const [name, run] of Object.entries(cases)) {
    if (only.length && !only.includes(name)) continue;
    const started = Date.now();
    try { await run(); console.log('OK  ', name, Math.round((Date.now() - started) / 1000) + 's'); }
    catch (error) { failed++; console.log('FAIL', name, error?.message ?? error); results[name] = {error: String(error?.message ?? error)}; }
  }
} finally {
  await browser.close();
}
if (!only.length) writeFileSync(out + 'results.json', JSON.stringify(results, null, 2));
else console.log(JSON.stringify(results, null, 2));
process.exit(failed ? 1 : 0);
