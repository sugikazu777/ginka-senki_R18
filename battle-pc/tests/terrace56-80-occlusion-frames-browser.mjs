import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';

const here=path.dirname(fileURLToPath(import.meta.url));
const evidence=path.resolve(here,'../evidence/terrace56-80-background-review-20261020');
const base=process.env.BATTLE_URL||'http://127.0.0.1:4174/';
const sides=[
  {name:'up-x',side:'x',from:[6,1],to:[5,1]},
  {name:'down-x',side:'down-x',from:[5,1],to:[6,1]},
  {name:'up-y',side:'y',from:[4,2],to:[4,1]},
  {name:'down-y',side:'down-y',from:[4,1],to:[4,2]},
];
const frames=[];
for(const d of sides){
  const browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1920,height:855},deviceScaleFactor:1});
  await page.goto(`${base}?terrace56=1&debug=1&terrace56-capture=1&terrace56-side=${d.side}`);
  await page.waitForFunction(()=>typeof window.battleDebug==='object');
  await page.locator('[data-terrace56-condition="3"]').click();await page.locator('#terrace56-blend').click();
  await page.locator('#wait').click();await page.waitForFunction(()=>window.battleDebug.snapshot().active===0);
  const s=await page.evaluate(()=>window.battleDebug.snapshot());assert.deepEqual([s.units.find(u=>u.id===0).x,s.units.find(u=>u.id===0).y],d.from);
  const target=s.tiles.find(t=>t.x===d.to[0]&&t.y===d.to[1]).screen;
  await page.mouse.click(target.x,target.y);await page.mouse.click(target.x,target.y);
  for(const [label,p] of [['takeoff',.035],['edge-crossing',.5],['landing',.91]]){
    await page.waitForFunction(progress=>{const m=window.battleDebug.snapshot().motion.find(v=>v.id===0);return m&&m.progress>=progress},p,{timeout:8000});
    const snap=await page.evaluate(()=>window.battleDebug.snapshot()),motion=snap.motion.find(v=>v.id===0);
    assert.equal(motion.sample.phase,label==='takeoff'?'takeoff':label==='landing'?'landing':'crossing',`${d.name} ${label} phase`);
    const filename=`slow-${d.name}-${label}-1920x855.png`;
    await page.screenshot({path:path.join(evidence,filename)});
    frames.push({direction:d.name,progress:motion.progress,phase:motion.sample.phase,foot:motion.foot,sample:motion.sample,source:'automated Playwright screenshot; 12s slow-capture mode',file:filename});
  }
  await page.waitForFunction(()=>!window.battleDebug.snapshot().motion.some(m=>m.id===0),{timeout:20000});
  const landed=await page.evaluate(()=>window.battleDebug.snapshot().units.find(u=>u.id===0));assert.deepEqual([landed.x,landed.y],d.to);
  await browser.close();
}
fs.writeFileSync(path.join(evidence,'terrace56-80-slow-frames.json'),JSON.stringify({viewport:'1920x855',mode:'terrace56-capture=1; 12s per one-cell segment; stills are slow-mode; normal-speed movement videos are separate',frames},null,2)+'\n');
console.log(JSON.stringify(frames,null,2));
