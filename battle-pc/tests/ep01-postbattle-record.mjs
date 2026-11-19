import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const full=true,out='evidence/ep01-postbattle/'+process.argv[2],base=process.env.EP01_BASE||'http://127.0.0.1:4192';
fs.mkdirSync(out,{recursive:true});const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required','--use-angle=d3d11','--enable-gpu']});
const ctx=await browser.newContext({viewport:{width:1672,height:941},...(full?{recordVideo:{dir:out+'/recordings',size:{width:1280,height:720}}}:{})});
const page=await ctx.newPage();const beatTimes={};
await page.exposeFunction('noteBeat',(id,t)=>{beatTimes[id]??=t});
const errors=[],played=[],actions=[],scenes=[];
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,140))});
await page.exposeFunction('voicePlayed',id=>played.push(id));
await ctx.addInitScript(()=>{
 if(window.top===window)return;
 new MutationObserver(ms=>{for(const m of ms){const el=m.target;if(el.dataset?.beat)window.noteBeat(el.dataset.beat,Date.now())}}).observe(document,{subtree:true,attributes:true,attributeFilter:['data-beat']});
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
 document.querySelector('iframe').src='/chapter01.html'
},full);
const game=page.frameLocator('iframe');let f;
async function frame(){f=page.frames().find(x=>x.parentFrame());return f}

let start;
if(process.argv[2]==='intro'){
 await game.locator('#episode-begin').waitFor();await frame();
 await f.evaluate(()=>{localStorage.setItem('ginka.ep01.v1',JSON.stringify({scene:3,line:0,collaborators:[]}));setTimeout(()=>location.replace('./chapter01.html?resume=ep01'),50)});
 for(const [beat,delay] of [['s03-01',1300],['s03-05',2350]]){
  await game.locator('[data-beat='+beat+'] video').waitFor({state:'attached'});await page.waitForTimeout(delay);
  const state=await f.evaluate(()=>{const v=document.querySelector('video.spatial-actor-clip');return [v?.currentTime,v?.videoWidth,v?.parentElement.classList.contains('clip-playing')]});
  console.log(beat,state);assert.ok(state[0]>.2&&state[1]&&state[2]);
 }
 await game.locator('[data-beat=s03-06]').waitFor();await page.waitForTimeout(1050);
 assert.equal(await game.locator('.spatial-actor-clip').count(),0);assert.equal(await game.locator('[data-actor=mina]').getAttribute('data-performance'),'landed');
 await game.locator('.spatial-dialogue').click();await game.locator('[data-beat=s03-07]').waitFor();await page.waitForTimeout(450);start=beatTimes['s03-01'];
}else{
await game.locator('#episode-begin').waitFor();await frame();
await f.evaluate(()=>{localStorage.setItem('ginka.ep01.v1',JSON.stringify({scene:7,line:0,collaborators:[]}));setTimeout(()=>location.replace('./stage01.html?story=ep01&debug=1'),60)});
await game.locator('[data-unit=lilia]').waitFor();await frame();
await f.waitForFunction(()=>JSON.parse(localStorage.getItem('ginka.ep01.v1')).battle?.units?.length);
await f.evaluate(()=>{const s=JSON.parse(localStorage.getItem('ginka.ep01.v1'));const l=s.battle.units.find(u=>u.id==='lilia');for(const u of s.battle.units.filter(u=>u.team==='enemy')){u.hp=u.id==='w1'?1:0;if(u.hp){u.x=l.x+1;u.y=l.y}}localStorage.setItem('ginka.ep01.v1',JSON.stringify(s));setTimeout(()=>location.reload(),60)});
await f.waitForFunction(()=>window.s01Debug?.snapshot().units.find(u=>u.id==='w1')?.hp===1);await game.locator('[data-unit=lilia]').click();await game.locator('#attack').click();await game.locator('[data-target=w1]').click();
start=Date.now();await game.locator('#execute').click();
if(process.argv[2]==='before')await game.locator('#return').click();
const stamps={};for(const n of [5,6]){const root=game.locator('.ep-scene-'+n+'[data-beat]');await root.waitFor();await game.locator('[data-spatial=auto]').click();while(await root.count()){const id=await root.getAttribute('data-beat',{timeout:250}).catch(()=>null);if(id && stamps[id]===undefined)stamps[id]=(Date.now()-start)/1000;await page.waitForTimeout(100)}}
assert.ok(await game.locator('#episode-clear').isVisible());
}
const audio=await page.evaluate(async()=>{rec.stop();return await done});fs.writeFileSync(out+'/audio.webm',Buffer.from(audio,'base64'));fs.writeFileSync(out+'/timing.json',JSON.stringify({stamps:Object.fromEntries(Object.entries(beatTimes).map(([k,t])=>[k,(t-start)/1000])),played,errors,runSeconds:(Date.now()-start)/1000}));assert.equal(errors.length,0,JSON.stringify(errors));await ctx.close();await page.video().saveAs(out+'/screen.webm');
}finally{await browser.close()}

