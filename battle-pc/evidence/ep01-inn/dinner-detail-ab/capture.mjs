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
const actors=['lilia','mina'];
await page.addStyleTag({content:`.spatial-sprite[data-review]{background-image:none!important}.spatial-sprite[data-review]::after{content:"";position:absolute;inset:0;background-image:var(--review);background-size:100% 100%}`});
for(const [version,sub,suffix] of [['a','references','-2x'],['b','frames','']]){
for(const id of actors){
 const sprite=page.locator('[data-actor="'+id+'"] .spatial-sprite');
 const src='data:image/png;base64,'+fs.readFileSync(source+'/'+sub+'/'+id+'-casual-2'+suffix+'.png').toString('base64');
 await sprite.evaluate(async(e,src)=>{const i=new Image();i.src=src;await i.decode();e.dataset.review='1';e.style.setProperty('--review','url('+src+')');e.style.setProperty('background-size','100% 100%','important');e.style.setProperty('background-position','center','important')},src);
}
await page.waitForTimeout(150);console.log(await page.locator('[data-actor="lilia"] .spatial-sprite').evaluate(e=>[getComputedStyle(e).backgroundImage.slice(0,70),e.getBoundingClientRect().toJSON()]));await page.screenshot({path:dir+'/'+version+'.png'});
}
}finally{await browser.close()}


