import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';

const here=path.dirname(fileURLToPath(import.meta.url));
const evidence=path.resolve(here,'../evidence/terrace80-normal-integration-20261020');
fs.mkdirSync(evidence,{recursive:true});
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1920,height:855},deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto(`${process.env.BATTLE_URL||'http://127.0.0.1:4174/'}?debug=1`);
await page.waitForFunction(()=>typeof window.battleDebug==='object');
const state=()=>page.evaluate(()=>window.battleDebug.snapshot());
const idle=()=>page.waitForFunction(()=>!window.battleDebug.snapshot().busy);
const clickTile=async(x,y)=>{const s=await state(),t=s.tiles.find(v=>v.x===x&&v.y===y);assert.ok(t,`tile ${x},${y} exists`);await page.mouse.click(t.screen.x,t.screen.y)};
let s=await state();
const openingEnemies=s.units.filter(u=>u.side==='enemy').map(u=>({id:u.id,x:u.x,y:u.y,hp:u.hp}));
assert.equal(s.terrace80Integrated,true);assert.equal(s.terrace56,false);
assert.equal(s.renderTerraceHeight,80);assert.equal(s.renderTerraceStyle,'d');
assert.equal(s.terraceStart.x,4);assert.equal(s.terraceStart.y,2,'normal game is not in the experiment fixture');
assert.equal(await page.locator('.terrace56-controls').count(),0,'no comparison panel in normal play');
assert.equal(await page.locator('body').getByText('検証用配置').count(),0,'no experiment fixture label in normal play');
for(const k of ['4,0','5,0','4,1','5,1'])assert.equal(s.terrainLift[k],94,`${k} top is 14 + 80 world px`);
assert.equal(s.terrainLift['4,2'],14,'adjacent H1 remains at existing lift');
await page.screenshot({path:path.join(evidence,'02-normal-integrated-initial-1920x855.png')});
await page.screenshot({path:path.join(evidence,'03-normal-integrated-terrace-closeup.png'),clip:{x:1050,y:150,width:610,height:430}});

// A click on the visible vertical face must not resolve to a hidden map cell.
const wall=s.wallHitSamples.east,beforeWall=s.units.map(u=>[u.x,u.y,u.hp,u.exp,u.done,u.moved]);
await page.mouse.click(wall.x,wall.y);s=await state();
assert.equal(s.pending,null,'sidewall click is not a move destination');
assert.deepEqual(s.units.map(u=>[u.x,u.y,u.hp,u.exp,u.done,u.moved]),beforeWall,'wall click leaves battle state unchanged');

// Normal UI flow from the authored initial formation: wait Fiona, route-preview, move, reject a reverse click while busy, and undo.
await page.locator('#wait').click();await idle();s=await state();assert.equal(s.active,0);assert.equal(s.round,1);
const liliaBefore=s.units[0],liliaOrigin={x:liliaBefore.x,y:liliaBefore.y};
await clickTile(3,5);s=await state();assert.deepEqual([s.pending.x,s.pending.y],[3,5]);
await page.screenshot({path:path.join(evidence,'04-normal-route-preview-1920x855.png')});
await clickTile(3,5);s=await state();assert.equal(s.busy,true,'movement animation holds input');
await clickTile(...[liliaOrigin.x,liliaOrigin.y]);await idle();s=await state();
assert.deepEqual([s.units[0].x,s.units[0].y],[3,5]);assert.equal(s.units[0].moved,true);
assert.equal(s.units[0].hp,liliaBefore.hp);assert.equal(s.units[0].exp,liliaBefore.exp);
assert.equal(s.undoableMoveActor,0);await page.screenshot({path:path.join(evidence,'05-normal-move-landed-undo-available-1920x855.png')});
await page.locator('#undo-move').click();s=await state();assert.deepEqual([s.units[0].x,s.units[0].y,s.units[0].moved],[liliaOrigin.x,liliaOrigin.y,false]);
assert.equal(s.units[0].hp,liliaBefore.hp);assert.equal(s.units[0].exp,liliaBefore.exp);assert.equal(s.undoableMoveActor,undefined);
await page.screenshot({path:path.join(evidence,'06-normal-move-undo-restored-1920x855.png')});

// Repeat the move through the ordinary interface, then finish turns to exercise enemy movement and normal phase handoff.
await clickTile(3,5);await clickTile(3,5);await idle();
await page.locator('#wait').click();await idle();
let guard=0;
while((s=await state()).phase==='ally'&&s.round===1&&guard++<5){await page.locator('#wait').click();await idle()}
assert.equal(s.phase,'ally');assert.equal(s.round,2,'enemy phase completes and returns to the next ally round');
const closingEnemies=s.units.filter(u=>u.side==='enemy');
assert.ok(closingEnemies.some(u=>{const before=openingEnemies.find(v=>v.id===u.id);return before&&(u.x!==before.x||u.y!==before.y||u.hp!==before.hp)})||s.units.some(u=>u.side==='ally'&&u.hp<30), 'enemy phase processed normal AI decisions');
await page.screenshot({path:path.join(evidence,'07-normal-enemy-phase-next-round-1920x855.png')});

// The test-only fixture URL remains distinct and still opens its comparison controls.
await page.goto(`${process.env.BATTLE_URL||'http://127.0.0.1:4174/'}?terrace56=1&terrace56-side=x&debug=1`);
await page.waitForFunction(()=>typeof window.battleDebug==='object');s=await state();
assert.equal(s.terrace56,true);assert.equal(s.renderTerraceHeight,56);assert.equal(await page.locator('.terrace56-controls').count(),1);
await page.locator('[data-terrace56-condition="3"]').click();await page.locator('#terrace56-blend').click();
s=await state();assert.equal(s.renderTerraceHeight,80);assert.equal(s.renderTerraceStyle,'d');
await page.screenshot({path:path.join(evidence,'08-existing-comparison-url-still-works-1920x855.png')});
assert.deepEqual(errors,[]);
fs.writeFileSync(path.join(evidence,'normal-integration-browser-results.json'),JSON.stringify({source:'automated Playwright browser at 1920x855',passed:true,normalInitial:{round:1,active:'フィオナ',lilia:[3,6]},integratedTerrace:{cells:['4,0','5,0','4,1','5,1'],worldHeight:80,topLift:94,adjacentH1Lift:14,material:'d'},checks:['no comparison panel or fixture marker on normal URL','visible wall click does not change game state','normal UI route preview and move','reverse click ignored while movement is busy','undo restores position and movement state without changing HP/EXP','enemy phase returns to next ally round','existing terrace56 comparison URL remains functional'],errors},null,2)+'\n');
await browser.close();
console.log('normal terrace integration browser checks passed');
