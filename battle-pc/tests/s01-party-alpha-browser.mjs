import {chromium} from '@playwright/test';import fs from 'node:fs';import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,args:['--use-angle=d3d11','--enable-gpu']});
try{const page=await browser.newPage();await page.goto('http://127.0.0.1:4191/stage01.html?debug=1');await page.waitForFunction(()=>window.s01Debug);
 const available=fs.readdirSync('assets/video/characters/party/battle/walk/runtime').filter(f=>f.endsWith('.webm'));
 const report=await page.evaluate(async(files)=>{const result=[];for(const filename of files){const d=filename;
  const v=document.createElement('video');v.muted=true;v.src=`/assets/video/characters/party/battle/walk/runtime/${filename}`;await new Promise((res,rej)=>{v.onloadeddata=res;v.onerror=rej});
  v.currentTime=.25;await new Promise(r=>v.onseeked=r);const c=document.createElement('canvas');c.width=768;c.height=512;const ctx=c.getContext('2d');ctx.drawImage(v,0,0);const a=ctx.getImageData(0,0,768,512).data;let clear=0,solid=0,soft=0,borderOpaque=0;
  for(let y=0;y<512;y++)for(let x=0;x<768;x++){const alpha=a[(y*768+x)*4+3];if(alpha===0)clear++;else if(alpha===255)solid++;else soft++;if((x<8||x>759||y<8||y>503)&&alpha>0)borderOpaque++;}
  result.push({direction:d,clear,solid,soft,borderOpaque,width:v.videoWidth,height:v.videoHeight,duration:v.duration});v.removeAttribute('src');v.load();
 }return result},available);
 for(const r of report){assert.ok(r.clear>768*512*.6);assert.ok(r.solid>10000);assert.ok(r.soft>100);assert.equal(r.borderOpaque,0);assert.equal(r.width,768);assert.equal(r.height,512);}
 fs.writeFileSync('evidence/s01-party-walk-v1/alpha-check.json',JSON.stringify(report,null,2));console.log(report);
}finally{await browser.close()}
