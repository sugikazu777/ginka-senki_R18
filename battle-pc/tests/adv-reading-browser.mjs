// Run against a local Vite server with ADV_URL=http://127.0.0.1:4328
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const base=process.env.ADV_URL??'http://127.0.0.1:4328';
const out=process.env.ADV_OUT??'evidence/adv-reading';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
const page=await browser.newPage({viewport:{width:1280,height:720}});
const errors=[];
page.setDefaultTimeout(9000);
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
const root=page.locator('.spatial-root.reading-ui');
const btn=id=>root.locator('[data-spatial='+id+']');
const at=id=>page.waitForSelector('.reading-ui[data-beat="'+id+'"]');
const snap=id=>page.screenshot({path:out+'/'+id+'.png'});
const go=async(path,id='#episode-begin')=>{
  await page.goto(base+'/'+path);
  await page.locator(id).click();
  await page.waitForSelector('.reading-ui[data-beat]');
  assert.equal(await page.locator('.spatial-root').count(),1);
  assert.equal(await root.locator('.reading-frame').count(),1);
};
const advance=async(n=1)=>root.evaluate((e,n)=>{for(let i=0;i<n;i++)e.click()},n);
const layout=async()=>{
  const result=await root.evaluate(e=>{
    const bar=e.querySelector('nav'), line=e.querySelector('.story-current');
    const {top,bottom}=bar.getBoundingClientRect();
    const bg=getComputedStyle(e.querySelector('.reading-frame'),'::before').backgroundImage;
    return [bottom<=innerHeight,bar.scrollWidth<=bar.clientWidth+1,line.getBoundingClientRect().bottom<=top+1,
      getComputedStyle(line).borderTopWidth,bg.includes('0.65')||bg.includes('0.651')];
  });
  assert.deepEqual(result,[true,true,true,'0px',true]);
};
try{
  await go('chapter01.html');
  await at('road2-1');
  await snap('chapter-title');
  await advance(2);
  await at('road2-3');
  await layout();
  await page.reload();
  await page.locator('#episode-resume').click();
  await at('road2-3');
  await btn('back').click();
  await at('road2-2');
  await btn('log').click();
  await root.locator('.spatial-log').waitFor();
  await page.keyboard.press('Escape');
  await page.keyboard.press('h');
  assert.equal(await root.locator('.reading-frame').isVisible(),false);
  await page.keyboard.press('h');
  await layout();
  await btn('auto').click();
  assert.equal(await btn('auto').getAttribute('aria-pressed'),'true');
  await btn('auto').click();
  await btn('volume').click();
  assert.equal(await root.locator('dialog[open] input').count(),4);
  await page.getByRole('slider',{name:'セリフ'}).fill('50');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.reading-ui[data-paused=false]');
  await at('road2-2');
  console.log('EP01 resume, back, log, artwork, auto, volume OK');
  await go('chapter01.html?preview=post-road');
  await advance(4);await at('post2-5');
  await page.waitForTimeout(700);
  await snap('ep01');
  for(const [width,height] of [[1280,720],[844,390],[390,844],[1920,1080]]){
    await page.setViewportSize({width,height});await layout();
  }
  await page.setViewportSize({width:1280,height:720});
  for(const name of ['light','private']){
    await go('chapter01.html?preview=lilia-'+name);
    await root.evaluate(e=>{for(let i=0;i<50&&e.isConnected&&!e.querySelector('dialog[open]');i++)e.click()});
    await root.locator('dialog[open]').waitFor();
    const before=await root.getAttribute('data-beat');
    await root.locator('dialog[open] button:enabled').first().click();
    assert.notEqual(await root.getAttribute('data-beat'),before);
  }
  console.log('EP01 post-road responsive layout, both Lilia choices OK');
  await go('chapter02.html','#begin');
  await at('S01-001');await advance(2);await at('S01-003');
  await page.waitForTimeout(1250);
  await layout();await snap('ep02');
  await btn('listen').click();
  await at('S01-003');
  assert.equal(await root.locator('audio.spatial-voice').count(),1);
  console.log('EP02 voice replay OK');
  const source=JSON.parse(readFileSync('src/adv/eris-01.json','utf8'));
  await go('chapter01.html?preview=eris-01');
  for(const [i,b] of source.beats.entries()){
    if(i)await advance();
    await at(b.id);
    if(b.voice||b.se)assert.ok(await btn('listen').isEnabled());
    if(b.visual>=19)assert.equal(await root.locator('[data-layer]:visible').getAttribute('data-layer'),'pose'+b.visual);
    if(i===7||i===24){
      await btn('listen').click();await page.waitForTimeout(700);
      await at(b.id);await layout();await snap(b.id);
    }
  }
  await page.locator('#episode-begin').waitFor();
  assert.equal(await root.count(),0);
  assert.deepEqual(errors,[]);
  console.log('ER1 all 37 lines, replay and return OK');
} catch(e){await snap('failure');console.error(await root.getAttribute('data-beat').catch(()=>null),errors);throw e}
finally{await browser.close()}
