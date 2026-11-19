import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const b=await chromium.launch({args:['--enable-gpu','--use-angle=d3d11']});
const base='http://127.0.0.1:4192', key='ginka.ep01.v1',checks=[];
try{
 const p=await b.newPage({viewport:{width:1672,height:941}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base+'/chapter01.html');await p.click('#episode-begin');
 await p.waitForSelector('[data-beat=s01-01]');await p.click('[data-spatial=instant]');await p.locator('.spatial-dialogue').click();
 await p.waitForSelector('[data-beat=s01-02]');await p.reload();await p.click('#episode-resume');await p.waitForSelector('[data-beat=s01-02]');checks.push('ADV line restored after reload');
 await p.click('[data-spatial=log]');assert.match(await p.locator('.spatial-log').innerText(),/おはよう/);await p.click('[data-spatial=log-close]');checks.push('backlog restored');
 await p.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key));Object.assign(s,{scene:7,line:0,minaMet:true,minaTemporaryAlly:true});localStorage.setItem(key,JSON.stringify(s))},key);
 await p.goto(base+'/stage01.html?story=ep01&debug=1');await p.waitForFunction(()=>window.s01Debug);
 await p.click('[data-unit=mina]');let s=await p.evaluate(()=>s01Debug.snapshot());const u=s.units.find(u=>u.id==='mina');const tile=s.map.find(t=>Math.abs(u.x-t.x)+Math.abs(u.y-t.y)===1&&s.reachable.includes(t.x+','+t.y)&&!s.units.some(v=>v.x===t.x&&v.y===t.y));
 await p.mouse.click(tile.screen.x,tile.screen.y);await p.waitForFunction(()=>!s01Debug.snapshot().busy&&s01Debug.snapshot().pendingMove);
 const before=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).battle,key);await p.reload();await p.waitForFunction(()=>window.s01Debug);s=await p.evaluate(()=>s01Debug.snapshot());assert.equal(s.selected,'mina');assert.deepEqual(s.pendingMove,before.pendingMove);assert.equal(s.units.find(u=>u.id==='mina').x,tile.x);checks.push('battle position, pending move, selection and growth restored');
 // Put the captain in ordinary lethal range. The enemy phase must resolve defeat by normal combat.
 await p.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key)),b=s.battle,l=b.units.find(u=>u.id==='lilia'),w=b.units.find(u=>u.id==='w1');l.hp=1;Object.assign(b.units.find(u=>u.id==='mina'),{x:0,y:11});Object.assign(w,{x:l.x,y:l.y-1});b.pendingMove=null;b.selectedUnitId=null;b.activeCommand=null;localStorage.setItem(key,JSON.stringify(s))},key);
 await p.reload();await p.waitForFunction(()=>window.s01Debug);await p.click('#end');await p.click('#confirm-yes');await p.waitForSelector('#result[open]',{timeout:15000}).catch(async e=>{console.log('combat',await p.evaluate(()=>{const s=s01Debug.snapshot();return [s.phase,s.busy,s.units.map(u=>[u.id,u.hp,u.x,u.y]),document.querySelector('dialog[open]')?.id]}),errors);throw e});assert.equal(await p.locator('#return').isVisible(),false);let saved=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);assert.equal(saved.result,'defeat');assert.equal(saved.eastFarmWolvesRepelled,false);checks.push('combat defeat blocks post-battle story');
 await p.click('#retry');s=await p.evaluate(()=>s01Debug.snapshot());assert.equal(s.phase,'ally');assert.equal(s.round,1);assert.equal(s.units.length,5);assert.equal(s.units[0].hp,32);checks.push('retry restores two allies and three wolves');
 await p.goto(base+'/stage01.html?debug=1');await p.waitForFunction(()=>window.s01Debug);assert.equal((await p.evaluate(()=>s01Debug.snapshot())).units.length,12);checks.push('original stage still has six allies and six enemies');
 for(const [btn,beat] of [['spatial-v4-begin','morning'],['dinner-begin','homecoming']]){await p.goto(base+'/chapter01.html');await p.click('#'+btn);await p.waitForSelector('[data-beat='+beat+']');checks.push(btn+' available')}
 await p.goto(base+'/chapter01.html');await p.click('#episode-begin');await p.waitForSelector('[data-beat=s01-01]');saved=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);assert.ok(!saved.minaMet&&!saved.result&&!saved.battle);checks.push('replay starts before meeting');
 assert.deepEqual(errors,[]);fs.writeFileSync('evidence/ep01/restore.json',JSON.stringify({checks,errors},null,2));console.log('PASS',checks);
}finally{await b.close()}
