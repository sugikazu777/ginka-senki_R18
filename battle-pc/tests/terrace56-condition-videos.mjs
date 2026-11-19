import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';

const here=path.dirname(fileURLToPath(import.meta.url));
const evidence=path.resolve(here,'../evidence/terrace56-four-condition-20261020');
fs.mkdirSync(evidence,{recursive:true});
const base=process.env.BATTLE_URL||'http://127.0.0.1:4174/';
const conditions=[{id:1,name:'01-baseline-B-56-up'}, {id:2,name:'02-contrast-56-up'}, {id:3,name:'03-contrast-80-up'}, {id:4,name:'04-contrast-96-up'}];
const results=[];
for(const c of conditions){
  const browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1920,height:855},deviceScaleFactor:1,recordVideo:{dir:evidence,size:{width:1920,height:855}}});
  const page=await context.newPage();await page.goto(`${base}?terrace56=1&debug=1&terrace56-side=y`);await page.waitForFunction(()=>typeof window.battleDebug==='object');
  await page.locator(`[data-terrace56-condition="${c.id}"]`).click();
  const before=await page.evaluate(()=>window.battleDebug.snapshot());
  await page.locator('#wait').click();await page.waitForFunction(()=>window.battleDebug.snapshot().active===0);
  const target=await page.evaluate(()=>{const t=window.battleDebug.snapshot().tiles.find(v=>v.x===4&&v.y===1);return t.screen});
  await page.mouse.click(target.x,target.y);await page.mouse.click(target.x,target.y);
  await page.waitForFunction(()=>!window.battleDebug.snapshot().motion.some(m=>m.id===0),{timeout:12000});
  const after=await page.evaluate(()=>window.battleDebug.snapshot());
  const expectedHeight=[56,56,80,96][c.id-1];if(before.terrace56Height!==expectedHeight||after.units.find(u=>u.id===0).y!==1)throw new Error(`${c.name} movement did not land at expected H2 tile`);
  const video=page.video();await context.close();const recorded=await video.path();const out=path.join(evidence,`${c.name}-1920x855.webm`);fs.copyFileSync(recorded,out);await browser.close();results.push({condition:c.id,height:expectedHeight,operation:'Fiona wait then Lilia same tile confirm to (4,1)',output:out,bytes:fs.statSync(out).size});
}
fs.writeFileSync(path.join(evidence,'terrace56-condition-videos.json'),JSON.stringify({source:'automated Playwright UI clicks',viewport:'1920x855',videos:results},null,2)+'\n');console.log(JSON.stringify(results,null,2));
