import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=process.env.SLG_BASE??'http://127.0.0.1:4486';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const page=await browser.newPage({viewport:{width:1366,height:792}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(14000);
  const open=async mode=>{
    await page.goto(base+'/campaign-battle.html?story=ep03&demo='+mode+'&relief');
    await page.waitForLoadState('networkidle');
  };
  for(const [mode,witness,before,after] of [['rescue','mina','5/27','27/27'],['evade','fiona','6/27','6/27']]){
    await open(mode);
    await page.evaluate(()=>{
      window.reactions=[];
      const root=document.querySelector('#field');
      new MutationObserver(()=>{
        for(const layer of root.querySelectorAll('[data-response="watch"],[data-response="relief"]')){
          const {hero,unit}=layer.parentNode.dataset;
          const state=layer.dataset.response;
          if(window.reactions.at(-1)?.state===state)continue;
          const face=root.querySelector('#cards [data-uid="'+unit+'"] .portrait').src;
          const hp=root.querySelector('.piece[data-hero="lilia"] .map-hp').textContent;
          window.reactions.push({hero,state,hp,face});
        }
      }).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-response']});
    });
    await page.locator(mode==='rescue'?'#commands button.active':'.phase-demo-start').first().click();
    await page.locator('footer:not([inert]) .card').first().waitFor();
    const shots=await page.evaluate(()=>window.reactions);
    assert.deepEqual(shots.map(({hero,state,hp})=>[hero,state,hp]),[
      [witness,'watch',before],[witness,'relief',after],
    ]);
    assert.ok(shots[0].face.includes(witness+'-worry'));
    assert.ok(shots[1].face.includes(witness+'-relief'));
    assert.equal(await page.locator('.ally-response').count(),0);
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[]);
  }
  // Exercise interrupted exchanges and outcomes that must never show relief.
  await open('rescue');
  for(const reducedMotion of ['no-preference','reduce']){
    await page.emulateMedia({reducedMotion});
    const states=await page.evaluate(async()=>{
      const {AllyReactions}=await import('/src/campaign/allyReactions.ts');
      const world=document.querySelector('.board-world'),cards=document.querySelector('#cards');
      const unit=id=>world.querySelector('.piece[data-hero="'+id+'"]');
      const shots=new AllyReactions(world,cards);
      const faces=()=>[...cards.querySelectorAll('.portrait')].map(img=>img.src);
      const before=faces();
      const patient=unit('lilia'),caster=unit('elis');
      const begin=()=>shots.watch(patient,caster,'rescue');
      const active=()=>world.querySelector('.ally-response')?.dataset.response??'none';
      const weak=begin(),watch=active();
      weak?.('healed'); // still critical
      const weakHeal=active();
      shots.watch(patient,world.querySelector('.piece.enemy'),'threat')?.('hit');
      const hit=active();
      const late=begin();
      shots.clear();
      patient.dataset.condition='well';
      late?.('healed');
      const interrupted=active();
      patient.dataset.condition='critical';
      return [watch,weakHeal,hit,interrupted,JSON.stringify(before)===JSON.stringify(faces())];
    });
    assert.deepEqual(states,[reducedMotion==='reduce'?'none':'watch','none','none','none',true]);
  }
  assert.deepEqual(errors,[]);
  console.log('Relief timing, portraits, hit, insufficient heal, interruption and reduced motion OK');
} finally {await browser.close()}
