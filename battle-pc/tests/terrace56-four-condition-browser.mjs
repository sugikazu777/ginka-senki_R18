import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';

const here=path.dirname(fileURLToPath(import.meta.url));
const evidence=path.resolve(here,'../evidence/terrace56-four-condition-20261020');
fs.mkdirSync(evidence,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1920,height:855},deviceScaleFactor:1});
const page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
const base=process.env.BATTLE_URL||'http://127.0.0.1:4174/';
const state=()=>page.evaluate(()=>window.battleDebug.snapshot());
const shot=name=>page.screenshot({path:path.join(evidence,name),animations:'disabled'});
const waitDebug=()=>page.waitForFunction(()=>typeof window.battleDebug==='object',{timeout:30000});
const click=async p=>page.mouse.click(p.x,p.y);
const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
function ellipseTouchesPolygon(cx,cy,rx,ry,poly){const q=poly.map(p=>({x:(p.x-cx)/rx,y:(p.y-cy)/ry}));let inside=false;for(let i=0,j=q.length-1;i<q.length;j=i++){const a=q[i],b=q[j];if((a.y>0)!==(b.y>0)&&0<(b.x-a.x)*(0-a.y)/(b.y-a.y)+a.x)inside=!inside}if(inside||q.some(p=>p.x*p.x+p.y*p.y<=1))return true;for(let i=0;i<q.length;i++){const a=q[i],b=q[(i+1)%q.length],dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,-(a.x*dx+a.y*dy)/(dx*dx+dy*dy||1))),x=a.x+t*dx,y=a.y+t*dy;if(x*x+y*y<=1)return true}return false}
function assertHpLabels(s,label){for(let i=0;i<s.hpLabels.length;i++){const hp=s.hpLabels[i];for(const u of s.units.filter(v=>v.hp>0&&v.id!==hp.id))assert.equal(intersects(hp.rect,u.bodyRect),false,`${label}: ${hp.name} label avoids ${u.name}`);for(let j=i+1;j<s.hpLabels.length;j++)assert.equal(intersects(hp.rect,s.hpLabels[j].rect),false,`${label}: HP labels avoid each other`)}if(s.turnBadge)for(const hp of s.hpLabels)assert.equal(intersects(hp.rect,{left:s.turnBadge.x-s.turnBadge.width/2,right:s.turnBadge.x+s.turnBadge.width/2,top:s.turnBadge.y-s.turnBadge.height/2,bottom:s.turnBadge.y+s.turnBadge.height/2}),false,`${label}: HP avoids active marker`)}
const sides=[
  {name:'south-to-north-up',side:'y',from:[4,2],to:[4,1]},
  {name:'east-to-west-up',side:'x',from:[6,1],to:[5,1]},
  {name:'north-to-south-down',side:'down-y',from:[4,1],to:[4,2]},
  {name:'west-to-east-down',side:'down-x',from:[5,1],to:[6,1]},
];
const conditions=[
  {id:1,height:56,style:'b',name:'①基準B 56px'},
  {id:2,height:56,style:'c',name:'②明暗強調 56px'},
  {id:3,height:80,style:'c',name:'③明暗強調 80px'},
  {id:4,height:96,style:'c',name:'④明暗強調 96px'},
];
const summaries=[];
try{
  await page.setViewportSize({width:1920,height:855});
  await page.goto(`${base}?terrace56=1&debug=1&terrace56-side=y`);await waitDebug();
  let s=await state();assert.equal(s.terrace56,true);assert.equal(s.terrace56Height,56);assert.equal(s.terrace56Style,'b');
  const baseline={units:s.units.map(u=>[u.id,u.x,u.y,u.hp,u.exp,u.done,u.moved]),active:s.active,selected:s.selected,round:s.round,phase:s.phase};
  for(const c of conditions){
    await page.locator(`[data-terrace56-condition="${c.id}"]`).click();s=await state();
    assert.equal(s.terrace56Height,c.height,c.name);assert.equal(s.terrace56Style,c.style,c.name);
    assert.equal(s.terrainLift['4,0'],14+c.height,`${c.name} projected H2 surface`);
    assert.equal(s.terrainLift['4,1'],14+c.height,`${c.name} projected H2 surface`);
    assert.equal(s.terrainLift['4,2'],14,'adjacent H1 remains in place');
    assertHpLabels(s,c.name);
    assert.deepEqual({units:s.units.map(u=>[u.id,u.x,u.y,u.hp,u.exp,u.done,u.moved]),active:s.active,selected:s.selected,round:s.round,phase:s.phase},baseline,'condition switch must not mutate battle state');
    await shot(`${String(c.id).padStart(2,'0')}-${['baseline-B-56','contrast-56','contrast-80','contrast-96'][c.id-1]}-full-1920x855.png`);
    await page.locator('#terrace56-guides').uncheck();await page.locator('#terrace56-tactics').uncheck();
    await shot(`${String(c.id).padStart(2,'0')}-${['baseline-B-56','contrast-56','contrast-80','contrast-96'][c.id-1]}-clean-1920x855.png`);
    await page.locator('#terrace56-guides').check();await page.locator('#terrace56-tactics').check();
    summaries.push({condition:c.name,height:c.height,style:c.style,h2WorldLift:s.terrainLift['4,1'],h1WorldLift:s.terrainLift['4,2'],statePreserved:true});
  }
  // Test move/landing/projection at each experimental height from four cardinal edge orientations.
  const movement=[];
  for(const c of conditions){for(const d of sides){
    await page.goto(`${base}?terrace56=1&debug=1&terrace56-side=${d.side}`);await waitDebug();
    await page.locator(`[data-terrace56-condition="${c.id}"]`).click();
    s=await state();assert.equal(s.terrace56Height,c.height);assert.deepEqual([s.units.find(u=>u.id===0).x,s.units.find(u=>u.id===0).y],d.from);
    const start=s.units.find(u=>u.id===0),before=[start.hp,start.exp,start.x,start.y,start.moved,start.done];
    await page.locator('#wait').click();await page.waitForFunction(()=>window.battleDebug.snapshot().active===0);
    s=await state();const target=s.tiles.find(t=>t.x===d.to[0]&&t.y===d.to[1]);assert.ok(target,`${d.name} target tile`);
    await click(target.screen);s=await state();assert.deepEqual([s.pending.x,s.pending.y],d.to,`${c.name} ${d.name} target click`);
    await click(target.screen);const renderedFrames=await page.evaluate(()=>new Promise(resolve=>{const frames=[];const started=performance.now();const capture=()=>{const snap=window.battleDebug.snapshot(),m=snap.motion.find(v=>v.id===0);if(m)frames.push({progress:m.progress,foot:m.foot,sample:m.sample,shadow:snap.shadows.find(v=>v.id===0)});if((!m&&frames.length)||performance.now()-started>8000)resolve(frames);else requestAnimationFrame(capture)};requestAnimationFrame(capture)}));
    await page.waitForFunction(()=>!window.battleDebug.snapshot().motion.some(m=>m.id===0),{timeout:12000});
    s=await state();const arrived=s.units.find(u=>u.id===0);assert.deepEqual([arrived.x,arrived.y],d.to,`${c.name} ${d.name} arrival`);
    assert.deepEqual([arrived.hp,arrived.exp,arrived.x===d.from[0]?d.from[0]:d.to[0],arrived.y===d.from[1]?d.from[1]:d.to[1],arrived.moved,arrived.done],[before[0],before[1],d.to[0],d.to[1],true,false]);
    const trace=renderedFrames;assert.ok(trace.length>=2,`${c.name} ${d.name} has live rendered frames (${trace.length})`);
    const path=[{x:d.from[0],y:d.from[1]},{x:d.to[0],y:d.to[1]}],samples=await page.evaluate(path=>{const marks=new Set(Array.from({length:501},(_,i)=>i/500));for(const edge of [.08,.12,.28,.8,.82,.84,1])for(const delta of [-.0001,0,.0001])marks.add(Math.max(0,Math.min(1,edge+delta)));return[...marks].sort((a,b)=>a-b).map(progress=>({progress,...window.battleDebug.sampleTerrainMotion(path,progress)}))},path);
    const maxSampleStep=Math.max(...samples.slice(1).map((sample,i)=>Math.hypot(sample.foot.x-samples[i].foot.x,sample.foot.y-samples[i].foot.y)));assert.ok(maxSampleStep<3,`${c.name} ${d.name} continuous sampled trajectory (${maxSampleStep})`);const crossing=samples.reduce((best,v)=>Math.abs(v.travel-.5)<Math.abs(best.travel-.5)?v:best,samples[0]);assert.ok(Math.abs(crossing.travel-.5)<.01);assert.ok(crossing.lift>=14+c.height,`${c.name} clears top at shared edge`);assert.equal(crossing.shadow.alpha,0);const denseShadowHits=samples.filter(sample=>sample.shadow.alpha>0&&Object.values(s.wallPolygons).some(poly=>ellipseTouchesPolygon(sample.shadow.x,sample.shadow.y,26,8,poly)));assert.equal(denseShadowHits.length,0,`${c.name} ${d.name} dense contact shadows stay off walls`);
    const wallHits=trace.filter(f=>f.shadow?.visible&&Object.values(s.wallPolygons).some(poly=>{let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.y>f.shadow.y)!==(b.y>f.shadow.y)&&f.shadow.x<(b.x-a.x)*(f.shadow.y-a.y)/(b.y-a.y)+a.x)inside=!inside}return inside}));assert.equal(wallHits.length,0,`${c.name} ${d.name} contact shadow avoids walls`);
    movement.push({condition:c.name,direction:d.name,renderedFrames:trace.length,denseSamples:samples.length,maxSampleStep,edgeLift:crossing.lift,arrived:[arrived.x,arrived.y],hp:arrived.hp,exp:arrived.exp,shadowWallHits:wallHits.length,denseShadowWallHits:denseShadowHits.length});
  }}
  await page.goto(`${base}?terrace56=1&terrace56-side=x&debug=1`);await waitDebug();await page.locator('#wait').click();await page.waitForFunction(()=>window.battleDebug.snapshot().active===0);s=await state();let lilia=s.units.find(u=>u.id===0),dest=s.tiles.find(t=>t.x===5&&t.y===1);assert.deepEqual([lilia.x,lilia.y],[6,1]);await click(dest.screen);await click(dest.screen);await page.waitForFunction(()=>!window.battleDebug.snapshot().motion.some(m=>m.id===0),{timeout:12000});s=await state();assert.deepEqual([s.units.find(u=>u.id===0).x,s.units.find(u=>u.id===0).y],[5,1]);const hp26=s.hpLabels.find(h=>h.id===6);assert.ok(hp26);assertHpLabels(s,'HP26 at (5,1)');assert.notDeepEqual(hp26.offset,{x:0,y:0});await shot('05-hp26-reproduction-at-5-1-1920x855.png');
  await page.locator('#undo-move').click();s=await state();assert.deepEqual([s.units.find(u=>u.id===0).x,s.units.find(u=>u.id===0).y],[6,1]);assert.equal(s.units.find(u=>u.id===0).moved,false);await page.locator('#zoom-in').click();await page.mouse.move(950,460);await page.mouse.down();await page.mouse.move(985,482,{steps:5});await page.mouse.up();s=await state();assertHpLabels(s,'after zoom-pan');const zoomTarget=s.tiles.find(t=>t.x===5&&t.y===1);await click(zoomTarget.screen);s=await state();assert.deepEqual([s.pending.x,s.pending.y],[5,1],'zoom-pan click selects projected H2 tile');await page.keyboard.press('Escape');await shot('06-hp26-after-zoom-pan-1920x855.png');
  await page.goto(`${base}?debug=1`);await waitDebug();s=await state();assert.equal(s.terrace56,false,'no query parameter preserves normal scene');
  assert.deepEqual(errors,[]);
  const result={source:'automated Playwright UI interactions; external Chrome visual review is recorded separately',viewport:'1920x855',conditions:summaries,movement,movementDirectionsPerCondition:4,normalModeRestored:true,pageErrors:errors,evidence};
  fs.writeFileSync(path.join(evidence,'terrace56-four-condition-results.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result,null,2));
}finally{await context.close();await browser.close()}
