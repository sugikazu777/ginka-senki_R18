import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const out=process.env.S01_EVIDENCE_DIR||'evidence/s01-art-v16';fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu']});
const p=await b.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
const results=[];
try{
 await p.goto('http://127.0.0.1:4191/stage01.html?debug=1');await p.waitForFunction(()=>window.s01Debug);
 for(const [width,height] of [[1672,941],[1280,720],[1920,1080]]){
  await p.setViewportSize({width,height});await p.waitForTimeout(150);
  const layout=await p.evaluate(()=>{
   const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}};
   const commands=[...document.querySelectorAll('#commands button')].map(e=>({id:e.id,...rect(e),icon:!!e.querySelector('i'),text:e.textContent.trim()}));
   const headers=['.title small','.title h1','.phase h2','#remaining'].map(selector=>{const e=document.querySelector(selector);return {selector,child:rect(e),parent:rect(e.parentElement)}});
   return {commands,headers,notice:rect(document.querySelector('#notice'))};
  });
  for(const c of layout.commands){assert.ok(c.height>=40,`${c.id} touch height`);assert.ok(Math.abs(c.height-layout.commands[0].height)<.1);assert.ok(c.right<=width&&c.bottom<=height);assert.ok(c.icon)}
  for(let i=1;i<layout.commands.length;i++)assert.ok(layout.commands[i].y>=layout.commands[i-1].bottom);
  assert.equal(layout.commands[4].text,'⚑フェーズ終了');
  for(const {selector,child:c,parent:a} of layout.headers){assert.ok(c.x>=a.x&&c.right<=a.right,selector+' horizontal overflow');assert.ok(c.y>=a.y&&c.bottom<=a.bottom,selector+' vertical overflow')}
  assert.ok(layout.notice.right<=layout.commands[0].x,'notice does not cover commands');
  await p.screenshot({path:`${out}/initial-${width}.png`});results.push({width,height,...layout});
 }
 assert.deepEqual(errors,[]);fs.writeFileSync(`${out}/layout-results.json`,JSON.stringify({results,errors},null,2));console.log('3 viewport sizes: equal commands >=40px, icons present, headers contained, no overlaps/errors');
}finally{await b.close()}
