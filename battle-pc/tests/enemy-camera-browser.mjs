// Observe the first enemy phase in an isolated copy of the six-member battle.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=process.env.SLG_BASE??'http://127.0.0.1:4486';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const page=await browser.newPage({viewport:{width:1280,height:760}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const view=()=>page.evaluate(()=>[
    document.querySelector('.board-world').style.transform,
    document.querySelector('#zoom-reset').textContent,
  ]);
  for(const mode of ['normal','zoomed','manual','reduced']){
    await page.emulateMedia({reducedMotion:mode==='reduced'?'reduce':'no-preference'});
    await page.goto(base+'/campaign-battle.html?story=ep05&art=floating-honey-pass');
    await page.locator('#cards .card').first().waitFor();
    if(mode==='zoomed')for(let i=0;i<6;i++)await page.click('#zoom-in');
    const home=await view();
    await page.evaluate(()=>{
      const world=document.querySelector('.board-world');
      const numbers=document.querySelector('.combat-numbers');
      const matrix=el=>new DOMMatrixReadOnly(getComputedStyle(el).transform);
      const zoom=matrix(world).a;
      const log=window.shots={moving:false,pulse:false,desync:false,zoomed:false,targets:[]};
      const watch=()=>{
        const a=matrix(world),b=matrix(numbers);
        if(Math.abs(a.e-b.e)>1 || Math.abs(a.f-b.f)>1)log.desync=true;
        if(Math.abs(a.a-zoom)>.001)log.zoomed=true;
        if(world.getAnimations().some(animation=>animation.effect.getKeyframes()[0].transform))log.moving=true;
        const actor=world.querySelector('.hunting');
        if(actor && getComputedStyle(actor,'::after').animationName==='hunt-pulse')log.pulse=true;
        requestAnimationFrame(watch);
      };
      watch();
      const shots=new WeakMap();
      new MutationObserver(changes=>{
        for(const change of changes){
          for(const node of change.addedNodes){
            if(node.classList?.contains('wolf-sight'))shots.set(node,world.querySelector('.hunting'));
          }
          for(const node of change.removedNodes){
            const source=shots.get(node);
            if(!source)continue;
            log.targets.push([source,change.target].map(el=>{
            const r=el.getBoundingClientRect();
            return {x:r.left+r.width/2,y:r.bottom};
            }));
          }
        }
      }).observe(world,{subtree:true,childList:true});
    });
    await page.click('#end');
    await page.waitForFunction(()=>document.querySelector('#round').textContent.includes('敵フェーズ'));
    let expected=home;
    if(mode==='manual'){
      await page.locator('.hunting').first().waitFor();
      await page.mouse.move(560,185);
      await page.mouse.down();
      await page.mouse.move(640,240,{steps:5});
      await page.mouse.up();
      await page.mouse.wheel(0,-85);
      await page.waitForFunction(label=>document.querySelector('#zoom-reset').textContent!==label,home[1]);
      expected=await view();
    }
    await page.locator('footer:not([inert]) .card').first().waitFor({timeout:35000});
    assert.deepEqual(await view(),expected);
    const log=await page.evaluate(()=>window.shots);
    assert.equal(log.desync,false);
    if(mode!=='manual')assert.equal(log.zoomed,false);
    if(mode==='normal'||mode==='zoomed'){
      assert.ok(log.moving && log.pulse);
      assert.ok(log.targets.length>=3);
      for(const {x,y} of log.targets.flat())assert.ok(x>=60 && x<=1220 && y>=110 && y<=490,JSON.stringify(log.targets));
    }
    if(mode==='reduced')assert.ok(!log.moving && !log.pulse);
    console.log(mode,home[1],log.targets.length,'shots OK');
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close()}
