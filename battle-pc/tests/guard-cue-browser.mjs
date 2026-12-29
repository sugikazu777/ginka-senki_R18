// Run against the local Vite server. The bridge demo uses a real enemy phase.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=process.env.SLG_BASE??'http://127.0.0.1:4485';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const page=await browser.newPage({viewport:{width:1280,height:760}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(18000);
  for(const [reduced,close] of [[false,false],[false,true],[true,false]]){
    await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
    await page.goto(base+'/campaign-battle.html?story=ep03&demo=guard'+(reduced?'':'&growth=1')+(close?'&close':''));
    const start=page.locator('.phase-demo-start');
    await start.waitFor();
    await page.evaluate(()=>{
      const seen=window.guardSeen=new Set();
      const guard=document.querySelector('.piece[data-hero=fiona]');
      const ward=document.querySelector('.piece[data-hero=elis]');
      window.guardTiles=[guard.style.left,guard.style.top,ward.style.left,ward.style.top];
      const order=window.guardOrder=[];
      const record=key=>{if(order.at(-1)!==key)order.push(key);};
      const watch=()=>{
        const pick=s=>document.querySelector(s);
        const line=pick('.field-exchange');
        const growth=pick('.levelup-name');
        const notice=pick('#notice').textContent;
        const damage='フィオナがエリスをかばった ／ 黒狼 1 → フィオナ 大盾 1ダメージ';
        if(notice.startsWith(damage)){
          if(!pick('#round').textContent.includes('敵フェーズ'))seen.add('late log');
          if(notice===damage && pick('.guard-hit'))seen.add('damage log');
          if(notice===damage+' ／ フィオナ EXP +1' && line && !growth)seen.add('exp log');
        }
        if(line)record(line.dataset.speaker);
        if(growth)record('level '+growth.textContent);
        if(line&&growth)seen.add('overlap');
        if((line||growth)&&!pick('#round').textContent.includes('敵フェーズ'))seen.add('late');
        if(pick('.phase-banner[data-side="ally"]'))record('handoff');
        if(pick('.piece[data-unit="eris"] .wolf-sight'))seen.add('original target');
        if(pick('.piece[data-unit="fiona"] .wolf-sight'))seen.add('wrong target');
        if(pick('.guard-cue[data-guard="fiona"][data-ward="eris"] .guard-crest'))seen.add('shield');
        if(pick('.guard-hit'))seen.add('impact');
        if(pick('.guard-hit.shield-raised')){
          const f=pick('.piece.intercepting'), e=pick('.guarded-now');
          const wolf=pick('.piece.enemy');
          const middle=node=>{
            const rect=node.getBoundingClientRect();
            return rect.left+rect.width/2;
          };
          const brace=f?.querySelector('.answer-pose.brace');
          if(brace && middle(e)<middle(f) && middle(f)<middle(wolf)
            && parseFloat(f.style.getPropertyValue('--step-x'))>65
            && parseFloat(e.style.getPropertyValue('--give-way'))<0) seen.add('interposed');
        }
        if(pick('.guard-caption')?.textContent.includes('フィオナがエリスをかばった'))seen.add('caption');
        const hp=pick('.piece[data-unit="fiona"] .map-hp')?.textContent;
        if(hp==='25/26')seen.add('absorbed');
        if(hp==='25/27')seen.add('early growth');
        if(hp==='26/27' && !growth && pick('#round').textContent.includes('敵フェーズ'))seen.add('grown');
      };
      new MutationObserver(watch).observe(document.querySelector('#field'),{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
    });
    await start.click();
    await page.locator('footer:not([inert]) .card').first().waitFor();
    const order=await page.evaluate(()=>window.guardOrder);
    assert.deepEqual(order,reduced?['fiona','eris']:['fiona','eris','level フィオナ','handoff']);
    assert.equal(await page.locator('.field-exchange,.levelup').count(),0);
    // Eris restores the missing HP at the beginning of the ally phase.
    if(!reduced)assert.equal(await page.locator('.piece[data-unit="fiona"] .map-hp').innerText(),'27/27');
    const seen=await page.evaluate(()=>Array.from(window.guardSeen).sort());
    assert.deepEqual(seen,reduced?['absorbed','exp log']:['absorbed','caption','damage log','exp log','grown','impact','interposed','original target','shield']);
    assert.ok(await page.evaluate(()=>{
      const positions=['fiona','elis'].flatMap(id=>{
        const node=document.querySelector('.piece[data-hero="'+id+'"]');
        return [node.style.left,node.style.top];
      });
      return positions.every((value,i)=>value===window.guardTiles[i]);
    }));
    assert.doesNotMatch(await page.locator('#notice').innerText(),/かばった|ダメージ|EXP/);
    assert.match(await page.locator('.piece[data-unit="eris"] .map-hp').innerText(),/4\/19/);
    assert.equal(await page.locator('.guard-caption,.guard-cue,.guarded-now,.intercepting,.wolf-sight,[style*="--step-x"],[style*="--give-way"]').count(),0);
  }
  assert.deepEqual(errors,[]);
  console.log('Guard, live damage and EXP log, dialogue, defensive growth before handoff, reduced motion and cleanup OK');
} finally {await browser.close()}
