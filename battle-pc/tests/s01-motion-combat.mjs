import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const out=process.env.S01_EVIDENCE_DIR||'evidence/s01-motion-v1';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1672,height:941}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const state=()=>page.evaluate(()=>window.s01Debug.snapshot());
const idle=()=>page.waitForFunction(()=>window.s01Debug&&!window.s01Debug.snapshot().busy);
async function tile(x,y){const s=await state(),p=s.map.find(t=>t.x===x&&t.y===y).screen;await page.mouse.click(p.x,p.y)}
try{
 await page.goto('http://127.0.0.1:4191/stage01.html?debug=1');await idle();
 await page.click('[data-unit="mina"]');await tile(3,6);
 await page.waitForFunction(()=>window.s01Debug.snapshot().busy);
 assert.ok(await page.locator('#attack').isDisabled());await page.click('[data-unit="fiona"]');assert.equal((await state()).selected,'mina');await idle();
 await page.click('#cancel');await idle();assert.deepEqual((await state()).motion.find(p=>p.id==='mina').pos,{x:3,y:9});
 await page.click('[data-unit="mina"]');await tile(3,6);await idle();await page.click('#attack');await tile(4,5);
 const before=(await state()).units.find(u=>u.id==='w1').hp;
 await page.click('#execute');await page.waitForFunction(()=>window.s01Debug.snapshot().motion.some(p=>p.id==='mina'&&p.frame===9));
 assert.equal((await state()).units.find(u=>u.id==='w1').hp,before);
 assert.ok(await page.locator('#wait').isDisabled());await tile(4,5);await idle();
 const after=await state();assert.equal(after.units.find(u=>u.id==='w1').hp,before-9);assert.ok(after.units.find(u=>u.id==='mina').acted);assert.equal(after.pendingMove,null);assert.deepEqual(errors,[]);
 await page.screenshot({path:`${out}/combat-after-impact.png`});
 fs.writeFileSync(`${out}/combat-timing.json`,JSON.stringify({windupHP:before,afterHP:before-9,oneAction:true,rollback:true,inputLocked:true,errors},null,2));
 console.log('Real battle: movement rollback, input lock, delayed HP, exactly one action passed');
}finally{await browser.close()}
