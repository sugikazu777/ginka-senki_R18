import {chromium} from '@playwright/test';import fs from 'node:fs';import assert from 'node:assert/strict';
const out='evidence/s01-attack-video-v1';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--use-angle=d3d11','--enable-gpu']});
try{for(const mode of (process.env.ATTACK_MODES||'sprite,video,fallback').split(','))for(const direction of (process.env.ATTACK_DIRS||'right,left').split(',')){
const ctx=await browser.newContext({viewport:{width:1672,height:941},recordVideo:mode==='fallback'?undefined:{dir:`${out}/recordings`,size:{width:1280,height:720}}});const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
if(mode==='fallback')await p.route('**/attack_*.webp',r=>r.abort());
await p.goto(`http://127.0.0.1:4191/stage01.html?debug=1&attack-video=${mode==='sprite'?0:1}`);await p.waitForFunction(()=>window.s01Debug&&!window.s01Debug.snapshot().busy);
const state=()=>p.evaluate(()=>window.s01Debug.snapshot());const idle=()=>p.waitForFunction(()=>!window.s01Debug.snapshot().busy);const tile=async q=>{const s=await state(),t=s.map.find(t=>t.x===q.x&&t.y===q.y);await p.mouse.click(t.screen.x,t.screen.y);};
if(mode==='video')await p.waitForFunction(()=>window.s01Debug.snapshot().attackVideo.ready.length===2);
if(direction==='left'){
 await p.click('[data-panel=settings]');await p.selectOption('#speed','3');await p.click('#close-drawer');await p.click('#end');await p.click('#confirm-yes');
 for(let n=0;n<200;n++){await p.waitForTimeout(150);if(await p.locator('.adv-next').count())await p.locator('.adv-next').click();const s=await state();if(s.round===2&&s.phase==='ally'&&!s.busy)break;}
 await idle();await p.click('[data-panel=settings]');await p.selectOption('#speed','1');await p.click('#close-drawer');
}
await p.click('[data-unit=lilia]');let s=await state();let target,destination;
for(const k of s.reachable){const [x,y]=k.split(',').map(Number);for(const e of s.units.filter(u=>u.team==='enemy'&&u.hp>0&&u.joined))if(Math.abs(e.x-x)+Math.abs(e.y-y)===1&&(((e.x-x)-(e.y-y)<0)===(direction==='left'))){target=e;destination={x,y};break;}if(target)break;}
assert.ok(target,`${direction} reachable enemy`);await tile(destination);await idle();await tile(target);assert.equal((await state()).preview,target.id);
const before=await state();await p.evaluate(()=>{window.attackSamples=[];window.attackTimer=setInterval(()=>{const s=window.s01Debug.snapshot();window.attackSamples.push({at:performance.now(),busy:s.busy,motion:s.motion,video:s.attackVideo,units:s.units.map(({id,hp,acted})=>({id,hp,acted}))});},10)});
await p.click('#execute');await p.waitForTimeout(500);await p.screenshot({path:`${out}/${mode}-${direction}-contact.png`});await idle();await p.waitForTimeout(400);
const after=await state(),samples=await p.evaluate(()=>{clearInterval(window.attackTimer);return window.attackSamples});const hpBefore=before.units.find(u=>u.id===target.id).hp,hpAfter=after.units.find(u=>u.id===target.id).hp;assert.ok(hpAfter<hpBefore);assert.ok(after.units.find(u=>u.id==='lilia').acted);assert.equal(after.attackVideo.active,null);assert.ok(after.motion.find(u=>u.id==='lilia').textureMatches);
if(mode==='video'){assert.ok(samples.some(s=>s.video.active?.direction===direction));assert.ok(samples.filter(s=>s.video.active&&s.video.active.progress<.60).every(s=>s.units.find(u=>u.id===target.id).hp===hpBefore));assert.ok(samples.some(s=>s.video.active?.progress>=.62&&s.units.find(u=>u.id===target.id).hp===hpAfter));}
else assert.ok(samples.every(s=>s.motion.every(m=>m.textureMatches)||s.motion.some(m=>m.id!=='lilia')));
assert.deepEqual(errors,[]);const result={mode,direction,target:target.id,hpBefore,hpAfter,errors,samples,after};fs.writeFileSync(`${out}/${mode}-${direction}.json`,JSON.stringify(result,null,2));const video=p.video();await ctx.close();if(video)await video.saveAs(`${out}/${mode}-${direction}.webm`);console.log(mode,direction,'PASS',hpBefore,'->',hpAfter);
}}finally{await browser.close()}
