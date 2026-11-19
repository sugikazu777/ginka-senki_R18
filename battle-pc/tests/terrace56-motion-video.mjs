import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const here=path.dirname(fileURLToPath(import.meta.url));
const evidence=path.resolve(here,'../evidence/terrace56-local-integration-20261019');
fs.mkdirSync(evidence,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1920,height:855},deviceScaleFactor:1,recordVideo:{dir:evidence,size:{width:1920,height:855}}});
const page=await context.newPage();
const video=page.video();
try{
  await page.goto(`${process.env.BATTLE_URL||'http://127.0.0.1:4173/'}?terrace56=1&debug=1`);
  await page.waitForFunction(()=>typeof window.battleDebug==='object');
  await page.locator('#wait').click();
  await page.waitForFunction(()=>window.battleDebug.snapshot().active===0);
  const target=await page.evaluate(()=>window.battleDebug.snapshot().tiles.find(t=>t.x===4&&t.y===1));
  assert.ok(target?.walk,'the normal game hit-test data exposes the adjacent upper terrace tile');
  await page.mouse.click(target.screen.x,target.screen.y);
  assert.match(await page.locator('#stage-guide').innerText(),/この経路で移動/);
  await page.mouse.click(target.screen.x,target.screen.y);
  await page.waitForFunction(()=>window.battleDebug.snapshot().busy);
  await page.waitForFunction(()=>!window.battleDebug.snapshot().busy);
  const final=await page.evaluate(()=>window.battleDebug.snapshot().units.find(u=>u.id===0));
  assert.deepEqual({x:final.x,y:final.y},{x:4,y:1});
}finally{
  await context.close();
  if(video)await video.saveAs(path.join(evidence,'y-ascent-transition-automated-playwright-1920x855.webm'));
  await browser.close();
}
console.log(path.join(evidence,'y-ascent-transition-automated-playwright-1920x855.webm'));
