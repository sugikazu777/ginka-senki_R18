import {chromium} from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const name=process.argv[2];
if(!['breakfast','dinner'].includes(name))throw Error('Expected breakfast or dinner');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ginka-'+name+'-'));
const manifest=JSON.parse(fs.readFileSync('assets/video/events/silver-fawn-inn/motion-library/manifest.json'));
const out='evidence/event-motion-v1';
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling']});
try {
const page=await browser.newPage({viewport:{width:1280,height:720}});
const errors=[];page.on('pageerror',e=>errors.push(String(e)));
await page.addInitScript(()=>{
 const connect=AudioNode.prototype.connect;
 AudioNode.prototype.connect=function(dest,...args){
  if(dest===this.context.destination){
   if(!window.mix){window.ctx=this.context;window.mix=this.context.createMediaStreamDestination();}
   if(this.context===window.ctx)connect.call(this,window.mix,...args);
  }
  return connect.call(this,dest,...args);
 };
 document.addEventListener('play',e=>{
  const el=e.target;
  if(el.className==='spatial-voice'&&!el.__wired&&window.ctx){
   const src=ctx.createMediaElementSource(el);src.connect(ctx.destination);el.__wired=true;
   window.lines=(window.lines||0)+1;
  }
 },true);
});
await page.goto('http://127.0.0.1:4191/chapter01.html');
await page.addStyleTag({content:'.spatial-toolbar,.spatial-next,.spatial-header,.spatial-end{visibility:hidden!important}.spatial-world{transform:none!important}.spatial-sprite[data-motion-ready]{background-image:none!important}.spatial-sprite video{display:block;width:100%;height:100%;object-fit:fill}.spatial-dialogue i{visibility:hidden}'});
await page.evaluate(entries=>{
 const clips=new Map(entries.filter(e=>e.action!=="nod").map(e=>[e.atlas+':'+e.frame,e.clip]));
 window.used=new Set(); window.beats=new Set();
 function animate(){
  const root=document.querySelector('.spatial-root');
  if(root?.dataset.beat)beats.add(root.dataset.beat);
  for(const actor of document.querySelectorAll('.spatial-actor')){
   const sprite=actor.querySelector('.spatial-sprite'), atlas=sprite.style.backgroundImage.match(/\/([^/"]+)\.png/)?.[1];
   const clip=actor.hidden||actor.dataset.pose==='walk'?null:clips.get(atlas+':'+actor.dataset.frame);
   if((clip||'')===sprite.dataset.clip)continue;
   sprite.dataset.clip=clip||'';delete sprite.dataset.motionReady;
   const old=sprite.firstElementChild;
   if(old){old.pause();old.removeAttribute('src');old.load();old.remove();}
   if(!clip)continue;
   const video=document.createElement('video');video.muted=true;video.loop=true;video.playsInline=true;
   video.src='/assets/video/events/silver-fawn-inn/motion-library/'+clip;sprite.append(video);
   video.onplaying=()=>{if(video.parentNode===sprite){sprite.dataset.motionReady='1';used.add(clip)}};
   void video.play().catch(()=>{});
  }
  requestAnimationFrame(animate);
 }
 animate();
},manifest);
const cdp=await page.context().newCDPSession(page),frames=[];
cdp.on('Page.screencastFrame',event=>{
 void cdp.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
 const file=path.join(tmp,String(frames.length)+'.jpg');
 fs.writeFileSync(file,Buffer.from(event.data,'base64'));frames.push({t:event.metadata.timestamp,file});
});
await cdp.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:1280,maxHeight:720,everyNthFrame:2});
await page.click(name==='breakfast'?'#spatial-v4-begin':'#dinner-begin');
await page.waitForSelector('.spatial-root[data-beat]');
const start=await page.evaluate(()=>{
 const chunks=[];window.rec=new MediaRecorder(mix.stream,{mimeType:'audio/webm;codecs=opus'});
 window.audioDone=new Promise(resolve=>{rec.ondataavailable=e=>chunks.push(e.data);rec.onstop=()=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(new Blob(chunks))}});
 rec.start();document.querySelector('[data-spatial=auto]').click();return (performance.timeOrigin+performance.now())/1000;
});
await page.mouse.move(0,0);
await page.waitForFunction(()=>document.querySelector('.spatial-end')?.hidden===false,null,{timeout:180000});
const {end,used,beats,lines}=await page.evaluate(()=>{rec.stop();return {end:(performance.timeOrigin+performance.now())/1000,used:[...window.used],beats:[...window.beats],lines:window.lines||0}});
await cdp.send('Page.stopScreencast');
fs.writeFileSync(path.join(tmp,'audio.webm'),Buffer.from(await page.evaluate(()=>audioDone),'base64'));
if(errors.length||!used.length||!lines&&name==='dinner')throw Error(JSON.stringify({errors,used,lines}));
fs.writeFileSync(path.join(tmp,'frames.json'),JSON.stringify({start,end,frames}));
fs.writeFileSync(out+'/'+name+'-capture.json',JSON.stringify({start,end,clips:used,beats,voices:lines,errors},null,2));
fs.writeFileSync(out+'/'+name+'-work.txt',tmp);
console.log(name,Math.round(end-start),frames.length,used.length,lines,tmp);
}finally{await browser.close()}
