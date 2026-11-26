import {chromium} from '@playwright/test';
import fs from 'node:fs';
const out='evidence/standing-continuity',base='http://127.0.0.1:4286';
const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
const tasks=[[1,1,4],[1,5,6],[1,8,12],[2,1,4],[2,5,6,true],[2,5,6,false]];
async function run([ep,start,end,heal=false]){
 const tag='e'+ep+'-'+start+(ep===2&&start===5?(heal?'A':'B'):'');const dir=out+'/'+tag;fs.mkdirSync(dir,{recursive:true});
 const p=await browser.newPage({viewport:{width:1280,height:720}});p.setDefaultTimeout(8000);
 try{
 const root=p.locator('.spatial-root[data-beat]');await p.goto(base+'/chapter0'+ep+'.html');
 const key='ginka.ep0'+ep+'.v1';await p.evaluate(([key,data])=>localStorage.setItem(key,JSON.stringify(data)),[key,ep===1?{scene:start,line:0,minaMet:true,minaTemporaryAlly:true,episode01Completed:false,collaborators:[]}:{scene:start,line:0,mode:'adv',event:'story',ch2_battle_healed:heal}]);
 await p.reload();await p.locator(ep===1?'#episode-resume':'#resume').click();
 let prev='',idx=0;const log=[];
 while(idx<250){try{await root.waitFor({timeout:2500})}catch{break}
 const id=await root.getAttribute('data-beat'),cls=await root.getAttribute('class');const scene=+(cls.match(ep===1?/ep-scene-(\d+)/:/scene-(\d+)/)||[])[1];if(scene<start||scene>end||!scene)break;
 if(id===prev){await p.waitForTimeout(90);continue}prev=id;
 const wait=/s01-01|s02-01/.test(id)?2250:/s03-|s05-|walk-home|inn-a07|inn-02-0|ep02-722/.test(id)?820:440;await p.waitForTimeout(wait);
 const name=String(++idx).padStart(3,'0')+'-'+id;
 await p.screenshot({path:dir+'/'+name+'.jpg',quality:71});
 log.push([scene,id]);fs.writeFileSync(dir+'/beats.json',JSON.stringify(log));
 for(let j=0;j<8;j++){const current=await root.first().getAttribute('data-beat',{timeout:700}).catch(()=>null);if(current!==id)break;await p.evaluate(()=>document.querySelector('.spatial-dialogue')?.click());await p.waitForTimeout(85)}
 if(await root.getAttribute('data-beat',{timeout:500}).catch(()=>null)===id){await p.evaluate(()=>document.querySelector('[data-spatial=skip]')?.click());await p.waitForTimeout(270);await p.evaluate(()=>{const b=document.querySelector('[data-spatial=skip]');if(b?.getAttribute('aria-pressed')==='true')b.click()})}
 if(await root.getAttribute('data-beat',{timeout:500}).catch(()=>null)===id)break;
 }
 console.log(tag,log.length,log.at(-1));
 }finally{await p.close()}
}
try{console.log(await Promise.allSettled(tasks.map(run)))}finally{await browser.close()}
