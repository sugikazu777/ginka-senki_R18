// Run against Vite with SLG_BASE set to the local preview origin.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const base=process.env.SLG_BASE??'http://127.0.0.1:4486';
const url=base+'/campaign-battle.html?story=ep05&art=floating-honey-pass&demo=victory';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try{
  const page=await browser.newPage({viewport:{width:1280,height:760}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
  page.setDefaultTimeout(16000);
  const start=async (query='')=>{
    await page.goto(url+query);
    await page.locator('.phase-demo-start').click();
    await page.locator('.field-ending').waitFor();
  };
  const finish=async()=>{
    await page.locator('.war-record').waitFor();
    assert.equal(await page.locator('.field-ending,.stand-down,.after-battle,.look-back').count(),0);
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[]);
  };
  await start();
  await page.waitForSelector('.stand-down .victory-motion.playing >> nth=5');
  const sprites=page.locator('.victory-motion.playing > span');
  const poses=()=>sprites.evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).backgroundPosition));
  const before=await poses();
  await page.waitForTimeout(320);
  const after=await poses();
  assert.equal(before.length,6);
  assert.ok(after.every((p,i)=>p!==before[i]));
  await page.locator('.field-ending i:visible').first().waitFor();
  assert.match(await page.innerText('.field-ribbon span'),/ミーナ.*全部/);
  await page.locator('.field-ribbon span').filter({hasText:'リリア'}).waitFor();
  await finish();

  await start('&wounded=1');
  await page.locator('.field-ending.wounded i:visible').first().waitFor();
  assert.equal(await sprites.count(),4);
  assert.equal(await page.locator('[data-hero=rosa] .after-battle').count(),0);
  assert.equal(await page.locator('[data-hero=mina] .turned-ally.playing').count(),1);
  assert.match(await page.innerText('.field-ribbon span'),/エリス.*手当/);
  await page.locator('.field-ending').click();
  await finish();

  await start();
  await page.locator('.field-ending').click();
  await finish();
  await page.waitForTimeout(2600);
  assert.equal(await page.locator('.field-ending,.after-battle,.look-back').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Victory motions, follow-up, wounded and skipped endings OK');
}finally{await browser.close()}
