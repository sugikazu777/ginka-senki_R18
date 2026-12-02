import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const full=process.argv.includes('--record'),out='evidence/ep01',base=process.env.EP01_BASE||'http://127.0.0.1:4192';
const browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required','--use-angle=d3d11','--enable-gpu']});
const ctx=await browser.newContext({viewport:{width:1672,height:941},...(full?{recordVideo:{dir:out+'/recordings',size:{width:1280,height:720}}}:{})});
const page=await ctx.newPage();const errors=[],played=[],actions=[],scenes=[];
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,140))});
await page.exposeFunction('voicePlayed',id=>played.push(id));
await ctx.addInitScript(()=>{
 if(window.top===window)return;
 if(location.pathname.endsWith('/stage01.html')){const u=new URL(location.href);u.searchParams.set('debug','1');history.replaceState(null,'',u)}
 const connect=AudioNode.prototype.connect;
 AudioNode.prototype.connect=function(dest,...args){
  if(dest===this.context.destination&&parent.attachAudio){
   const c=this.context;if(!c.captureBus){c.captureBus=c.createMediaStreamDestination();parent.attachAudio(c.captureBus.stream)}
   connect.call(this,c.captureBus,...args);
  }
  return connect.call(this,dest,...args);
 };
 const play=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(){
  if(this instanceof HTMLAudioElement){
   if(this.className==='spatial-voice')window.voicePlayed(document.querySelector('.spatial-root')?.dataset.beat);
   if(this.className!=='spatial-bgm'&&!this.routed&&parent.attachAudio){
    const c=window.captureAudio??=new AudioContext();
    const source=c.createMediaElementSource(this);source.connect(c.destination);this.routed=true;void c.resume();
   }
  }
  return play.call(this);
 };
});
await page.route('**/ep01-capture-shell',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><style>*{margin:0}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style><iframe></iframe>'}));
try{
await page.goto(base+'/ep01-capture-shell');
await page.evaluate(full=>{
 if(full){const c=new AudioContext(),mix=c.createMediaStreamDestination();window.attachAudio=stream=>{const s=c.createMediaStreamSource(stream);s.connect(mix)};window.rec=new MediaRecorder(mix.stream);const chunks=[];window.done=new Promise(resolve=>{rec.ondataavailable=e=>chunks.push(e.data);rec.onstop=()=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(new Blob(chunks))}});void c.resume();rec.start();}
 document.querySelector('iframe').src='/chapter01.html?battle=legacy'
},full);
const game=page.frameLocator('iframe');let f;
async function frame(){f=page.frames().find(x=>x.parentFrame());return f}
await game.locator('#episode-begin').click();await frame();
async function narrative(){
 const initial=await f.locator('.spatial-root[data-beat]').first().getAttribute('class');const number=Number(initial.match(/ep-scene-(\d)/)[1]);scenes.push(number);
 console.log('scene',number);if(full){await game.locator('[data-spatial=auto]').click()}else{await game.locator('[data-spatial=skip]').click()}
 if(full&&number===2){await game.locator('[data-beat="s02-03"]').waitFor({timeout:120000});await page.waitForTimeout(900);await page.screenshot({path:out+'/hanna-farm.png'})}
 if(full&&number===3){await game.locator('[data-beat="s03-07"]').waitFor({timeout:120000});await page.screenshot({path:out+'/meeting.png'})}
 if(number===5){await f.waitForFunction(()=>document.querySelector('.spatial-root')?.dataset.beat==='s05-12',null,{timeout:120000});if(full)await page.waitForTimeout(450);await page.screenshot({path:out+'/event-cg.png'});}
 await game.locator('.ep-scene-'+number).waitFor({state:'detached',timeout:180000});
}
for(let i=0;i<4;i++)await narrative();
await f.waitForFunction(()=>window.s01Debug&&!s01Debug.snapshot().busy);
const state=()=>f.evaluate(()=>s01Debug.snapshot());
const waitIdle=()=>f.waitForFunction(()=>!s01Debug.snapshot().busy);
const btn=id=>game.locator('#'+id).click();
let s=await state();assert.equal(s.units.length,5);assert.deepEqual(s.units.filter(u=>u.team==='ally').map(u=>u.id),['lilia','mina']);
await page.screenshot({path:out+'/battle.png'});
const dist=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
for(let round=1;round<=15;round++){
 for(const id of ['lilia','mina']){
  s=await state();if(s.phase!=='ally')break;
  const u=s.units.find(x=>x.id===id);if(!u.hp||u.acted)continue;
  await game.locator('[data-unit='+id+']').click();s=await state();
  const enemies=s.units.filter(v=>v.team==='enemy'&&v.hp>0);
  const tiles=s.map.filter(t=>s.reachable.includes(t.x+','+t.y)&&(!s.units.some(v=>v.hp&&v.x===t.x&&v.y===t.y)||dist(t,u)===0)&&t.screen.y<650&&t.screen.y>95&&t.screen.x>90&&t.screen.x<1410);
  const score=t=>{const targets=enemies.filter(e=>dist(e,t)<=u.range);const nearest=Math.min(...enemies.map(e=>dist(e,t)));return (targets.length?150-Math.min(...targets.map(e=>e.hp)):0)+(targets.length&&id==='mina'?nearest*4:-nearest)-dist(t,u)*.25};
  tiles.sort((a,b)=>score(b)-score(a));const t=tiles[0];assert.ok(t);
  if(dist(t,u)){await page.mouse.click(t.screen.x,t.screen.y);await waitIdle();s=await state();assert.ok(s.pendingMove,'move '+id+' '+JSON.stringify(t))}
  const a=(await state()).units.find(v=>v.id===id);const e=enemies.filter(v=>dist(v,a)<=a.range).sort((x,y)=>x.hp-y.hp)[0];
  if(e){await btn('attack');await game.locator('[data-target='+e.id+']').click();await btn('execute');await waitIdle();actions.push([round,id,'attack',e.id])}
  else{await btn('wait');actions.push([round,id,'wait'])}
 }
 s=await state();if(s.phase!=='ally')break;
 await btn('end');if(await game.locator('#confirm').isVisible())await btn('confirm-yes');await f.waitForFunction(r=>{const s=s01Debug.snapshot();return !s.busy&&(s.round>r||s.phase==='victory'||s.phase==='defeat')},round,{timeout:60000});
}
s=await state();assert.equal(s.phase,'victory');await page.screenshot({path:out+'/victory.png'});await game.locator('.ep-scene-5').waitFor();
for(let i=0;i<2;i++)await narrative();
const save=await f.evaluate(()=>JSON.parse(localStorage.getItem('ginka.ep01.v1')));assert.ok(save.episode01Completed&&save.minaTrustEstablished&&save.eastFarmWolvesRepelled);assert.deepEqual(save.collaborators,['mina']);assert.ok(save.allies.every(u=>u.growth.exp>0));assert.equal(errors.length,0,JSON.stringify(errors));
if(full){assert.equal(new Set(played).size,56);const audio=await page.evaluate(async()=>{rec.stop();return await done});fs.writeFileSync(out+'/play-audio.webm',Buffer.from(audio,'base64'))}
fs.writeFileSync(out+'/'+(full?'play':'smoke')+'.json',JSON.stringify({scenes,actions,played,save,errors},null,2));
await ctx.close();if(full)await page.video().saveAs(out+'/screen.webm');console.log('PASS',scenes,actions);
}catch(err){await page.screenshot({path:out+'/test-stop.png'}).catch(()=>{});console.log('errors',errors);throw err}finally{await browser.close()}
