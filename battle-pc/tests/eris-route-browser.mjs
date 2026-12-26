// Local smoke test. Run from battle-pc with ADV_URL pointing to the dev or preview server.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const base=process.env.ADV_URL??'http://127.0.0.1:4328';
const read=file=>JSON.parse(readFileSync('src/adv/'+file+'.json','utf8'));
const first=read('eris-01'),route=read('eris-route');
const lines=[...first.beats,...route.beats];
const er6=lines.filter(row=>row.id.startsWith('ER6-'));
for(let n=92;n<=138;n++){
  const id='ER6-'+String(n).padStart(3,'0');
  const row=er6.find(x=>x.id===id);
  const image=n<100?120:n<110?124:n<112?110:n<115?112:n<137?115:n===137?136:138;
  assert.equal(row.image,'ER6-'+image,id);
  assert.equal(row.video,n>=116&&n<=136?'ER6-116-movie':undefined,id);
}
assert.equal(new Set(lines.map(b=>b.id)).size,429);
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
const page=await browser.newPage({viewport:{width:1280,height:720}});
page.setDefaultTimeout(30000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
const at=id=>page.waitForSelector('[data-beat="'+id+'"]');
const root=page.locator('.spatial-root');
const button=id=>page.locator('[data-spatial='+id+']');
const advance=()=>root.evaluate(e=>e.click());
const waitForVideo=()=>page.waitForFunction(()=>document.querySelector('video.playing')?.currentTime>.25);
try{
  await page.goto(base+'/chapter02.html');
  assert.equal(await page.locator('#eris-entry').isVisible(),false);
  await page.evaluate(()=>localStorage.setItem('ginka.ep02.v1',JSON.stringify({mode:'clear',scene:6})));
  await page.reload();
  await page.click('#eris-entry');
  await page.waitForSelector('[data-slot=S04]');
  await page.fill('#name','ユキ');
  await page.click('#all');
  let voices=0,named=0;
  for(const line of lines){
    const {id}=line;
    await at(id);
    if(id.endsWith('-001'))console.log(id);
    if(id==='ER2-018'){
      await button('pause').click();
      await page.reload();
      await page.click('#resume');
      await at(id);
      await button('back').click();
      await at('ER2-017');
      await advance();
      await at(id);
      await page.waitForFunction(()=>document.querySelector('.spatial-bgm').currentTime>0);
    }
    if(id==='ER4-023k'){
      await page.waitForSelector('[data-layer=poseER4-023k2]:visible');
      await at(id);
    }
    if(line.video && (id==='ER6-116'||id==='ER6-144')){
      await waitForVideo();
      const movie=await root.locator('video.playing').evaluate(v=>({src:decodeURIComponent(v.currentSrc),loop:v.loop,muted:v.muted}));
      if(id==='ER6-116'&&await page.evaluate(()=>window.MediaSource?.isTypeSupported('video/mp4; codecs="avc1.64003e"'))){
        assert.ok(movie.src.startsWith('blob:'),id);
      }else if(!process.env.ERIS_HASHED)assert.ok(movie.src.endsWith(route.assets[line.video].path),id);
      assert.equal(movie.loop,id==='ER6-116');
      assert.ok(movie.muted);
    }
    if(id==='ER6-116'){
      await page.evaluate(()=>{window.footage=document.querySelector('video.playing')});
    }
    if(line.video==='ER6-116-movie')assert.ok(await page.evaluate(()=>window.footage===document.querySelector('video.playing')&&!window.footage.paused),id);
    if(id==='ER6-137')await page.waitForSelector('video.playing',{state:'detached'});
    if(id==='ER6-144'){
      await page.waitForSelector('.spatial-shot',{state:'detached'});
    }
    if(id==='ER7-001')assert.equal(await page.locator('.story-current').getAttribute('data-chapter'),'第七章');
    await page.waitForFunction(()=>{
      const bg=document.querySelector('.spatial-background');
      return bg?.complete&&bg.naturalWidth>0;
    });
    const actual=await root.evaluate(e=>({
      image:decodeURIComponent(e.querySelector('.spatial-background').src),
      layer:e.querySelector('[data-layer]:not([hidden])')?.dataset.layer,
      voice:!!e.querySelector('.spatial-voice'),
      state:e.dataset.voiceState,
      fade:e.querySelector('.spatial-fade').style.opacity,
    }));
    if(line.image && !process.env.ERIS_HASHED)assert.ok(actual.image.endsWith(route.assets[line.image].path),id);
    if(line.pose)assert.equal(actual.layer,'pose'+line.pose,id);
    if(!line.pose&&!line.visual&&!line.second)assert.equal(actual.layer,undefined,id);
    if(['ER1-037','ER3-035','ER5-039'].includes(id))assert.equal(actual.fade,'1');
    assert.equal(actual.voice,!!line.voice,id);
    assert.notEqual(actual.state,'failed',id);
    if(line.voice)voices++;
    if(line.text.includes('【プレイヤー名】')){
      await button('log').click();
      assert.ok((await page.locator('.spatial-log p').last().innerText()).includes('ユキ'),id);
      await button('log-close').click();
      named++;
    }
    if(id==='ER6-145'||id==='ER4-023k')continue;
    await advance();
  }
  await page.waitForSelector('#garden:visible');
  assert.equal(await page.locator('#entries i:text("読了")').count(),6);
  assert.equal(voices,135);
  assert.equal(named,11);
  assert.equal(await page.locator('#resume').isVisible(),false);
  assert.equal(await page.evaluate(()=>localStorage.getItem('ginka.ep02.v1')),JSON.stringify({mode:'clear',scene:6}));
  assert.deepEqual(errors,[]);
  console.log('429 beats / 135 voice cues / slots / resume / name / silent cuts / movies / dawn OK');
} catch(e){
  console.error(await root.getAttribute('data-beat',{timeout:1000}).catch(()=>null),errors.slice(0,4));
  throw e;
} finally {await browser.close()}
