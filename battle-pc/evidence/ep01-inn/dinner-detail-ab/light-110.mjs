import {chromium} from '@playwright/test';
import fs from 'node:fs';
const dir='evidence/ep01-inn/dinner-detail-ab', source='evidence/ep01-inn/party-detail-review';
const browser=await chromium.launch({channel:'chrome'});
try {
const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
await page.goto('http://127.0.0.1:4286/chapter01.html');
await page.evaluate(()=>localStorage.setItem('ginka.ep01.v1',JSON.stringify({scene:11,line:0,minaMet:true,minaTemporaryAlly:true,eastFarmWolvesRepelled:true,minaTrustEstablished:true,episode01Completed:false,collaborators:[]})));
await page.reload();await page.locator('#episode-resume').click();
await page.locator('[data-beat="inn-04-01"]').waitFor();
await page.waitForTimeout(3200);
await page.addStyleTag({content:'*,*::before,*::after{animation-play-state:paused!important;transition:none!important}'});
for (const id of ['lilia','mina']) console.log(id,await page.locator('[data-actor="'+id+'"]').evaluate(e=>getComputedStyle(e).filter));
const target=page.locator('[data-actor="lilia"]');
const path='evidence/ep01-inn/dinner-detail-ab/';
await page.screenshot({path:path+'light-before.png'});
await target.evaluate(e=>e.style.setProperty('filter',getComputedStyle(e).filter.replace(/brightness\([^)]+\)/,'brightness(0.95)'),'important'));
await page.waitForTimeout(150);await page.screenshot({path:path+'light-after.png'});
await target.evaluate(e=>e.style.setProperty('filter',getComputedStyle(e).filter.replace(/brightness\([^)]+\)/,'brightness(1)'),'important'));
await page.waitForTimeout(150);await page.screenshot({path:path+'light-100.png'});
await target.evaluate(e=>e.style.setProperty('filter',getComputedStyle(e).filter.replace(/brightness\([^)]+\)/,'brightness(1.1)'),'important'));
await page.waitForTimeout(150);await page.screenshot({path:path+'light-110.png'});
const uri=k=>'data:image/png;base64,'+fs.readFileSync(path+'light-'+k+'.png').toString('base64');
const html='<!doctype html><html lang="ja"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>食卓のリリア｜明るさ比較</title><style>body{margin:0 auto;max-width:1280px;background:#211c19;color:white;font:16px system-ui}nav{padding:8px}button{padding:6px 12px;margin:0 3px;font:inherit}button[aria-pressed=true]{background:#ffe4a5}img{width:100%;display:block}</style><nav>食卓のリリア　<button aria-pressed=true>現行 85%</button><button aria-pressed=false>前案 95%</button><button aria-pressed=false>100%</button><button aria-pressed=false>今回 110%</button></nav><img alt="二人の夕食"><script>const imgs='+JSON.stringify([uri('before'),uri('after'),uri('100'),uri('110')])+';const b=[...document.querySelectorAll("button")];function show(i){document.querySelector("img").src=imgs[i];b.forEach((e,j)=>e.setAttribute("aria-pressed",String(i===j)))}b.forEach((e,i)=>e.onclick=()=>show(i));show(3)</script></html>';
fs.writeFileSync(path+'light-110.html',html);fs.writeFileSync('dist/dinner-lilia-light-110.html',html);
}finally{await browser.close()}


