import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const out=process.env.S01_UI_EVIDENCE_DIR||'evidence/s01-ui-v3';fs.mkdirSync(out,{recursive:true});const browser=await chromium.launch();const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('http://127.0.0.1:4192/stage01.html?debug=1');await page.waitForFunction(()=>window.s01Debug);
 for(const size of [{width:1672,height:941},{width:1280,height:720},{width:1920,height:1080}]){
  await page.setViewportSize(size);
  for(const id of ['lilia','fiona','mina','serena','elis','celia']){
   await page.locator(`[data-unit="${id}"]`).click();
   const rects=await page.locator('#commands,#cancel,#cards,#details .detail-copy').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().toJSON()));
   for(const r of rects)assert.ok(r.x>=0&&r.y>=0&&r.right<=size.width+.1&&r.bottom<=size.height+.1,`${id} ${JSON.stringify(r)}`);
   const image=await page.locator('#details .detail-portrait').evaluate(im=>({complete:im.complete,w:im.naturalWidth,h:im.naturalHeight,src:im.src}));
   assert.ok(image.complete&&image.w>=1024&&image.h>=1024&&image.src.includes('portrait-'));
  }
  await page.locator('[data-unit="lilia"]').click();await page.mouse.move(size.width-1,1);
  await page.screenshot({path:`${out}/layout-${size.width}.png`});
 }
 await page.locator('[data-panel="settings"]').click();await page.screenshot({path:`${out}/settings.png`});await page.locator('#close-drawer').click();
 assert.deepEqual(errors,[]);fs.writeFileSync(`${out}/layout-results.json`,JSON.stringify({portraits:6,viewports:3,checks:18,errors},null,2));
}finally{await browser.close()}
