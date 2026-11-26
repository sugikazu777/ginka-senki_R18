import {chromium} from '@playwright/test';import fs from 'node:fs';
const b=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});const dir='evidence/standing-continuity/finale';fs.mkdirSync(dir,{recursive:true});
const p=await b.newPage({viewport:{width:1280,height:720}});p.setDefaultTimeout(8000);
let count=0;async function shot(id){await p.screenshot({path:dir+'/'+String(++count).padStart(3,'0')+'-'+id+'.jpg',quality:74})}
const base='http://127.0.0.1:4286';
async function advance(){await p.locator('[data-action=speed]').click();for(let i=0;i<140;i++){const root=p.locator('.adv-root');if(!await root.count()||await root.evaluate(e=>e.classList.contains('adv-leaving')))break;const id=await root.getAttribute('data-node');await p.waitForTimeout(340);await shot(id);
if(await p.locator('.adv-choices').isVisible()){await p.locator('.adv-choices button').nth(1).click()}else await p.locator('.adv-next').evaluate(e=>e.click());}}
try{
await p.goto(base+'/chapter01.html?debug=1');await p.locator('#begin').click();await advance();
await p.waitForURL('**/stage01.html*');await p.waitForFunction(()=>window.s01Debug&&!s01Debug.snapshot().busy);
for(let r=2;r<=3;r++){await p.locator('#end').click();if(await p.locator('#confirm').isVisible())await p.locator('#confirm-yes').click();await p.locator('.adv-root[data-scene=round'+r+']').waitFor({timeout:35000});await advance();await p.waitForFunction(()=>!s01Debug.snapshot().busy)}
await p.evaluate(()=>s01Debug.finishForTest('victory'));await p.locator('#return').click();await p.locator('.spatial-root[data-beat]').waitFor();
let prev='';for(let n=0;n<100;n++){const root=p.locator('.spatial-root');const id=await root.getAttribute('data-beat');if(prev===id||await p.locator('.spatial-end').isVisible())break;prev=id;await p.waitForTimeout(1100);await shot(id);
if(id==='lilia-relief'){await p.waitForTimeout(2400);await shot(id+'-relief');await p.waitForTimeout(1000);await shot(id+'-share')}
for(let j=0;j<8;j++){if(await root.getAttribute('data-beat')!==id)break;await p.locator('.spatial-dialogue').evaluate(e=>e.click());await p.waitForTimeout(150)}
}
console.log(count,prev);
}finally{await b.close()}
