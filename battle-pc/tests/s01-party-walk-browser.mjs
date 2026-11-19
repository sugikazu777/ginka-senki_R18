import {execFileSync} from 'node:child_process';
execFileSync('cmd.exe',['/c','npm run build'],{stdio:'pipe'});
import {chromium} from '@playwright/test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const actor=process.env.WALK_ACTOR||'fiona';const out=process.env.FIONA_GUARD==='2'?'evidence/s01-fiona-lace-walk':process.env.FIONA_GUARD?'evidence/s01-fiona-guard':`evidence/s01-party-walk-v1/${actor}`;fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--use-angle=d3d11','--enable-gpu']});
const reports=[];
try{for(const mode of (process.env.POC_MODES||'sprite,video,fallback').split(',')){
 const context=await browser.newContext({viewport:{width:1280,height:720},recordVideo:mode==='fallback'?undefined:{dir:`${out}/recordings`,size:{width:1280,height:720}}});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 if(mode==='fallback')await page.route('**/walk_*.webm',r=>r.abort());
 await page.goto(`http://127.0.0.1:4192/stage01.html?debug=1&video-poc=1&party-video=1&fiona-guard=${process.env.FIONA_GUARD||'0'}&walk-unit=${actor}&walk-video=${mode==='sprite'?0:1}`);
 await page.waitForFunction(()=>window.s01Debug&&!window.s01Debug.snapshot().busy,null,{timeout:60000});
 if(mode==='video')await page.waitForFunction(()=>window.s01Debug&&window.s01Debug.snapshot().walkVideo.videos.length===8&&window.s01Debug.snapshot().walkVideo.videos.every(v=>v.ready>=2));
 const before=await page.evaluate(()=>window.s01Debug.snapshot());
 await page.evaluate(()=>{window.pocSamples=[];window.pocTimer=setInterval(()=>{const s=window.s01Debug.snapshot();window.pocSamples.push({at:performance.now(),label:document.querySelector('#walk-video-status').textContent,motion:s.motion,video:s.walkVideo,busy:s.busy});},80)});
 await page.click('#walk-video-demo');
 await page.waitForTimeout(700);await page.screenshot({path:`${out}/${mode}-moving.png`});
 await page.waitForFunction(()=>document.querySelector('#walk-video-status').textContent.startsWith('完了'),null,{timeout:240000});
 const after=await page.evaluate(()=>{clearInterval(window.pocTimer);return window.s01Debug.snapshot()});
 const samples=await page.evaluate(()=>window.pocSamples);
 const gameplay=s=>({round:s.round,phase:s.phase,units:s.units.map(({id,x,y,hp,acted})=>({id,x,y,hp,acted})),skillUses:s.skillUses});
 assert.deepEqual(gameplay(after),gameplay(before));assert.equal(after.pendingMove,null);assert.equal(after.walkVideo.active,null);assert.ok(after.walkVideo.videos.every(v=>v.paused));assert.deepEqual(errors,[]);
 const active=[...new Set(samples.map(s=>s.video.active).filter(Boolean))];
 if(mode==='video'){assert.deepEqual(active.sort(),['down','left','right','up']);assert.ok(samples.some(s=>s.motion.some(p=>p.id===actor&&!p.textureMatches)));}
 else assert.ok(samples.every(s=>s.motion.every(p=>p.textureMatches)));
 if(mode==='fallback')assert.equal(after.walkVideo.failed.length,8);
 await page.screenshot({path:`${out}/${mode}-idle.png`});
 const report={mode,active,errors,gameplayPreserved:true,after,samples};reports.push(report);
 fs.writeFileSync(`${out}/${mode}-check.json`,JSON.stringify(report,null,2));
 const recording=page.video();await context.close();if(recording)await recording.saveAs(`${out}/${mode}-game.webm`);
 console.log(mode,'PASS',active);
 }}finally{await browser.close();fs.writeFileSync(`${out}/browser-summary.json`,JSON.stringify(reports.map(({samples,...r})=>r),null,2));}

