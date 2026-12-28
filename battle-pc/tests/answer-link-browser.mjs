import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';

const base=process.env.SLG_BASE??'http://127.0.0.1:4486';
const url=base+'/campaign-battle.html?story=ep05&art=floating-honey-pass&demo=duet&lead=';
const cues=JSON.parse(readFileSync(new URL('../src/campaign/sortieCues.json',import.meta.url)));
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try{
  const page=await browser.newPage({viewport:{width:1366,height:792}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(9000);
  const caption=page.locator('.link-caption');
  const open=async key=>{
    await page.goto(url+key);
    await page.waitForLoadState('networkidle');
    await page.locator('.phase-demo-start').click();
    await caption.waitFor();
    assert.ok(await page.locator('#commands .paired').isEnabled());
    assert.ok(await page.locator('#cancel').isEnabled());
  };
  const clean=async()=>{
    await page.locator('.link-caption,.link-spark,.turned-ally').first().waitFor({state:'detached'});
  };
  for(const [first,second] of [['mina','lilia'],['fiona','eris'],['rosa','serena']]){
    await open(first);
    assert.equal(await caption.innerText(),cues[first].text);
    await page.waitForFunction(text=>document.querySelector('.link-caption')?.textContent===text,cues[second].text);
    const reply=await page.evaluate(()=>{
      const box=document.querySelector('.link-caption'),r=box.getBoundingClientRect();
      const actor=document.querySelector('[data-hero="'+box.dataset.speaker+'"]');
      const a=actor.getBoundingClientRect();
      const pose=actor.querySelector('.turned-ally,.map-figure').getBoundingClientRect();
      return {shift:Math.abs(pose.x+pose.width/2-a.x-a.width/2),above:r.bottom<a.bottom-a.height*1.2};
    });
    assert.ok(reply.shift<7 && reply.above,JSON.stringify(reply));
    await clean();
    assert.equal(await page.locator('.bond-live .thread').count(),1);
  }
  // Reversing the approach must not reverse the speakers.
  await open('mina&reverse');
  assert.equal(await caption.innerText(),cues.mina.text);
  await page.locator('#cancel').click();
  await clean();
  await page.waitForTimeout(2200);
  assert.equal(await caption.count(),0);
  await page.emulateMedia({reducedMotion:'reduce'});
  await open('fiona');
  assert.equal(await page.locator('.link-spark,.turned-ally').count(),0);
  await page.locator('#cancel').click();
  await clean();
  assert.deepEqual(errors,[]);
  console.log('Three duos, speaker order, feet, command availability, rollback and reduced motion OK');
}finally{await browser.close()}
