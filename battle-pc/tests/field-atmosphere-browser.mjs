import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4486';
const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const page = await browser.newPage({viewport:{width:1280,height:760}});
  const errors = [];
  page.on('pageerror', e=>errors.push(e.message));
  await page.addInitScript(()=>{
    window.heard=[];
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args) {
      window.heard.push([this.buffer?.duration,this.playbackRate.value]);
      return start.apply(this,args);
    };
  });
  const url=base+'/campaign-battle.html?story=ep05&art=floating-honey-pass';
  const units=()=>page.locator('.piece[data-unit]').evaluateAll(nodes=>nodes.map(n=>[n.dataset.unit,n.style.left,n.style.top]));
  await page.goto(url);
  await page.waitForSelector('.piece.boss');
  const before=await units();
  for(const reduced of [false,true]) {
    await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
    await page.goto(url+'&demo=atmosphere');
    const start=page.locator('.phase-demo-start');
    await start.waitFor();
    const storage=await page.evaluate(()=>{
      const board=document.querySelector('#board');
      window.scenes=[];
      window.soil=false;
      new MutationObserver(()=>{
        window.scenes.push([board.dataset.air,board.hasAttribute('data-peril')]);
      }).observe(board,{attributes:true,attributeFilter:['data-air','data-peril']});
      new MutationObserver(records=>{
        if(records.some(r=>[...r.addedNodes].some(n=>n.classList?.contains('battle-dust'))))window.soil=true;
      }).observe(board,{childList:true,subtree:true});
      return {...localStorage};
    });
    assert.equal(await page.locator('.field-weather').isHidden(),reduced);
    await start.click();
    await page.locator('footer:not([inert]) .card').first().waitFor({timeout:60000});
    const state=await page.evaluate(()=>({scenes,soil,heard,storage:{...localStorage}}));
    const sequence=state.scenes.map(([scene,peril])=>scene+(peril?'!':''));
    assert.match(sequence.join(' '),/melee .*melee! .*melee .*boss .*victory .*calm/);
    assert.equal(state.soil,!reduced);
    assert.equal(await page.locator('.battle-dust, [data-peril]').count(),0);
    const calls=state.heard.filter(([length])=>Math.abs(length-2.1)<.002);
    assert.ok(calls.some(([,rate])=>rate===1) && calls.some(([,rate])=>Math.abs(rate-.91)<.001));
    assert.ok(state.heard.some(([length,rate])=>Math.abs(length-13.36)<.002 && Math.abs(rate-.74)<.001));
    assert.deepEqual(await units(),before);
    assert.deepEqual(state.storage,storage);
    assert.deepEqual(errors,[]);
    console.log(reduced?'reduced':'normal',sequence.join(' → '),'audio and restore OK');
  }
} finally {await browser.close()}
