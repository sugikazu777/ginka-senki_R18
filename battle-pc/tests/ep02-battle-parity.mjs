import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
const page=await browser.newPage({viewport:{width:1917,height:883}});
let previous;
for(const id of ['stage1','ep01','ep02']){
 await page.goto((process.env.EP02_URL||'http://127.0.0.1:4193')+'/stage01.html?debug=1&story='+id);
 await page.waitForFunction(()=>window.s01Debug,undefined,{timeout:45000});
 await page.click('[data-unit=lilia]');
 await page.waitForTimeout(240);
 const metrics=await page.evaluate(()=>{const s=s01Debug.snapshot(),tile=(x,y)=>s.map.find(t=>t.x===x&&t.y===y).screen;
 const scale=document.querySelector('#stage').getBoundingClientRect().height/941;
 return [2*(tile(5,5).x-tile(4,5).x)*scale,2*(tile(5,5).y-tile(4,5).y)*scale,...['commands','details','cards'].map(k=>document.getElementById(k).getBoundingClientRect().height)]});
 console.log(id,metrics);
 if(previous)assert.deepEqual(metrics,previous);previous=metrics;
 const files=await page.evaluate(()=>performance.getEntriesByType('resource').map(r=>r.name));
 for(const actor of ['lilia','mina','elis'])assert.ok(files.some(url=>url.includes('s01-motion-v15/'+actor+'-source.png')),actor+' movement source');
 await page.screenshot({path:'evidence/ep02/'+id+'-battle-ui.jpg',quality:90});
}
}finally{await browser.close()}
