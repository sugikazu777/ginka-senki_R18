import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const here = path.dirname(fileURLToPath(import.meta.url));
const evidence = process.env.HEIGHT80_MATERIAL_EVIDENCE_DIR;
assert.ok(evidence, 'Set HEIGHT80_MATERIAL_EVIDENCE_DIR to a new, run-specific folder.');
assert.equal(fs.existsSync(evidence), false, `Refusing to overwrite an existing evidence folder: ${evidence}`);
fs.mkdirSync(evidence, { recursive: false });

const base = process.env.BATTLE_URL || 'http://127.0.0.1:4174/';
const urlFor = (art, tactics = 0) => `${base}?height80=1&height80-panel=1&height80-panel-open=0&height80-material=soil-rock&height80-art=${art}&height80-tactics=${tactics}&debug=1`;
const browser = await chromium.launch({ channel: 'chrome', headless: false });
const page = await browser.newPage({ viewport: { width: 1920, height: 855 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const snap = () => page.evaluate(() => window.battleDebug.snapshot());
const battleState = s => ({
  phase: s.phase,
  round: s.round,
  result: s.result,
  active: s.active,
  selected: s.selected,
  mode: s.mode,
  pending: s.pending,
  path: s.activePath,
  zoom: s.zoom,
  pan: s.pan,
  units: s.units.map(u => [u.id, u.x, u.y, u.hp, u.exp, u.done, u.moved]),
  terrainLift: s.terrainLift
});
const screenshot = (name, options = {}) => page.screenshot({ path: path.join(evidence, name), ...options });
const openPanel = async () => { if (await page.locator('.height80-control-body').isHidden()) await page.locator('#height80-panel-toggle').click(); };
const closePanel = async () => { if (!(await page.locator('.height80-control-body').isHidden())) await page.locator('#height80-panel-toggle').click(); };

await page.goto(urlFor('a', 0));
await page.waitForFunction(() => typeof window.battleDebug === 'object');
assert.equal(await page.locator('[data-height80-art="a"]').getAttribute('aria-pressed'), 'true');
const initialA = await snap();
await screenshot('a-current-style-grid-off-full-1920x855.png');
await screenshot('a-current-style-left-grass-closeup.png', { clip: { x: 250, y: 285, width: 700, height: 430 } });
await screenshot('a-current-style-north-terrace-closeup.png', { clip: { x: 820, y: 65, width: 850, height: 500 } });
await screenshot('a-current-style-front-back-units.png', { clip: { x: 330, y: 275, width: 650, height: 430 } });

await openPanel();
await page.locator('#height80-tactics-toggle').check();
await closePanel();
let tacticalState = await snap();
const highlandTarget = tacticalState.tiles.find(t => t.x === 2 && t.y === 7 && t.walk && tacticalState.reachable.includes(`${t.x},${t.y}`));
assert.ok(highlandTarget, 'Fiona has the intended H1 target (2,7) in her reachable set.');
await page.mouse.click(highlandTarget.screen.x, highlandTarget.screen.y);
tacticalState = await snap();
assert.deepEqual(tacticalState.pending && [tacticalState.pending.x, tacticalState.pending.y], [2, 7], 'clicking the visible H1 upper surface selects (2,7)');
await screenshot('a-current-style-grid-on-h1-route.png');

const beforeArtSwitch = battleState(tacticalState);
await openPanel();
await page.locator('[data-height80-art="b"]').click();
assert.equal(new URL(page.url()).searchParams.get('height80-art'), 'b', 'B selection is encoded in the URL');
assert.equal(await page.locator('[data-height80-art="b"]').getAttribute('aria-pressed'), 'true');
const afterArtSwitch = await snap();
assert.deepEqual(battleState(afterArtSwitch), beforeArtSwitch, 'switching material preserves battle state, pending path, camera, and height mapping');
await screenshot('b-compare-controls-open.png', { clip: { x: 240, y: 130, width: 760, height: 150 } });
await closePanel();
await screenshot('b-adjusted-style-grid-on-same-h1-route.png');

await page.goto(urlFor('b', 0));
await page.waitForFunction(() => typeof window.battleDebug === 'object');
const initialB = await snap();
assert.deepEqual(battleState(initialB), battleState(initialA), 'A and B initial viewports use the same battle state and camera');
assert.equal(await page.locator('[data-height80-art="b"]').getAttribute('aria-pressed'), 'true');
await screenshot('b-adjusted-style-grid-off-full-1920x855.png');
await screenshot('b-adjusted-style-left-grass-closeup.png', { clip: { x: 250, y: 285, width: 700, height: 430 } });
await screenshot('b-adjusted-style-north-terrace-closeup.png', { clip: { x: 820, y: 65, width: 850, height: 500 } });
await screenshot('b-adjusted-style-front-back-units.png', { clip: { x: 330, y: 275, width: 650, height: 430 } });

const zoomBefore = await snap();
await page.locator('#zoom-in').click();
await page.locator('#zoom-in').click();
await page.mouse.move(1120, 560);
await page.mouse.down();
await page.mouse.move(1145, 578, { steps: 5 });
await page.mouse.up();
await page.waitForTimeout(250);
const zoomed = await snap();
assert.ok(zoomed.zoom > zoomBefore.zoom, 'material follows zoom');
assert.notDeepEqual(zoomed.pan, zoomBefore.pan, 'material follows pan');
await screenshot('b-adjusted-style-after-zoom-pan.png');

const moveStart = await snap();
const moveTarget = moveStart.tiles.find(t => t.x === 2 && t.y === 7 && t.walk && moveStart.reachable.includes(`${t.x},${t.y}`));
assert.ok(moveTarget, 'H1 top remains reachable after zoom and pan.');
await page.mouse.click(moveTarget.screen.x, moveTarget.screen.y);
let route = await snap();
assert.deepEqual(route.pending && [route.pending.x, route.pending.y], [2, 7], 'zoomed top click still selects its visible tile');
await page.mouse.click(moveTarget.screen.x, moveTarget.screen.y);
await page.waitForFunction(() => { const state = window.battleDebug.snapshot(); return state.undoableMoveActor !== undefined && !state.busy; }, undefined, { timeout: 5000 });
let moved = await snap();
assert.deepEqual([moved.units.find(u => u.id === moved.active).x, moved.units.find(u => u.id === moved.active).y], [2, 7]);
await screenshot('b-moved-onto-grass-upper-surface.png');
await page.locator('#undo-move').click();
await page.waitForFunction(() => { const state = window.battleDebug.snapshot(); return state.undoableMoveActor === undefined && !state.busy; }, undefined, { timeout: 5000 });
const undone = await snap();
assert.equal(undone.undoableMoveActor, undefined);
assert.deepEqual([undone.units.find(u => u.id === undone.active).x, undone.units.find(u => u.id === undone.active).y], [1, 7]);
assert.equal(undone.units.find(u => u.id === undone.active).moved, false);
await screenshot('b-move-cancel-restored.png');

const wallProbe = await page.evaluate(() => {
  const state = window.battleDebug.snapshot();
  for (const wall of state.wallPolygons) {
    if (!['0,7', '1,7', '2,7', '1,8', '2,8'].includes(`${wall.tile.x},${wall.tile.y}`)) continue;
    const p = { x: wall.poly.reduce((sum, v) => sum + v.x, 0) / wall.poly.length, y: wall.poly.reduce((sum, v) => sum + v.y, 0) / wall.poly.length };
    const screen = window.battleDebug.screenWorld(p);
    if (!window.battleDebug.hitAtScreen(screen.x, screen.y)) return { screen, tile: [wall.tile.x, wall.tile.y], side: wall.side };
  }
  return null;
});
assert.ok(wallProbe, 'an exposed left-highland sidewall center rejects floor selection');
const beforeWallClick = battleState(await snap());
await page.mouse.click(wallProbe.screen.x, wallProbe.screen.y);
assert.deepEqual(battleState(await snap()), beforeWallClick, 'sidewall click does not select or move a unit');
await screenshot('b-sidewall-click-rejected.png');
assert.deepEqual(errors, []);

fs.writeFileSync(path.join(evidence, 'results.json'), JSON.stringify({
  passed: true,
  browser: 'visible external Google Chrome controlled through Playwright',
  viewport: '1920x855, deviceScaleFactor 1',
  compareUrls: { a: urlFor('a', 1), b: urlFor('b', 1) },
  screenshots: fs.readdirSync(evidence).filter(name => name.endsWith('.png')),
  aAndBInitialStateEqual: true,
  artSwitchPreservedState: true,
  h1Click: { target: [2, 7], pending: [2, 7] },
  zoomPanH1Click: { target: [2, 7], pending: [2, 7], zoom: zoomed.zoom, pan: zoomed.pan },
  moveUndo: { movedTo: [2, 7], restoredTo: [1, 7], movedFlagRestored: false },
  sidewallClick: { rejected: true, probe: wallProbe },
  errors
}, null, 2) + '\n');
await browser.close();
console.log(JSON.stringify({ passed: true, evidence, h1Click: [2, 7], moveUndo: 'passed', sidewallClick: 'rejected', errors }, null, 2));
