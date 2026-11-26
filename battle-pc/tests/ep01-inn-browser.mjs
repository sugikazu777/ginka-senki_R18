import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const url=process.env.GINKA_TEST_URL||'http://127.0.0.1:4286';
const scene=JSON.parse(fs.readFileSync('src/ep01/inn-dialogue.json')),out='evidence/ep01-inn';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});try{
 const p=await browser.newPage({viewport:{width:1280,height:720}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())});
 await p.goto(url+'/chapter01.html');
 await p.evaluate(()=>{localStorage.setItem('ginka.playerName','アル');localStorage.setItem('ginka.ep01.v1',JSON.stringify({scene:6,line:999,minaMet:true,minaTemporaryAlly:true,eastFarmWolvesRepelled:true,minaTrustEstablished:true,episode01Completed:false,collaborators:[]}))});
 await p.reload();await p.locator('#episode-resume').click();
 await p.locator('[data-beat=walk-home]').waitFor();await p.locator('[data-spatial=skip]').click();
 const root=p.locator('.spatial-root');await p.locator('[data-beat=inn-01-01]').waitFor();
 const seen=new Set();let prevScene='';let captured=new Set();
 for(let i=0;i<1500;i++){
  if(await p.locator('#episode-clear').isVisible())break;
  if(!await root.count()){await p.waitForTimeout(70);continue}
  const state=await root.evaluate(e=>({id:e.dataset.beat,stage:e.className,text:e.querySelector('.spatial-dialogue span').textContent,src:e.querySelector('.spatial-voice')?.src}));
  if(!state.id){await p.waitForTimeout(80);continue}
  if(prevScene!==state.stage){prevScene=state.stage;await root.locator('[data-spatial=instant]').click()}
  seen.add(state.id);
  const line=scene.flat().find(line=>line.id===state.id);
  if(line?.actor==='attendant')assert.ok(!state.src,'Unexpected voice on '+state.id);
  if(state.id==='inn-01-02'){
   const current=root.locator('.spatial-dialogue'),previous=root.locator('.spatial-previous');
   const alpha=el=>el.evaluate(e=>Number(getComputedStyle(e).backgroundColor.split(',').pop().replace(')','')));
   assert.ok(Math.abs(await alpha(current)-.5)<.005);
   assert.ok(await previous.isVisible());
   assert.ok(Math.abs(await alpha(previous)-.22)<.005);
  }
  if(state.id==='inn-01-02'||state.id.startsWith('inn-02-')){
   assert.equal(await root.locator('.spatial-actor:not([hidden]) .spatial-sprite').evaluateAll(elements=>elements.filter(e=>e.style.backgroundImage.includes('ep01-inn-road-armored')).length),2);
  }
  if(['inn-02-03','inn-02-04','inn-02-05','inn-02-06'].includes(state.id))assert.equal(await root.locator('[data-layer=cloth-reaction]').isVisible(),state.id!=='inn-02-06');
  if(['inn-02-08','inn-02-03','inn-01-04','inn-a07','inn-03-03','inn-04-15','inn-05-09','inn-05-17'].includes(state.id)&&!captured.has(state.id)){
   if(state.id==='inn-03-03'){assert.ok(state.src?.includes('inn-03-03'));assert.match(state.text,/アル/)}
   await p.screenshot({path:out+'/'+state.id+'.jpg',type:'jpeg',quality:75});captured.add(state.id);
  }
  await root.locator('.spatial-dialogue').evaluate(e=>e.click());await p.waitForTimeout(180);
 }
 const progress=await p.evaluate(()=>JSON.parse(localStorage.getItem('ginka.ep01.v1')));
 assert.ok(progress.episode01Completed);assert.equal(progress.scene,12);assert.equal(scene.flat().filter(x=>!seen.has(x.id)).length,0);
 assert.equal(captured.size,8);assert.equal(errors.length,0,errors.join('\n'));
 console.log('Sixth scene -> all 96 lines -> episode clear OK');
 await p.locator('#episode-clear a[href*=chapter02]').click();assert.ok(p.url().includes('chapter02'));
 await p.goto(url+'/chapter01.html');await p.evaluate(()=>{let s=JSON.parse(localStorage.getItem('ginka.ep01.v1'));s.episode01Completed=false;s.scene=10;s.line=2;localStorage.setItem('ginka.ep01.v1',JSON.stringify(s))});await p.reload();await p.locator('#inn-letter-voice').uncheck();await p.locator('#episode-resume').click();await p.locator('[data-beat=inn-03-03]').waitFor();assert.equal(await p.locator('.spatial-voice').count(),0);console.log('Resume and silent letter OK');
}finally{await browser.close()}
