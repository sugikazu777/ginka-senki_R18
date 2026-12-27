// Run against the local Vite server. Rehearsal links never read or write saves.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const base=process.env.SLG_BASE??'http://127.0.0.1:4485';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try{
  const page=await browser.newPage({viewport:{width:1280,height:760}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
  page.setDefaultTimeout(15000);
  const open=async query=>{
    await page.goto(base+'/campaign-battle.html?story='+query+'&demo=encore');
    await page.locator('.phase-demo-start').click();
  };
  const done=async()=>{
    await page.locator('footer:not([inert]) .card').first().waitFor();
    assert.equal(await page.locator('.bridge-pool,.apiary-bee,.pass-leaf,.trail-grass,.hedge-bird,.stand-down,.after-battle,.field-ending,.last-watch').count(),0);
  };
  await open('ep01&art=floating-valley');
  await page.locator('.cart-horse[src*="cart-alert"]').waitFor();
  await page.locator('.hedge-bird').first().waitFor();
  await done();
  await open('ep02&art=floating-hollow');
  await page.locator('.den-lulu[src*="lulu-alert"]').waitFor();
  await done();
  await open('ep04');
  await page.locator('.bridge-mirror').waitFor();
  await page.locator('.apiary-bee').first().waitFor();
  await done();
  await open('ep05');
  await page.locator('.pass-oak').first().waitFor();
  await page.locator('.pass-leaf').first().waitFor();
  await done();
  for(const wounded of [false,true]){
    await open(wounded?'ep03&wounded=1':'ep03');
    await page.locator('.last-watch .trail-grass').first().waitFor();
    await page.locator('.look-back .after-battle').first().waitFor();
    await page.locator('.field-ending i:visible').first().waitFor();
    assert.equal(await page.locator('.field-ending i').count(),wounded?9:29);
    assert.match(await page.innerText('.field-ribbon span'),wounded?/エリス.*手当/:/リリア.*無事/);
    if(wounded)await page.locator('.field-ending').click();
    await done();
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await open('ep03');
  await page.locator('.field-ending').waitFor();
  assert.equal(await page.locator('.field-ending i,.stand-down,.after-battle').count(),0);
  await page.locator('.field-ending').click();
  await done();
  assert.deepEqual(errors,[]);
  console.log('Five fields, turn and victory variations, motion preference and cleanup OK');
}finally{await browser.close()}
