import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=process.env.SLG_BASE??'http://127.0.0.1:4486';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const page=await browser.newPage({viewport:{width:1280,height:760}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const open=async story=>{
    await page.goto(base+'/campaign-battle.html?story='+story);
    await page.locator('#cards .card').first().waitFor();
  };
  const ready=()=>page.locator('footer:not([inert]) .card').first().waitFor();
  await open('ep03&demo=guard');
  await page.click('.phase-demo-start');
  await page.locator('[data-hero="elis"] [data-response="guarded"][data-facing="front-left"]').waitFor();
  await ready();
  assert.equal(await page.locator('.ally-response').count(),0);
  await open('ep03&demo=rescue');
  await page.locator('#commands button.active').filter({hasText:'回復'}).click();
  await page.locator('[data-hero="lilia"] [data-response="thanks"]').waitFor();
  await ready();
  assert.equal(await page.locator('.ally-response').count(),0);

  await open('ep05&demo=call&hero=serena');
  await page.click('.phase-demo-start');
  await page.locator('[data-hero="rosa"] [data-response="loss"]').waitFor();
  assert.equal(await page.locator('.field-exchange b').innerText(),'ローザ');
  assert.equal(await page.locator('.field-exchange p').innerText(),'セレナっ！');
  await ready();
  assert.equal(await page.locator('.ally-response,.calling').count(),0);

  // Use a fixed formation to check all six sheets independent of hit rolls.
  await open('ep05&art=floating-honey-pass');
  const test=async()=>page.evaluate(async()=>{
    const {AllyReactions}=await import('/src/campaign/allyReactions.ts');
    const board=document.querySelector('.board-world'), cards=document.querySelector('#cards');
    const heroes=[...board.querySelectorAll('.piece.player[data-hero]')];
    const snapshot=()=>heroes.map(n=>[n.style.left,n.style.top,n.querySelector('.map-figure').dataset.facing,
      n.querySelector('.map-hp').textContent,cards.querySelector('[data-uid="'+n.dataset.unit+'"] img.portrait').src]);
    const before=snapshot(), shots=new AllyReactions(board,cards);
    const actors=()=>[...board.querySelectorAll('.ally-response')].map(el=>el.parentNode.dataset.hero);
    const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const unit=id=>heroes.find(n=>n.dataset.hero===id);
    for(const n of heroes)shots.respond(n,board.querySelector('.piece.enemy'),'concern');
    await pause(200);
    const cast=actors();
    shots.clear();
    shots.nearby(unit('serena'),'concern',board.querySelector('.piece.enemy'));
    await pause(240);
    const nearby=actors();
    shots.clear();
    shots.nearby(unit('lilia'),'cheer');
    await pause(150);
    const cheer=actors();
    shots.respond(unit('rosa'),unit('serena'),'loss');
    await pause(40);
    const loss=board.querySelector('[data-response="loss"]')?.parentNode.dataset.hero;
    shots.clear();
    return {cast,nearby,cheer,loss,remaining:actors(),before,after:snapshot()};
  });
  const result=await test();
  assert.deepEqual(result.cast.sort(),['elis','fiona','lilia','mina','rosa','serena']);
  assert.equal(result.nearby.length,2);
  assert.ok(result.nearby.includes('rosa'));
  assert.deepEqual(result.cheer,['mina']);
  assert.equal(result.loss,'rosa');
  assert.deepEqual(result.remaining,[]);
  assert.deepEqual(result.before,result.after);
  await page.emulateMedia({reducedMotion:'reduce'});
  const reduced=await test();
  assert.deepEqual([...reduced.cast,...reduced.nearby,...reduced.cheer],[]);
  assert.equal(reduced.loss,undefined);
  assert.deepEqual(reduced.before,reduced.after);
  assert.deepEqual(errors,[]);
  console.log('Guard, rescue, six ally poses, partner responses, cleanup and reduced motion OK');
} finally {await browser.close()}
