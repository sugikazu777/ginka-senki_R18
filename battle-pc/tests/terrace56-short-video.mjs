import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';
const here=path.dirname(fileURLToPath(import.meta.url));
const evidence=path.resolve(here,'../evidence/terrace56-two-fixes-final2-20261020');
fs.mkdirSync(evidence,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1920,height:855},deviceScaleFactor:1,recordVideo:{dir:evidence,size:{width:1920,height:855}}});
const page=await context.newPage(),video=page.video();
const base=process.env.BATTLE_URL||'http://127.0.0.1:4173/';
try{
  await page.goto(`${base}?terrace56=1&terrace56-side=y&debug=1`);
  await page.locator('#wait').click();
  await page.waitForFunction(()=>document.querySelector('#phase')?.textContent?.includes('リリアの行動'));
  await page.waitForTimeout(300);
  const target=await page.evaluate(()=>{const s=window.battleDebug?.snapshot?.();return s?.tiles.find(t=>t.x===4&&t.y===1)?.screen});
  if(!target)throw new Error('Target terrain tile was not exposed for this browser capture');
  await page.mouse.click(target.x,target.y);
  await page.mouse.click(target.x,target.y);
  await page.waitForTimeout(1100);
  await page.waitForFunction(()=>!window.battleDebug.snapshot().busy);
  await page.waitForTimeout(250);
}finally{await context.close();if(video)await video.saveAs(path.join(evidence,'short-single-step-up-verified-1920x855.webm'));await browser.close()}
