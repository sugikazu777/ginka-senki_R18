import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const cues=JSON.parse(readFileSync(new URL('../src/campaign/sortieCues.json',import.meta.url),'utf8'));
const url=(process.env.SLG_BASE??'http://127.0.0.1:4485')+'/campaign-battle.html?story=';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try{
  const page=await browser.newPage({viewport:{width:1280,height:760}});
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await page.addInitScript(()=>{
    window.sounds=[];
    const play=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      window.sounds.push(args.slice(1));
      return play.apply(this,args);
    };
  });
  async function open(query){
    await page.goto(url+query);
    await page.waitForFunction(()=>document.querySelectorAll('.piece.enemy').length>0 &&
      document.querySelectorAll('.beast-clip').length===document.querySelectorAll('.piece.enemy').length);
  }
  for(const query of ['ep01&art=floating-valley','ep02&art=floating-hollow','ep03','ep04','ep05']){
    await open(query);
    await page.locator('#cards .card').first().click();
    await page.waitForTimeout(360);
    assert.equal(await page.locator('.entering,.sortie-caption').count(),0);
    assert.equal(await page.locator('#details .eyelids').count(),1);
    console.log(query,'enemy sheets and interrupt OK');
  }
  await open('ep03&demo=sortie');
  const start=()=>page.locator('.phase-demo-start').click();
  await start();
  await page.locator('.sortie-caption').waitFor();
  assert.equal(await page.locator('.entering').count(),0);
  await page.waitForFunction(c=>window.sounds.some(([s,d])=>s===c.start && d===c.duration),cues.bridge);
  await page.locator('#cards .card').first().click();
  await page.waitForTimeout(3250);
  assert.equal(await page.locator('.sortie-caption').count(),0);
  await open('ep03&demo=living');
  assert.equal(await page.locator('[data-unit=lilia]').getAttribute('data-condition'),'critical');
  assert.equal(await page.locator('[data-unit=fiona]').getAttribute('data-condition'),'hurt');
  assert.ok(await page.locator('.local-life.current').count());
  const sample=()=>page.locator('.piece.enemy').evaluateAll(nodes=>nodes.map(n=>{
    const hp=n.querySelector('.map-hp').getBoundingClientRect();
    return {frame:getComputedStyle(n.querySelector('.beast-clip')).backgroundPosition,x:hp.x,y:hp.y};
  }));
  await page.waitForTimeout(300);
  const before=await sample();
  await page.waitForTimeout(450);
  (await sample()).forEach(({frame,x,y},i)=>{
    assert.notEqual(frame,before[i].frame);
    assert.deepEqual([x,y],[before[i].x,before[i].y]);
  });
  await page.locator('[data-cell="7,4"]').click();
  await page.locator('.turned-ally.facing-stance').first().waitFor({state:'attached'});
  await page.waitForFunction(c=>window.sounds.some(([s,d])=>s===c.start && d>3),cues.mina);
  await page.locator('#cancel').click();
  await page.locator('.turned-ally').first().waitFor({state:'detached'});
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.locator('.beast-clip:visible,.local-life:visible').count(),0);
  await page.goto(url+'ep03&demo=sortie');
  await start();
  await page.waitForTimeout(1550);
  assert.equal(await page.locator('.sortie-caption,.beast-clip,.entering').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Sortie, speech, conditions, stable gauges, gesture, reduced motion OK');
}finally{await browser.close()}
