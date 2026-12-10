/** Runs the two ginka_v7 encounters through real UI inputs with an isolated browser save. */
import { chromium, type Locator, type Frame, type Page } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { campaignEngine, gameId } from '../src/campaign/encounter';
import { hollowReviewEngine } from '../src/campaign/hollowReview';
import { eastRoadEngine } from '../src/campaign/eastRoad';
import { restoreLabBattle } from '../src/engine/battle';
import { createSimpleAi } from '../tools/lab/ai/simple';
import { loadReference } from '../tools/lab/parity/harness';
import preset from '../../lab/ginka-slg-lab-v0.3.0/presets/ginka_v7.json';

const base = process.env.EP01_BASE ?? 'http://127.0.0.1:4268';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
});
const p = await browser.newPage({ viewport: { width: 1280, height: 760 } });
await p.emulateMedia({ reducedMotion: 'reduce' });
const errors: string[] = [];
p.on('pageerror', (e) => errors.push(e.message));
// 待機の確認はゲーム内の表示になった。ブラウザの確認ダイアログが出たら失敗にする
p.on('dialog', (d) => { errors.push('native dialog: ' + d.message()); void d.dismiss(); });
await p.addInitScript(`if(location.pathname.endsWith('campaign-battle.html')){
  const original=crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues=(a)=>a instanceof Uint32Array && a.length===1?a.fill(307):original(a);
}`);
declare global { interface Window { recordFirstLevelUp(name: string, gains: string[]): Promise<void> } }
const firstLevelUps: Record<string,string[]> = {};
await p.exposeFunction('recordFirstLevelUp', (name: string, gains: string[]) => { firstLevelUps[name] = gains; });
await p.addInitScript(() => {
  if (!location.pathname.endsWith('campaign-battle.html') || !location.search.includes('story=ep01')) return;
  new MutationObserver(() => {
    const plate = document.querySelector('.levelup-plate');
    if (!plate || plate.querySelector('.levelup-level b')?.textContent !== '2' || plate.hasAttribute('data-recorded')) return;
    plate.setAttribute('data-recorded','');
    const report = window.recordFirstLevelUp;
    report(plate.querySelector('.levelup-name')!.textContent!, Array.from(plate.querySelectorAll('.levelup-stats .up')).map(n => n.textContent!));
  }).observe(document, {childList:true, subtree:true});
});
async function play(stage: number) {
  const engine = stage === 1 ? hollowReviewEngine(campaignEngine.cfg) : eastRoadEngine(campaignEngine.cfg);
  const key = 'ginka.ep0' + (stage + 1) + '.v1';
  const save = () =>
    p.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key);
  let up = false,
    reinforced = false,
    reloaded = false;
  async function field(): Promise<Page | Frame> {
    if (!stage) return p;
    // A staff action may replace the board with the treatment ADV after the action animation.
    await p.waitForFunction(() => document.querySelector('.spatial-root') ||
      document.querySelector<HTMLIFrameElement>('#defense iframe')?.contentDocument?.querySelector('#party button'));
    if (await p.locator('.spatial-root').isVisible()) {
      const skip = p.locator('[data-spatial=skip]');
      if (await skip.getAttribute('aria-pressed') !== 'true') await skip.click();
    }
    await p
      .frameLocator('#defense iframe')
      .locator('#party button')
      .first()
      .waitFor();
    return p.frames().find((f) => f.url().includes('campaign-battle.html'))!;
  }
  let f = await field();
  await f.locator('#party button').first().waitFor();
  const lab = loadReference(fileURLToPath(new URL('../../lab/ginka-slg-lab-v0.3.0', import.meta.url)));
  lab.Config.apply(preset);
  const initial: ReturnType<typeof engine.core.createBattle> = lab.core.createBattle(stage, lab.core.standardRoster(stage), 307);
  const enemies = initial.units.filter(u => u.team === 'enemy');
  assert.equal(await f.locator('.piece.enemy').count(), enemies.length);
  const origin = await f.locator('[data-cell="0,0"]').boundingBox();
  assert.ok(origin);
  for (const enemy of enemies) {
    const coords = enemy.x + ',' + enemy.y;
    const piece = f.locator('.piece.enemy[data-unit="' + enemy.uid + '"]');
    assert.equal(await piece.getAttribute('data-enemy-cell'), coords, enemy.uid);
    const anchor = (n: HTMLElement | SVGElement) => [n.style.left, n.style.top];
    assert.deepEqual(await piece.evaluate(anchor), await f.locator('[data-cell="' + coords + '"]').evaluate(anchor), enemy.uid);
    // LAB ui.js iso(): +x goes upper-right, +y goes lower-right.
    const tile = await f.locator('[data-cell="' + coords + '"]').boundingBox();
    assert.ok(tile);
    assert.ok(Math.abs(tile.x - origin.x - (enemy.x + enemy.y) * origin.width / 2) < 1, enemy.uid);
    assert.ok(Math.abs(tile.y - origin.y - (enemy.y - enemy.x) * origin.height / 2) < 1, enemy.uid);
  }
  const title = f.locator('#details small').first();
  assert.equal(await title.innerText(), '白銀騎士団ベルナ駐屯部隊 隊長');
  assert.equal(await title.evaluate(n => n.getClientRects().length), 1);
  if (!stage) {
    const reference = await browser.newPage({viewport:{width:1280,height:760}});
    await reference.goto(base + '/stage01.html?story=ep01');
    await reference.locator('#cards button').first().click();
    for (const size of [{width:1280,height:760}, {width:1440,height:810}]) {
      await Promise.all([reference.setViewportSize(size), p.setViewportSize(size)]);
      await Promise.all([reference, f].map(page => page.evaluate(() =>
        new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))));
      for (const selector of ['#details .detail-portrait','.card img.portrait','#commands','#commands button']) {
        const a = await reference.locator(selector).first().boundingBox();
        const b = await f.locator(selector).first().boundingBox();
        assert.ok(a && b);
        if (selector.includes('portrait')) {
          const ratio = selector.startsWith('#details') ? .76 : .8;
          for (const k of ['width','height'] as const)
            assert.ok(Math.abs(b[k] - a[k]*ratio) < 2, selector + ' ' + k);
          continue;
        }
        for (const k of ['x','width','height'] as const)
          assert.ok(Math.abs(a[k]-b[k]) < 2, selector + ' ' + k + ': ' + a[k] + ' / ' + b[k]);
      }
      const [details,party,commands,card] = await Promise.all(['#details','#party','#commands','.card'].map(selector => f.locator(selector).first().boundingBox()));
      assert.ok(details && party && commands && card);
      for (const panel of [details,party]) assert.ok(Math.abs(panel.y+panel.height-commands.y-commands.height)<1);
      assert.ok(card.y-party.y >= 8);
      assert.equal(await f.getByRole('meter',{name:'リリア EXP'}).getAttribute('value'), '0');
    }
    await p.setViewportSize({width:1280,height:760});
    await reference.close();
  } else {
    await f.locator('#party button').filter({hasText:'エリス'}).click();
    assert.equal(await f.getByRole('meter',{name:'エリス EXP'}).getAttribute('value'), '50');
    assert.equal(await f.getByRole('meter',{name:'エリス EXP'}).getAttribute('max'), '100');
    await f.locator('#board').click({button:'right',position:{x:600,y:200}});
  }
  await f.locator('#zoom-reset').click();
  const cellBox = await f.locator('.cell').first().boundingBox();
  assert.ok(cellBox && Math.abs(cellBox.height/cellBox.width - Math.sin(Math.PI/4)) < .001);
  if (!stage) {
    const ground = await f.locator('.farm-ground').boundingBox();
    assert.ok(ground);
    // The released 3072 × 1728 painting uses 160 × (160 / sqrt(2)) diamonds.
    assert.ok(Math.abs(ground.width/cellBox.width - 3072/160) < .01);
    assert.ok(Math.abs(ground.height/cellBox.height - 1728/(160/Math.SQRT2)) < .01);
  }
  assert.equal(await f.locator('#board-view').inputValue(), 'wide130');
  await f.locator('#zoom-in').click();
  const enlarged = await f.locator('.cell').first().boundingBox();
  assert.ok(enlarged && Math.abs(enlarged.width/cellBox.width - 1.1) < .001,
    `zoom 100→110%: cell width ${cellBox.width}→${enlarged?.width}`);
  await f.locator('#zoom-reset').click();
  await f.locator('#board-view').selectOption('original');
  const flat = await f.locator('.cell').first().boundingBox();
  assert.ok(flat && Math.abs(flat.height/flat.width - 32/72) < .001);
  assert.ok(Math.abs(cellBox.width/flat.width - 1.3) < .001);
  await f.locator('#board-view').selectOption('wide130');
  await p.mouse.move(610,290);
  await p.mouse.wheel(0,-120);
  await f.waitForFunction(() => document.querySelector('#zoom-reset')?.textContent !== '100%');
  await f.locator('#zoom-reset').click();
  async function reveal(tile: Locator) {
    const board = (await f.locator('#board').boundingBox())!;
    const cx = board.x + board.width*.48, cy = board.y + board.height*.32;
    for (let i=0; i<12; i++) {
      const box = (await tile.boundingBox())!;
      const dx = cx-box.x-box.width/2, dy = cy-box.y-box.height/2;
      if (Math.abs(dx)<board.width*.22 && Math.abs(dy)<board.height*.15) return;
      await p.mouse.move(cx,cy);
      await p.mouse.down({button:'right'});
      await p.mouse.move(cx+Math.max(-240,Math.min(240,dx)),cy+Math.max(-130,Math.min(130,dy)),{steps:3});
      await p.mouse.up({button:'right'});
    }
    assert.fail('パンでマスを表示できません');
  }
  async function clickTile(tile: Locator) {
    await reveal(tile);
    await tile.click();
  }
  for (const id of (stage ? ['lilia','mina','elis'] : ['lilia','mina'])) {
    const sprite = f.locator('.piece[data-unit="' + (id === 'elis' ? 'eris' : id) + '"] .map-figure');
    const dimensions = await sprite.evaluate(n => {
      const canvas = n.querySelector('canvas')!;
      return [canvas.width,canvas.height,parseFloat(getComputedStyle(n).height)];
    });
    assert.deepEqual(dimensions.slice(0,2),[768,512]);
    assert.ok(Math.abs(dimensions[2]-208*(id === 'elis' ? .95 : 1)) < .02);
  }
  const boss = await f.locator('.piece.boss').boundingBox();
  assert.ok(boss);
  for (const ally of await f.locator('.piece.player').all()) {
    const box = await ally.boundingBox();
    assert.ok(box && box.x < boss.x && box.y > boss.y, '味方はボスの左下から出撃する');
  }
  const panel = f.locator('#intel-panel');
  await f.getByRole('button', { name: '戦場情報' }).click();
  await panel.getByText('敵残数', {exact: false}).waitFor();
  await panel.getByRole('button', {name:'閉じる'}).click();
  await f.getByRole('button', {name:'ユニット一覧'}).click();
  assert.equal(await panel.locator('.unit-row').count(), stage ? 10 : 7);
  await panel.getByRole('button', {name:'閉じる'}).click();
  let checkedForecast = false;
  const snapshot = (await save()).labSnapshot;
  const initialBattle = restoreLabBattle(engine, snapshot);
  for (const boss of [false, true]) {
    const enemy = initialBattle.raw().units.find(u => u.alive && u.team === 'enemy' && !!u.boss === boss)!;
    const sprite = f.locator('[data-unit="' + enemy.uid + '"] img');
    await clickTile(sprite);
    assert.equal(await f.locator('.enemy-threat').count(), engine.core.threatTiles(initialBattle.raw(), enemy).size);
    assert.equal(await f.locator('.enemy-move').count(), enemy.ai === 'boss' ? 0 : initialBattle.reachable(enemy.uid).length);
    await clickTile(sprite);
    assert.equal(await f.locator('.enemy-threat').count(), 0);
    assert.deepEqual((await save()).labSnapshot, snapshot);
  }
  if (!stage) {
    await p.emulateMedia({ reducedMotion: 'no-preference' });
    const initial = await save();
    const piece = f.locator('[data-unit=lilia]');
    const position = () => piece.evaluate(n => n.style.left + '/' + n.style.top);
    const origin = await position();
    await f.locator('#party button').first().click();
    const cells = f.locator('.cell.reachable:not(.chosen)');
    await clickTile(cells.last());
    await f.locator('.piece.walking > canvas').waitFor();
    await f.locator('.cell.reachable').first().waitFor({state: 'detached'});
    assert.notEqual(await position(), origin);
    assert.deepEqual((await save()).labSnapshot, initial.labSnapshot);
    const world = f.locator('.board-world');
    const translation = () => world.evaluate(n => {
      const m = new DOMMatrix(getComputedStyle(n).transform); return [m.e,m.f];
    });
    const startPan = await translation();
    const staged = await position();
    for (const button of ['right', 'left'] as const) {
      const sign = button === 'right' ? 1 : -1;
      await p.mouse.move(600, 350);
      await p.mouse.down({button});
      await p.mouse.move(600 + sign*45, 350 + sign*20, {steps: 5});
      await p.mouse.up({button});
      const delta = button === 'right' ? [45,20] : [0,0];
      (await translation()).forEach((v,i) => assert.ok(Math.abs(v-startPan[i]-delta[i]) < 1));
      assert.equal(await position(), staged);
      assert.deepEqual((await save()).labSnapshot, initial.labSnapshot);
    }
    await f.locator('#board').click({button:'right', position:{x:600,y:260}});
    await f.locator('.cell.reachable').first().waitFor();
    assert.equal(await position(), origin);
    assert.deepEqual((await save()).labSnapshot, initial.labSnapshot);
    await p.emulateMedia({ reducedMotion: 'reduce' });
  }
  for (let round = 0; round < 61; round++) {
    const saved = await save(),
      sim = restoreLabBattle(engine, saved.labSnapshot),
      s = sim.raw();
    if (s.result) {
      assert.equal(s.result, 'win');
      break;
    }
    if (!round)
      await p.screenshot({
        path: join(tmpdir(), 'ginka-v7-field-' + (stage + 1) + '.png'),
      });
    const pieces = f.locator('.piece img');
    assert.ok(
      await pieces.evaluateAll((img) =>
        img.every((i) => (i as HTMLImageElement).naturalWidth > 0),
      ),
    );
    if (stage === 1 && s.turn >= 5)
      reinforced ||= s.units.filter((u) => u.team === 'enemy').length === 8;
    if (s.log.some((e) => e.type === 'levelup')) up = true;
    const moves: {
      actor: string;
      to?: string;
      target?: string;
      selfTarget: boolean;
      label: string;
    }[] = [];
    createSimpleAi(engine, (_s, u, kind, to, t) => {
      const type =
        kind === 'heal' ? 'skill' : kind === 'potion' ? 'item' : kind;
      const label = {
        skill: '回復',
        attack: '攻撃',
        wait: '待機',
        item: '傷薬',
        seize: '制圧',
      }[type];
      moves.push({
        actor: u.name,
        selfTarget: t?.uid === u.uid,
        to:
          to && (to.x !== u.x || to.y !== u.y) ? to.x + ',' + to.y : undefined,
        target: t ? t.x + ',' + t.y : undefined,
        label,
      });
      assert.ok(
        sim.apply({ type, unit: u.uid, to: to ?? undefined, target: t?.uid })
          .ok,
      );
    }).playerTurn(s);
    for (const m of moves) {
      f = await field();
      await f.locator('#party button').filter({ hasText: m.actor }).click();
      if (m.to) await clickTile(f.locator('[data-cell="' + m.to + '"]'));
      if (m.target) {
        if (m.label === '回復' && m.selfTarget)
          await f.locator('#targets button').filter({hasText:'回復対象　' + m.actor}).click();
        else await clickTile(f.locator('[data-cell="' + m.target + '"]'));
      }
      if (m.label === '攻撃' && !checkedForecast) {
        await f.locator('#notice').getByText(/必殺/).waitFor();
        await p.screenshot({path: join(tmpdir(), 'ginka-hud-forecast-' + (stage + 1) + '.png')});
        for (const selector of ['#details', '#party', '#notice', '#commands']) {
          const size = await f.locator(selector).evaluate(n => [n.scrollWidth, n.clientWidth, n.scrollHeight, n.clientHeight]);
          assert.ok(size[0] <= size[1] + 1 && size[2] <= size[3] + 1, selector + ' ' + size);
        }
        checkedForecast = true;
        const cell = f.locator('[data-cell="' + m.target + '"]');
        await cell.click({button:'right'});
        assert.equal(await f.locator('#notice').getByText(/必殺/).count(), 0);
        await cell.click();
        await cell.click();
      } else await f.getByRole('button',{name:m.label,exact:true}).click();
      // The healing event can replace the embedded board after the button click.
      await f
        .locator('footer[inert]')
        .waitFor({ state: 'detached' })
        .catch(() => {});
      if (stage) await p.waitForTimeout(120);
    }
    f = await field();
    if (!s.result) {
      await f
        .getByRole('button', { name: '行動終了', exact: true })
        .click();
      assert.ok(sim.apply({ type: 'endPhase' }).ok);
    }
    const snap = (await save()).labSnapshot;
    assert.deepEqual(snap.rng, sim.snapshot().rng);
    if (!reloaded && !s.result) {
      if (stage) {
        await p.reload();
        await p.click('#resume');
      } else await p.reload();
      f = await field();
      await f.locator('#party button').first().waitFor();
      assert.deepEqual((await save()).labSnapshot, snap);
      reloaded = true;
    }
  }
  f = await field();
  await f.getByRole('button', { name: '物語へ進む' }).click();
  if (!stage) {
    await p.locator('.ep-scene-5').waitFor();
  } else {
    await p.locator('[data-spatial=skip]').click();
    await p.waitForFunction(
      () => JSON.parse(localStorage.getItem('ginka.ep02.v1')!).scene === 5,
    );
  }
  const stored = await save();
  assert.ok(stored.labGrowth);
  console.log(
    'episode',
    stage + 1,
    'levelUp',
    up,
    'reinforcement',
    reinforced,
    'victory growth',
    stored.labGrowth,
  );
  assert.ok(up);
  if (stage) assert.ok(reinforced);
}
try {
  await p.goto(base + '/chapter01.html');
  await p.click('#episode-begin');
  for (const scene of [1, 2, 3, 4]) {
    await p.locator('.ep-scene-' + scene + ' [data-spatial=skip]').click();
  }
  await play(0);
  assert.deepEqual(firstLevelUps, {
    'リリア':['HP 24 → 25+1','技 7 → 8+1'],
    'ミーナ':['HP 19 → 20+1','速さ 7 → 8+1'],
  });
  const first = await p.evaluate(
    () => JSON.parse(localStorage.getItem('ginka.ep01.v1')!).labGrowth,
  );
  for (const scene of [5, 6, 8, 9, 10, 11, 12]) {
    await p.locator('.ep-scene-' + scene + ' [data-spatial=skip]').click();
    if (scene === 9) {
      const wagon = p.locator('[data-beat="inn-a07"]');
      await wagon.waitFor();
      const still = wagon.locator('[data-layer="a07"]');
      for (let i = 0; i < 30 && !await still.isVisible(); i++) {
        await wagon.click({position: {x: 60, y: 240}});
        await p.waitForTimeout(100);
      }
      await still.waitFor();
      await wagon.click({position: {x: 60, y: 240}});
    }
  }
  await p.getByRole('button', {name: '今日は休む'}).click();
  await p.locator('#episode-clear').getByRole('link', {name: /^第2話へ/}).click();
  await p.click('#begin');
  for (const scene of [1, 2, 3, 4]) {
    await p.locator('.scene-' + scene + ' [data-spatial=skip]').click();
  }
  await p.locator('[data-beat="ep02-467"] [data-spatial=skip]').click();
  await p
    .frameLocator('#defense iframe')
    .locator('#party button')
    .first()
    .waitFor();
  const second = await p.evaluate(
    () =>
      JSON.parse(localStorage.getItem('ginka.ep02.v1')!).labSnapshot.state
        .units,
  );
  for (const u of second.filter((u: { team: string }) => u.team === 'player')) {
    if (u.id === 'eris') {
      assert.equal(u.exp, 50);
      continue;
    }
    const r = first[gameId(u.id)];
    assert.deepEqual(
      [u.lv, u.exp, u.maxhp, u.pow, u.skl, u.spd, u.def, u.res],
      [
        r.level,
        r.exp,
        r.stats.maxHp,
        r.stats.atk,
        r.stats.skill,
        r.stats.speed,
        r.stats.def,
        r.stats.res,
      ],
    );
  }
  await play(1);
  for (const scene of [5, 6]) {
    await p.locator('.scene-' + scene + ' [data-spatial=skip]').click();
  }
  await p.locator('#complete').waitFor();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
