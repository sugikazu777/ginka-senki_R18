import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const out=process.env.S01_EVIDENCE_DIR||'evidence/s01-motion-left-v2';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1672,height:1120},recordVideo:{dir:`${out}/video`,size:{width:1280,height:858}}});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`)});
const state=()=>page.evaluate(()=>window.s01MotionLab.snapshot());
const idle=()=>page.waitForFunction(()=>window.s01MotionLab&&!window.s01MotionLab.snapshot().busy);
const results=[];
try{
 await page.goto('http://127.0.0.1:4191/motion-lab.html');await idle();
 for(const id of ['lilia','fiona','mina','serena','elis','celia']){
  await page.selectOption('#character',id);
  await page.click('#walk');await idle();
  const walk=await page.evaluate(()=>window.s01MotionLab.samples());
  const frames=[...new Set(walk.filter(s=>s.busy).flatMap(s=>s.motion.map(p=>p.frame)))];assert.equal(frames.filter(n=>n<8).length,8,`${id}: all gait frames ${JSON.stringify(frames)}`);
  assert.deepEqual((await state()).motion[0].pos,{x:5,y:7});
  for(const pose of walk.flatMap(s=>s.motion)){assert.ok(pose.scaleX>0,`${id}: no reflection`);assert.ok(pose.textureMatches,`${id}: actual texture matches direction`);assert.equal(pose.atlas,pose.left?`${id}-left`:id)}
  for(const direction of ['left','right']){
  await page.selectOption('#direction',direction);
  const before=(await state()).hits;
  await page.click('#attack');
  await page.waitForFunction(()=>window.s01MotionLab.snapshot().motion.some(p=>p.frame===10));
  await page.screenshot({path:`${out}/${id}-${direction}-attack.png`});await idle();
  const attack=await page.evaluate(()=>window.s01MotionLab.samples());
  assert.equal((await state()).hits,before+1);const early=attack.filter(s=>s.busy&&s.motion.some(p=>p.frame===9));assert.ok(early.length);assert.ok(early.every(s=>s.hits===before));
  for(const pose of attack.flatMap(s=>s.motion)){assert.ok(pose.scaleX>0);assert.ok(pose.textureMatches);assert.equal(pose.atlas,direction==='left'?`${id}-left`:id)}
  results.push({id,direction,walkFrames:frames.sort(),attackFrames:[...new Set(attack.flatMap(s=>s.motion.map(p=>p.frame)))].sort(),impactCount:1});
  }
 }
 await page.selectOption('#character','elis');await page.selectOption('#direction','left');await page.click('#heal');await idle();
 assert.deepEqual(errors,[]);fs.writeFileSync(`${out}/motion-results.json`,JSON.stringify({results,errors},null,2));console.log(results);
}finally{await context.close();await browser.close()}
