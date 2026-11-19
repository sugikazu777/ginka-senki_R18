import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';

const here=path.dirname(fileURLToPath(import.meta.url));
const evidence=process.env.HEIGHT_MODE_FIX_EVIDENCE_DIR||path.resolve(here,'../evidence/height-mode-fix-20261020/automated-playwright');
const base=process.env.BATTLE_URL||'http://127.0.0.1:4174/';
const confirmUrl=`${base}?height80=1&height80-panel=1&height80-material=soil-rock&height80-tactics=1&debug=1`;
fs.mkdirSync(evidence,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1920,height:855},deviceScaleFactor:1});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
const snapshot=()=>page.evaluate(()=>window.battleDebug.snapshot());
const state=s=>({phase:s.phase,round:s.round,result:s.result,active:s.active,selected:s.selected,units:s.units.map(u=>[u.id,u.x,u.y,u.hp,u.exp,u.done,u.moved])});
async function ready(p){await p.goto(confirmUrl);await p.waitForFunction(()=>typeof window.battleDebug==='object'&&document.querySelector('#loading')===null,{timeout:30000});}

await ready(page);
let initial=await snapshot();
assert.equal(initial.fullHeight80,true);assert.equal(initial.fionaGrassCliffMaterial,'soil-rock');
assert.equal(initial.terrainLift['0,0'],0);assert.equal(initial.terrainLift['1,7'],80);assert.equal(initial.terrainLift['4,0'],160);
assert.equal(await page.locator('.height80-controls').count(),1);
assert.match(await page.locator('#height80-label').innerText(),/全体80px版.*H0 0.*H1 80.*H2 160.*土と岩/);
assert.equal(await page.locator('#height80-panel-toggle').getAttribute('aria-expanded'),'false','comparison panel starts folded');
assert.equal((await page.locator('#height80-label').innerText()).includes('全体80px版'),true,'folded panel retains current mode and material');
assert.equal(initial.pan.y,12,'uniform-height mode applies a modest top visibility margin');
assert.equal(initial.height80GroundRepair,true,'raised H0/H1/H2 cells locally cover the old background positions');
const repairCells=await page.evaluate(()=>window.battleDebug.height80GroundRepairCells);
assert.ok(repairCells.length>0,'interior raised grass cells receive a local background repair');
assert.ok(repairCells.every(k=>{const [x,y]=k.split(',').map(Number);return x>0&&y>0&&x<7&&y<9}),`map-edge raised cells are excluded from the repair mask: ${repairCells.join(',')}`);
assert.ok(initial.units.find(u=>u.name==='敵騎士').bodyRect.top>=0,'north knight remains fully inside the viewport');
await page.screenshot({path:path.join(evidence,'01-confirm-url-initial-1920x855.png')});
await page.locator('#height80-panel-toggle').click();await page.locator('#height80-tactics-toggle').uncheck();
await page.screenshot({path:path.join(evidence,'08-terrain-without-grid-1920x855.png')});
await page.screenshot({path:path.join(evidence,'09-left-h1-without-grid-closeup.png'),clip:{x:300,y:270,width:520,height:390}});
await page.screenshot({path:path.join(evidence,'10-north-h1-h2-without-grid-closeup.png'),clip:{x:880,y:40,width:690,height:460}});
await page.locator('#height80-tactics-toggle').check();await page.locator('#height80-panel-toggle').click();

const tile=(s,x,y)=>s.tiles.find(t=>t.x===x&&t.y===y);
for(const wall of initial.wallPolygons){const lower=tile(initial,wall.tile.x+(wall.side==='x'?1:0),wall.tile.y+(wall.side==='y'?1:0));assert.ok(lower&&wall.tile.h>lower.h,`only camera-facing high-to-low ${wall.side} faces are drawn`)}
const depthOrder=await page.evaluate(()=>window.battleDebug.depthOrder);assert.ok(['wall','top','tactic','unit'].every(kind=>depthOrder.some(v=>v.kind===kind)),`shared depth layer contains walls, raised surfaces, tactics, and units: ${JSON.stringify([...new Set(depthOrder.map(v=>v.kind))])}`);assert.ok(depthOrder.every((v,i)=>i===0||depthOrder[i-1].zIndex<=v.zIndex),'all visible terrain and units are sorted by stable ground depth');
const topH1=depthOrder.find(v=>v.kind==='top'&&v.id==='2,7'),tacticH1=depthOrder.find(v=>v.kind==='tactic'&&v.id==='2,7'),fionaTop=depthOrder.find(v=>v.kind==='top'&&v.id==='1,7'),fiona=depthOrder.find(v=>v.kind==='unit'&&v.id===2);assert.ok(topH1&&tacticH1&&fionaTop&&fiona,'raised H1 surface, tactical overlay, and Fiona are represented in the shared layer');assert.ok(topH1.zIndex<tacticH1.zIndex,'H1 tactical selection and path draw over their own surface');assert.ok(fionaTop.zIndex<fiona.zIndex,'a unit standing on an upper surface draws over that walkable surface');for(const wall of initial.wallPolygons){const top=depthOrder.find(v=>v.kind==='top'&&v.id===`${wall.tile.x},${wall.tile.y}`);assert.ok(top&&top.zIndex<wall.depth,`visible wall face for (${wall.tile.x},${wall.tile.y}) draws after its top face`)}
const h1=tile(initial,2,7);await page.mouse.click(h1.screen.x,h1.screen.y);let preview=await snapshot();
assert.deepEqual([preview.pending.x,preview.pending.y],[2,7]);assert.deepEqual(preview.activePath.map(p=>[p.x,p.y]),[[1,7],[2,7]]);
await page.screenshot({path:path.join(evidence,'02-h1-2-7-route-preview-1920x855.png')});
await page.screenshot({path:path.join(evidence,'02b-h1-2-7-route-preview-closeup.png'),clip:{x:360,y:280,width:510,height:360}});
await page.mouse.click(h1.screen.x,h1.screen.y);await page.waitForFunction(()=>!window.battleDebug.snapshot().busy&&window.battleDebug.snapshot().undoableMoveActor!==undefined,{timeout:10000});
let moved=await snapshot();assert.deepEqual([moved.units.find(u=>u.id===moved.active).x,moved.units.find(u=>u.id===moved.active).y],[2,7]);
await page.locator('#undo-move').click();let undone=await snapshot();assert.equal(undone.undoableMoveActor,undefined);assert.deepEqual([undone.units.find(u=>u.id===undone.active).x,undone.units.find(u=>u.id===undone.active).y],[1,7]);
assert.deepEqual(state(undone),state(initial),'move and undo preserve HP, EXP, turn and original position');
await page.screenshot({path:path.join(evidence,'03-h1-move-undo-restored-1920x855.png')});

await page.locator('#zoom-in').click();await page.mouse.move(920,420);await page.mouse.down();await page.mouse.move(944,438,{steps:3});await page.mouse.up();
const pannedH1=tile(await snapshot(),2,7),pannedHit=await page.evaluate(p=>window.battleDebug.hitAtScreen(p.x,p.y),pannedH1.screen);assert.deepEqual([pannedHit.x,pannedHit.y],[2,7],'zoom and manual pan preserve the H1 hit target');
await page.mouse.click(pannedH1.screen.x,pannedH1.screen.y);const pannedPreview=await snapshot();assert.deepEqual([pannedPreview.pending.x,pannedPreview.pending.y],[2,7]);
await page.screenshot({path:path.join(evidence,'11-h1-route-after-zoom-pan.png')});
await page.locator('#height80-panel-toggle').click();await page.locator('#height80-tactics-toggle').uncheck();await page.locator('#height80-panel-toggle').click();await page.screenshot({path:path.join(evidence,'12-zoom-pan-terrain-without-grid-1920x855.png')});await page.screenshot({path:path.join(evidence,'13-zoom-pan-left-highland-closeup.png'),clip:{x:250,y:280,width:600,height:500}});await page.locator('#height80-panel-toggle').click();await page.locator('#height80-tactics-toggle').check();await page.locator('#height80-panel-toggle').click();
await page.mouse.click(pannedH1.screen.x,pannedH1.screen.y);await page.waitForFunction(()=>window.battleDebug.snapshot().undoableMoveActor!==undefined,{timeout:10000});await page.locator('#undo-move').click();assert.deepEqual(state(await snapshot()),state(initial),'pan/zoom move and undo preserve turn and unit state');await page.locator('#recenter').click();assert.equal((await snapshot()).pan.y,12,'recenter keeps the H2 visibility margin');

const afterUndo=await snapshot();const h0=await page.evaluate(()=>{const s=window.battleDebug.snapshot();return s.reachable.map(k=>s.tiles.find(t=>`${t.x},${t.y}`===k)).filter(t=>t?.h===0).find(t=>{const hit=window.battleDebug.hitAtScreen(t.screen.x,t.screen.y);return hit?.x===t.x&&hit?.y===t.y&&!s.units.some(u=>u.hp>0&&t.screen.x>u.screen.x-28&&t.screen.x<u.screen.x+28&&t.screen.y>u.screen.y-113&&t.screen.y<u.screen.y-8)})});assert.ok(h0,'a reachable H0 top center is directly hit-testable and clear of unit hit regions');await page.mouse.click(h0.screen.x,h0.screen.y);const h0Preview=await snapshot();assert.deepEqual([h0Preview.pending.x,h0Preview.pending.y],[h0.x,h0.y]);
await page.screenshot({path:path.join(evidence,'04-h0-route-preview-1920x855.png')});
await page.keyboard.press('Escape');
const h2=tile(await snapshot(),5,0);assert.equal(h2.h,2);await page.mouse.move(h2.screen.x,h2.screen.y);await page.waitForTimeout(120);
await page.screenshot({path:path.join(evidence,'05-h2-top-grid-visible-1920x855.png'),clip:{x:900,y:70,width:760,height:440}});

const beforeWall=await snapshot();
const wallProbe=await page.evaluate(()=>{const s=window.battleDebug.snapshot();for(const wall of s.wallPolygons){const poly=wall.poly;if(poly?.length!==4)continue;const world={x:poly.reduce((a,v)=>a+v.x,0)/poly.length,y:poly.reduce((a,v)=>a+v.y,0)/poly.length},screen=window.battleDebug.screenWorld(world),hit=window.battleDebug.hitAtScreen(screen.x,screen.y);if(!hit)return{screen,hit,face:[wall.tile.x,wall.tile.y]}}return null});
assert.ok(wallProbe,'a visible sidewall midpoint remains non-selectable');await page.mouse.click(wallProbe.screen.x,wallProbe.screen.y);assert.deepEqual(state(await snapshot()),state(beforeWall),'sidewall click has no battle effect');

const initialUrl=page.url();assert.equal(initialUrl,confirmUrl);
await page.reload();await page.waitForFunction(()=>typeof window.battleDebug==='object'&&document.querySelector('#loading')===null,{timeout:30000});
let reloaded=await snapshot();assert.equal(reloaded.fullHeight80,true);assert.equal(reloaded.fionaGrassCliffMaterial,'soil-rock');assert.equal(await page.locator('.height80-controls').count(),1);assert.equal(await page.locator('#height80-tactics-toggle').isChecked(),true);assert.match(await page.locator('#height80-label').innerText(),/土と岩/);await page.screenshot({path:path.join(evidence,'06-reloaded-same-url-1920x855.png')});

await page.locator('#height80-panel-toggle').click();
await page.locator('[data-height-mode="local"]').click();assert.equal(new URL(page.url()).searchParams.get('height80'),'compare');
await page.locator('[data-height-mode="uniform"]').click();assert.equal(new URL(page.url()).searchParams.get('height80'),'1');
await page.locator('#fiona-grass-cliff-mode').click();assert.equal(new URL(page.url()).searchParams.get('height80-material'),'stone');assert.match(await page.locator('#height80-label').innerText(),/現行の石壁/);
await page.locator('#fiona-grass-cliff-mode').click();assert.equal(new URL(page.url()).searchParams.get('height80-material'),'soil-rock');
await page.locator('#height80-tactics-toggle').uncheck();assert.equal(new URL(page.url()).searchParams.get('height80-tactics'),'0');
await page.locator('#height80-tactics-toggle').check();assert.equal(new URL(page.url()).searchParams.get('height80-tactics'),'1');
await page.locator('#height80-panel-toggle').click();assert.equal(new URL(page.url()).searchParams.has('height80-panel-open'),false,'folded state is reflected in the URL');
assert.equal(page.url(),confirmUrl,'controls return URL to the exact initial configuration');

const second=await context.newPage();await ready(second);const other=await second.evaluate(()=>window.battleDebug.snapshot());
assert.equal(other.fullHeight80,true);assert.equal(other.fionaGrassCliffMaterial,'soil-rock');assert.equal(await second.locator('.height80-controls').count(),1);assert.equal(await second.locator('#height80-tactics-toggle').isChecked(),true);await second.screenshot({path:path.join(evidence,'07-new-tab-same-url-1920x855.png')});
assert.deepEqual(state(other),state(initial),'new tab reproduces normal initial battle placement and state');
assert.deepEqual(errors,[]);
const result={passed:true,source:'automated Playwright Chromium; 1920x855',confirmUrl,initial:{fullHeight80:initial.fullHeight80,material:initial.fionaGrassCliffMaterial,heights:{H0:initial.terrainLift['0,0'],H1:initial.terrainLift['1,7'],H2:initial.terrainLift['4,0']},panel:true,tacticsVisible:true,groundRepairCells:repairCells,groundRepairExcludesMapBoundary:true},depthOrdering:{sharedLayerKinds:[...new Set(depthOrder.map(v=>v.kind))],topBeforeTacticsForH1:true,topBeforeStandingFiona:true,frontWallAfterItsTop:true},h1:{cell:[2,7],pending:preview.pending,path:preview.activePath.map(p=>[p.x,p.y]),moveUndoRestoresState:true},h0:{cell:[h0.x,h0.y],height:h0.h,routePreviewVisible:true},h2:{cell:[5,0],height:h2.h,topGridScreenshot:true},wallProbe,repeatability:{firstOpen:true,reload:true,newTab:true,modeMaterialAndTacticsControlsUpdateUrl:true},errors};
fs.writeFileSync(path.join(evidence,'height-mode-fix-results.json'),JSON.stringify(result,null,2)+'\n');
await browser.close();console.log(JSON.stringify(result,null,2));
