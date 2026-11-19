import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';

const here=path.dirname(fileURLToPath(import.meta.url));
const evidence=process.env.TERRACE80_EVIDENCE_DIR
  ?path.resolve(process.env.TERRACE80_EVIDENCE_DIR)
  :path.resolve(here,'../evidence/terrace80-occlusion-contrast-fix-20261020');
fs.mkdirSync(evidence,{recursive:true});
const base=process.env.BATTLE_URL||'http://127.0.0.1:4174/';
const directions=[
  {name:'up-x',side:'x',from:[6,1],to:[5,1],wall:0,expected:'front'},
  {name:'down-x',side:'down-x',from:[5,1],to:[6,1],wall:0,expected:'front'},
  {name:'up-y',side:'y',from:[4,2],to:[4,1],wall:1,expected:'cross',startFront:true,endFront:false},
  {name:'down-y',side:'down-y',from:[4,1],to:[4,2],wall:1,expected:'cross',startFront:false,endFront:true},
];
const errors=[],reports=[];

// Exact material retune comparison: same initial units, camera, 80px geometry and UI, changing only side brightness.
{
  const states=[];
  for(const [name,query] of [['before','&terrace56-previous-brightness=1'],['after','']] ){
    const browser=await chromium.launch({headless:true});
    const page=await browser.newPage({viewport:{width:1920,height:855},deviceScaleFactor:1});
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(`${base}?terrace56=1&debug=1&terrace56-side=x${query}`);
    await page.waitForFunction(()=>typeof window.battleDebug==='object');
    await page.locator('[data-terrace56-condition="3"]').click();
    await page.locator('#terrace56-blend').click();
    await page.locator('#terrace56-guides').uncheck();await page.locator('#terrace56-tactics').uncheck();
    const state=await page.evaluate(()=>window.battleDebug.snapshot());
    assert.equal(state.terrace56Style,'d');assert.equal(state.terrace56Height,80);
    states.push({name,state:{phase:state.phase,round:state.round,active:state.active,selected:state.selected,zoom:state.zoom,pan:state.pan,units:state.units.map(u=>[u.id,u.x,u.y,u.hp,u.exp,u.done,u.moved])}});
    await page.screenshot({path:path.join(evidence,`00-material-${name}-same-state-style-d-1920x855.png`)});
    await page.screenshot({path:path.join(evidence,`00-material-${name}-same-state-style-d-closeup.png`),clip:{x:1080,y:65,width:550,height:420}});
    await browser.close();
  }
  assert.deepEqual(states[0].state,states[1].state,'material-only retune keeps battle and camera setup identical');
}

// Same initial battle state and camera: compare the c material with the retuned d finish.
{
  const browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1920,height:855},deviceScaleFactor:1});
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`${base}?terrace56=1&debug=1&terrace56-side=x`);
  await page.waitForFunction(()=>typeof window.battleDebug==='object');
  await page.locator('[data-terrace56-condition="3"]').click();
  const initial=await page.evaluate(()=>window.battleDebug.snapshot());
  const state=s=>({active:s.active,selected:s.selected,round:s.round,phase:s.phase,units:s.units.map(u=>[u.id,u.x,u.y,u.hp,u.exp,u.done,u.moved])});
  const before=state(initial);
  assert.equal(initial.terrace56Height,80);assert.equal(initial.terrace56Style,'c');
  await page.screenshot({path:path.join(evidence,'01-material-before-style-c-1920x855.png')});
  await page.locator('#terrace56-guides').uncheck();await page.locator('#terrace56-tactics').uncheck();
  await page.screenshot({path:path.join(evidence,'02-material-before-clean-style-c-1920x855.png')});
  await page.locator('#terrace56-guides').check();await page.locator('#terrace56-tactics').check();
  await page.locator('#terrace56-blend').click();
  const after=await page.evaluate(()=>window.battleDebug.snapshot());
  assert.equal(after.terrace56Style,'d');assert.equal(after.terrace56Height,80);assert.deepEqual(state(after),before);
  await page.screenshot({path:path.join(evidence,'03-material-after-style-d-1920x855.png')});
  await page.locator('#terrace56-guides').uncheck();await page.locator('#terrace56-tactics').uncheck();
  await page.screenshot({path:path.join(evidence,'04-material-after-clean-style-d-1920x855.png')});
  await page.screenshot({path:path.join(evidence,'05-material-after-closeup-style-d.png'),clip:{x:1080,y:65,width:550,height:420}});
  await browser.close();
}

// Normal-speed UI operations: capture one real move per direction as video.
for(const d of directions){
  const browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1920,height:855},deviceScaleFactor:1,recordVideo:{dir:evidence,size:{width:1920,height:855}}});
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`${base}?terrace56=1&debug=1&terrace56-side=${d.side}`);
  await page.waitForFunction(()=>typeof window.battleDebug==='object');
  await page.locator('[data-terrace56-condition="3"]').click();await page.locator('#terrace56-blend').click();
  let s=await page.evaluate(()=>window.battleDebug.snapshot());
  const lilia=s.units.find(u=>u.id===0);assert.deepEqual([lilia.x,lilia.y],d.from,`${d.name} setup`);
  await page.locator('#wait').click();await page.waitForFunction(()=>window.battleDebug.snapshot().active===0);
  s=await page.evaluate(()=>window.battleDebug.snapshot());
  const target=s.tiles.find(t=>t.x===d.to[0]&&t.y===d.to[1]).screen;
  await page.mouse.click(target.x,target.y);s=await page.evaluate(()=>window.battleDebug.snapshot());
  assert.deepEqual([s.pending.x,s.pending.y],d.to,`${d.name} target click`);
  await page.mouse.click(target.x,target.y);
  await page.waitForFunction(()=>!window.battleDebug.snapshot().motion.some(m=>m.id===0),{timeout:10000});
  s=await page.evaluate(()=>window.battleDebug.snapshot());
  assert.deepEqual([s.units.find(u=>u.id===0).x,s.units.find(u=>u.id===0).y],d.to,`${d.name} landing`);
  assert.equal(s.terrace56Height,80);assert.equal(s.units.find(u=>u.id===0).renderDepth>s.wallDepths[d.wall],d.expected==='front'||d.endFront,`${d.name} correct final side ordering`);
  await page.screenshot({path:path.join(evidence,`normal-${d.name}-landing-1920x855.png`)});
  const video=page.video();await context.close();const recorded=await video.path();const output=path.join(evidence,`normal-${d.name}-1920x855.webm`);fs.copyFileSync(recorded,output);await browser.close();
  reports.push({direction:d.name,from:d.from,to:d.to,landed:d.to,finalDepth:s.units.find(u=>u.id===0).renderDepth,wallDepth:s.wallDepths[d.wall],video:path.basename(output),source:'automated Playwright UI; normal movement speed'});
}

// Preserve ordinary zoom/pan hit testing, movement undo, and rapid reverse-click behavior.
{
  const browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1920,height:855},deviceScaleFactor:1});
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`${base}?terrace56=1&debug=1&terrace56-side=y`);await page.waitForFunction(()=>typeof window.battleDebug==='object');
  await page.locator('[data-terrace56-condition="3"]').click();await page.locator('#terrace56-blend').click();
  await page.locator('#wait').click();await page.waitForFunction(()=>window.battleDebug.snapshot().active===0);
  await page.locator('#zoom-in').click();await page.mouse.move(920,500);await page.mouse.down();await page.mouse.move(950,518,{steps:4});await page.mouse.up();
  let s=await page.evaluate(()=>window.battleDebug.snapshot()),destination=s.tiles.find(t=>t.x===4&&t.y===1).screen;
  assert.ok(s.zoom>1&&s.pan.x!==0&&s.pan.y!==0,'zoom and pan are active');
  await page.mouse.click(destination.x,destination.y);s=await page.evaluate(()=>window.battleDebug.snapshot());
  assert.deepEqual([s.pending.x,s.pending.y],[4,1],'post-pan click resolves to visible tile');
  await page.screenshot({path:path.join(evidence,'21-zoom-pan-click-alignment-1920x855.png')});await page.keyboard.press('Escape');
  s=await page.evaluate(()=>window.battleDebug.snapshot());assert.equal(s.pending,null,'Escape clears route preview');
  const initial=s.units.find(u=>u.id===0),invariants={hp:initial.hp,exp:initial.exp,round:s.round,active:s.active,selected:s.selected};
  destination=s.tiles.find(t=>t.x===4&&t.y===1).screen;let origin=s.tiles.find(t=>t.x===4&&t.y===2).screen;
  await page.mouse.click(destination.x,destination.y);await page.mouse.click(destination.x,destination.y);
  await page.waitForFunction(()=>!window.battleDebug.snapshot().motion.some(m=>m.id===0));
  s=await page.evaluate(()=>window.battleDebug.snapshot());let lilia=s.units.find(u=>u.id===0);
  assert.deepEqual([lilia.x,lilia.y,lilia.moved,s.undoableMoveActor],[4,1,true,0]);
  assert.deepEqual([lilia.hp,lilia.exp,s.round,s.active,s.selected],[invariants.hp,invariants.exp,invariants.round,invariants.active,invariants.selected]);
  await page.screenshot({path:path.join(evidence,'22-undo-available-1920x855.png')});
  await page.locator('#undo-move').click();s=await page.evaluate(()=>window.battleDebug.snapshot());lilia=s.units.find(u=>u.id===0);
  assert.deepEqual([lilia.x,lilia.y,lilia.moved,s.undoableMoveActor],[4,2,false,undefined]);
  assert.deepEqual([lilia.hp,lilia.exp,s.round,s.active,s.selected],[invariants.hp,invariants.exp,invariants.round,invariants.active,invariants.selected]);
  await page.screenshot({path:path.join(evidence,'23-undo-restored-1920x855.png')});
  destination=s.tiles.find(t=>t.x===4&&t.y===1).screen;origin=s.tiles.find(t=>t.x===4&&t.y===2).screen;
  await page.mouse.click(destination.x,destination.y);await page.mouse.click(destination.x,destination.y);await page.mouse.click(origin.x,origin.y);
  await page.waitForFunction(()=>!window.battleDebug.snapshot().motion.some(m=>m.id===0));
  s=await page.evaluate(()=>window.battleDebug.snapshot());lilia=s.units.find(u=>u.id===0);
  assert.deepEqual([lilia.x,lilia.y,lilia.moved],[4,1,true],'reverse click during movement is ignored');
  assert.deepEqual([lilia.hp,lilia.exp,s.round,s.active,s.selected],[invariants.hp,invariants.exp,invariants.round,invariants.active,invariants.selected]);
  await page.screenshot({path:path.join(evidence,'24-reverse-click-ignored-1920x855.png')});await browser.close();
}

// Slow-capture stills cover approach, ascent/descent, wall crossing and landing.
const phaseFrames=[];
for(const d of directions){
  const browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1920,height:855},deviceScaleFactor:1});
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`${base}?terrace56=1&debug=1&terrace56-capture=1&terrace56-side=${d.side}`);
  await page.waitForFunction(()=>typeof window.battleDebug==='object');
  await page.locator('[data-terrace56-condition="3"]').click();await page.locator('#terrace56-blend').click();
  await page.locator('#wait').click();await page.waitForFunction(()=>window.battleDebug.snapshot().active===0);
  let s=await page.evaluate(()=>window.battleDebug.snapshot());
  assert.deepEqual([s.units.find(u=>u.id===0).x,s.units.find(u=>u.id===0).y],d.from,`${d.name} slow setup`);
  const target=s.tiles.find(t=>t.x===d.to[0]&&t.y===d.to[1]).screen;
  await page.mouse.click(target.x,target.y);await page.mouse.click(target.x,target.y);
  const checkpoints=[['takeoff',.035],['wall-approach',.27],['edge-crossing',.5],['depth-transition-before-after',.75],['landing',.91]];
  for(const [name,threshold] of checkpoints){
    await page.waitForFunction(progress=>{const m=window.battleDebug.snapshot().motion.find(v=>v.id===0);return m&&m.progress>=progress},threshold,{timeout:15000});
    s=await page.evaluate(()=>window.battleDebug.snapshot());
    const m=s.motion.find(v=>v.id===0),actor=s.units.find(v=>v.id===0),depth=actor.renderDepth,wall=s.wallDepths[d.wall],front=depth>wall;
    if(d.expected==='front')assert.equal(front,true,`${d.name} remains in front of the east face through the jump at ${m.progress}`);
    const file=`slow-${d.name}-${name}-1920x855.png`;
    await page.screenshot({path:path.join(evidence,file)});
    phaseFrames.push({direction:d.name,checkpoint:name,progress:m.progress,phase:m.sample.phase,renderDepth:depth,wallDepth:wall,relation:front?'front':'behind',expected:d.expected,foot:m.foot,shadow:s.shadows.find(v=>v.id===0),source:'automated Playwright screenshot; 12s segment slow-capture'});
  }
  await page.waitForFunction(()=>!window.battleDebug.snapshot().motion.some(m=>m.id===0),{timeout:15000});
  s=await page.evaluate(()=>window.battleDebug.snapshot());
  assert.deepEqual([s.units.find(u=>u.id===0).x,s.units.find(u=>u.id===0).y],d.to,`${d.name} slow landing`);
  await browser.close();
}

// For Y, order should cross the south-face depth once as the ground position crosses the edge.
for(const d of directions.filter(v=>v.expected==='cross')){
  const frames=phaseFrames.filter(v=>v.direction===d.name);
  const signs=frames.map(v=>v.renderDepth>v.wallDepth);
  assert.equal(signs[0],d.startFront,`${d.name} starts on the expected side of the south wall`);
  assert.equal(signs.at(-1),d.endFront,`${d.name} finishes on the expected side of the south wall`);
  let flips=0;for(let i=1;i<signs.length;i++)if(signs[i]!==signs[i-1])flips++;
  assert.equal(flips,1,`${d.name} depth order changes once at the geometric crossing`);
}
assert.deepEqual(errors,[],'no browser page errors');
const report={source:'automated Playwright UI; separate from external Chrome review',viewport:'1920x855',experiment:'terrace56=1, option ③, 80 world px; no map/rule/character changes',material:{before:'style d with previous brightness, captured at same initial camera and battle state',comparisonPair:['00-material-before-same-state-style-d-1920x855.png','00-material-after-same-state-style-d-1920x855.png'],cleanComparisonPair:['00-material-before-same-state-style-d-closeup.png','00-material-after-same-state-style-d-closeup.png'],battleStatePreserved:true,brightness:{beforeEast:.89,beforeSouth:.81,afterEast:.76,afterSouth:.68},stonePatternAndRootShade:'preserved'},occlusionModel:'terrace mode sprite and ground-shadow depth derives from the horizontal logical ground position along the path, excluding jump/elevation screen-y offset; wall face depths remain fixed per polygon',zoomPanClickTest:'after zoom and drag-pan, visible (4,1) resolves as (4,1); route preview canceled with Escape',undoAndReverseInputTest:'undo restores (4,2) and movement state only; HP/EXP/order unchanged; reverse click during movement ignored',directions:reports,phaseFrames,errors};
fs.writeFileSync(path.join(evidence,'terrace80-occlusion-contrast-results.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({directions:reports,phaseFrames,errors},null,2));
