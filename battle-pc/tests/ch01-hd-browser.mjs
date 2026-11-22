import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';import fs from 'node:fs';
const out='evidence/ch01-adv-hd-v2';const manifest=JSON.parse(fs.readFileSync('assets/images/collections/chapter-finale/portraits-hd/manifest.json','utf8'));const actors=['lilia','fiona','mina','serena','elis','celia'];const errors=[];const rows=[];
const browser=await chromium.launch();const page=await browser.newPage({viewport:{width:1672,height:941}});page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('http://127.0.0.1:4191/chapter01.html');await page.locator('#begin').click();await page.locator('[data-action=speed]').click();
 // Visual fixture uses the shipped assets and actual ADV cast CSS, without battle state changes.
 for(const size of [[1280,720],[1672,941],[1920,1080],[2560,1440]]){
  await page.setViewportSize({width:size[0],height:size[1]});
  for(const group of [actors.slice(0,3),actors.slice(3)])for(let slot=0;slot<6;slot++){
   await page.evaluate(async({group,slot})=>{
    const container=document.querySelector('.adv-cast');container.dataset.count='3';container.replaceChildren();
    for(const actor of group){const img=new Image();img.src=`/assets/images/collections/chapter-finale/portraits-hd/${actor}-${slot}.png`;await img.decode();img.className='adv-actor';img.dataset.character=actor;container.append(img)}
   },{group,slot});
   const measurements=await page.locator('.adv-actor').evaluateAll(imgs=>imgs.map(img=>{const r=img.getBoundingClientRect();return{actor:img.dataset.character,width:r.width,height:r.height,left:r.left,top:r.top,nativeWidth:img.naturalWidth,nativeHeight:img.naturalHeight}}));
   for(const m of measurements){assert.equal(m.nativeWidth,1024);assert.equal(m.nativeHeight,1152);assert.ok(m.height<=1152);const box=manifest.assets.find(a=>a.id===`${m.actor}-${slot}`).opaqueBounds;const scale=m.height/1152;
    // Hair/head/shoulders are within viewport; lower portrait is intentionally behind the dialogue.
    assert.ok(m.left+box[0]*scale>=0,`${m.actor} left clipped`);assert.ok(m.left+box[2]*scale<=size[0],`${m.actor} right clipped`);assert.ok(m.top+box[1]*scale>0);rows.push({...m,viewport:size,slot});
   }
   if(slot===0&&size[0]===1672){await page.waitForTimeout(400);await page.screenshot({path:`${out}/cast-${group[0]}.png`})}
  }
 }
 await page.setViewportSize({width:1672,height:941});await page.reload();await page.locator('#begin').click();await page.locator('[data-action=speed]').click();for(let i=0;i<30;i++){if(await page.locator('.adv-speaker').textContent()==='エリス')break;await page.locator('.adv-next').click()}await page.waitForTimeout(2000);await page.screenshot({path:`${out}/after-dining.png`});
 assert.deepEqual(errors,[]);fs.writeFileSync(`${out}/layout-results.json`,JSON.stringify({checks:rows.length,all36Expressions:true,viewports:4,noUpscaling:true,noHorizontalClipping:true,errors,measurements:rows},null,2));console.log(`HD portrait layout: ${rows.length} checks PASS, errors 0`);
}finally{await browser.close()}
