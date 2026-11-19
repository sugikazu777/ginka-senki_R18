import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const here = path.dirname(fileURLToPath(import.meta.url));
const evidence = process.env.HEIGHT80_DIRECTIONAL_EVIDENCE_DIR
  ? path.resolve(process.env.HEIGHT80_DIRECTIONAL_EVIDENCE_DIR)
  : path.resolve(here, '../evidence/height80-completion-20261020/directional-automated');
const base = process.env.BATTLE_URL || 'http://127.0.0.1:4174/';
fs.mkdirSync(evidence, { recursive: true });

// Each route starts from an explicitly requested probe placement. After startup,
// route preview, movement, reverse-input spam, and undo are all normal UI input.
const routes = [
  { id: '+x-up-h0-h1', from: [1, 2], to: [2, 2], direction: '+X ascent', levels: 'H0→H1' },
  { id: '+x-down-h1-h0', from: [2, 7], to: [3, 7], direction: '+X descent', levels: 'H1→H0' },
  { id: '-x-up-h0-h1', from: [3, 7], to: [2, 7], direction: '−X ascent', levels: 'H0→H1' },
  { id: '-x-down-h1-h0', from: [2, 2], to: [1, 2], direction: '−X descent', levels: 'H1→H0' },
  { id: '+y-up-h0-h1', from: [1, 6], to: [1, 7], direction: '+Y ascent', levels: 'H0→H1' },
  { id: '+y-down-h2-h1', from: [4, 1], to: [4, 2], direction: '+Y descent', levels: 'H2→H1' },
  { id: '-y-up-h1-h2', from: [4, 2], to: [4, 1], direction: '−Y ascent', levels: 'H1→H2' },
  { id: '-y-down-h1-h0', from: [1, 7], to: [1, 6], direction: '−Y descent', levels: 'H1→H0' },
];

const browserChannel = process.env.HEIGHT80_BROWSER_CHANNEL || undefined;
const browser = await chromium.launch({ headless: browserChannel ? false : true, ...(browserChannel ? { channel: browserChannel } : {}) });
const context = await browser.newContext({ viewport: { width: 1920, height: 855 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(error.message));
const snapshot = () => page.evaluate(() => window.battleDebug.snapshot());
const tile = (state, [x, y]) => state.tiles.find(value => value.x === x && value.y === y);
const actor = state => state.units.find(unit => unit.name === 'フィオナ');
const cellKey = pos => `${pos[0]},${pos[1]}`;
const clickPointFor = async target => page.evaluate(pos => {
  const center = window.battleDebug.snapshot().tiles.find(tile => tile.x === pos[0] && tile.y === pos[1]).screen;
  for (let radiusY = 0; radiusY <= 34; radiusY += 2) {
    for (const dy of radiusY === 0 ? [0] : [-radiusY, radiusY]) {
      for (let dx = -42; dx <= 42; dx += 2) {
        const hit = window.battleDebug.hitAtScreen(center.x + dx, center.y + dy);
        if (hit?.x === pos[0] && hit?.y === pos[1]) return { x: center.x + dx, y: center.y + dy, offset: { x: dx, y: dy } };
      }
    }
  }
  return null;
}, target);
const safeClip = point => ({
  x: Math.max(0, Math.min(1920 - 440, Math.round(point.x - 220))),
  y: Math.max(0, Math.min(855 - 330, Math.round(point.y - 220))),
  width: 440,
  height: 330,
});
const captureActor = async (state, name) => {
  const unit = actor(state);
  await page.screenshot({ path: path.join(evidence, name), clip: safeClip(unit.screen) });
};
const waitIdle = () => page.waitForFunction(() => !window.battleDebug.snapshot().busy, undefined, { timeout: 12000 });
const waitProgress = progress => page.waitForFunction(target => {
  const state = window.battleDebug.snapshot();
  return state.motion.some(item => item.id === 2 && item.progress >= target) || !state.busy;
}, progress, { timeout: 8000 });

const outcomes = [];
try {
  for (const route of routes) {
    const query = new URLSearchParams({
      height80: '1', 'height80-panel': '1', 'height80-material': 'soil-rock',
      'height80-tactics': '1', debug: '1', 'height80-probe': cellKey(route.from),
    });
    await page.goto(`${base}?${query}`);
    await page.waitForFunction(() => window.battleDebug && !document.querySelector('#loading'), undefined, { timeout: 30000 });
    await page.waitForTimeout(100);
    // Pan the map down so probe characters near the north edge remain clear of the fixed phase HUD.
    await page.mouse.move(1450, 640);
    await page.mouse.down();
    await page.mouse.move(1450, 700, { steps: 6 });
    await page.mouse.up();

    const initial = await snapshot();
    const a = tile(initial, route.from), b = tile(initial, route.to), fiona = actor(initial);
    assert.deepEqual([fiona.x, fiona.y], route.from, `${route.id}: height80-probe puts Fiona at the requested source`);
    assert.equal(a.h, Number(route.levels[1]), `${route.id}: source level matches route label`);
    assert.equal(b.h, Number(route.levels.at(-1)), `${route.id}: destination level matches route label`);
    assert.ok(a.walk && b.walk, `${route.id}: both endpoints are walkable`);
    assert.ok(initial.reachable.includes(cellKey(route.to)), `${route.id}: destination is reachable under normal movement rules`);
    await page.screenshot({ path: path.join(evidence, `${route.id}-00-start-1920x855.png`) });

    const destinationPoint = await clickPointFor(route.to);
    assert.ok(destinationPoint, `${route.id}: at least one visible point on the destination top resolves to its logical cell`);
    await page.mouse.click(destinationPoint.x, destinationPoint.y);
    let preview = await snapshot();
    assert.deepEqual([preview.pending?.x, preview.pending?.y], route.to, `${route.id}: rendered top click previews intended destination at ${JSON.stringify(destinationPoint)}`);
    await page.screenshot({ path: path.join(evidence, `${route.id}-01-route-preview-1920x855.png`) });

    await page.mouse.click(destinationPoint.x, destinationPoint.y);
    await page.waitForFunction(() => window.battleDebug.snapshot().busy, undefined, { timeout: 3000 });
    const checkpoints = [];
    for (const [label, target] of [['edge-approach', .16], ['edge-crossing', .52], ['edge-clear', .84]]) {
      await waitProgress(target);
      const during = await snapshot();
      const motion = during.motion.find(item => item.id === 2);
      if (!motion) break;
      assert.equal(motion.path.length, 2, `${route.id}: test is the intended single edge traversal`);
      await captureActor(during, `${route.id}-02-${label}.png`);
      checkpoints.push({ label, progress: motion.progress, phase: motion.sample.phase, travel: motion.sample.travel, foot: motion.foot, shadow: motion.sample.shadow });
    }
    // A reverse click during motion must not trigger an extra step or cancel the current one.
    const reverse = tile(await snapshot(), route.from);
    await page.mouse.click(reverse.screen.x, reverse.screen.y);
    await waitIdle();
    await page.waitForTimeout(80); // Let the next rendered frame settle camera reveal and idle shadow placement.
    let landed = await snapshot();
    const landedUnit = actor(landed);
    const landedTile = tile(landed, route.to);
    assert.deepEqual([landedUnit.x, landedUnit.y], route.to, `${route.id}: reverse input during motion does not alter the landing tile`);
    assert.equal(landedUnit.moved, true, `${route.id}: movement resolves once`);
    assert.equal(landed.undoableMoveActor, landedUnit.id, `${route.id}: move remains undoable before action confirmation`);
    const landingShadow = landed.shadows.find(shadow => shadow.id === landedUnit.id);
    assert.ok(landingShadow, `${route.id}: actor ground shadow remains represented after landing`);
    assert.ok(Math.hypot(landingShadow.screen.x - landedTile.screen.x, landingShadow.screen.y - (landedTile.screen.y + 2)) < 1,
      `${route.id}: landing shadow returns to the destination ground anchor`);
    assert.ok(landingShadow.visible ? landingShadow.alpha > 0 : landingShadow.alpha === 0,
      `${route.id}: landing shadow is either visible on open ground or fully occluded by terrain`);
    await captureActor(landed, `${route.id}-03-landed.png`);
    const renderedSamples = await page.evaluate(id => window.battleDebug.snapshot().terraceTrace
      .filter(frame => frame.id === id)
      .map(frame => ({ ...frame, phase: window.battleDebug.sampleTerrainMotion(frame.path, frame.progress).phase })), landedUnit.id);
    assert.ok(renderedSamples.length >= 3, `${route.id}: actual ticker frames were recorded`);
    const crossingFrames = renderedSamples.filter(frame => frame.phase === 'crossing');
    assert.ok(crossingFrames.length > 0, `${route.id}: rendered frames include the edge-crossing interval`);
    assert.ok(crossingFrames.every(frame => frame.shadow.alpha === 0), `${route.id}: contact shadow is absent while crossing the edge`);

    await page.locator('#undo-move').click();
    const undone = await snapshot();
    const restored = actor(undone);
    assert.deepEqual([restored.x, restored.y], route.from, `${route.id}: undo restores the original logical tile`);
    assert.equal(restored.moved, false, `${route.id}: undo restores the pre-move action state`);
    assert.equal(undone.undoableMoveActor, undefined);
    await captureActor(undone, `${route.id}-04-undone.png`);
    outcomes.push({
      id: route.id,
      direction: route.direction,
      transition: route.levels,
      from: route.from,
      to: route.to,
      clickPointOffsetFromTileCenter: destinationPoint.offset,
      previewSelectedExpectedCell: true,
      renderedFrames: renderedSamples.length,
      crossingFrames: crossingFrames.length,
      crossingShadowNonzeroFrames: crossingFrames.filter(frame => frame.shadow.alpha > 0).length,
      checkpoints,
      landingShadow: { visible: landingShadow.visible, alpha: landingShadow.alpha, screen: landingShadow.screen, terrainOccluded: !landingShadow.visible },
      reverseInputIgnored: true,
      undoRestoredPositionAndActionState: true,
    });
  }
  assert.deepEqual(pageErrors, []);
  const result = {
    passed: true,
    source: browserChannel ? `visible Playwright-controlled Google Chrome (${browserChannel}); 1920x855 viewport` : 'automated Playwright Chromium; 1920x855 viewport',
    base,
    initialPlacement: 'height80-probe per route; after load every move/undo used normal mouse UI input',
    camera: 'all route screenshots use one manual downward pan (+60 screen px) to keep north-edge actors clear of the fixed HUD; no zoom change',
    rules: 'H0=0, H1=80, H2=160 world px; logical map unchanged; no stairs',
    routes: outcomes,
    pageErrors,
  };
  fs.writeFileSync(path.join(evidence, 'height80-directional-results.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ passed: result.passed, source: result.source, routes: outcomes.map(({ id, renderedFrames, crossingFrames, crossingShadowNonzeroFrames }) => ({ id, renderedFrames, crossingFrames, crossingShadowNonzeroFrames })), evidence }, null, 2));
} catch (error) {
  fs.writeFileSync(path.join(evidence, 'height80-directional-failure.json'), JSON.stringify({ error: String(error), completedRoutes: outcomes }, null, 2) + '\n');
  throw error;
} finally {
  await context.close();
  await browser.close();
}
