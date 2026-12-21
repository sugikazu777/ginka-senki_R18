import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4219';
const bridge = base + '/campaign-battle.html?story=ep03&art=floating-bridge&detail=windows-hd';
const browser = await chromium.launch({ channel:'chrome', args:['--mute-audio'] });
try {
  for (const [mode, hero, option] of [
    ['sword','lilia','trial'], ['bow','mina','trial'], ['heal','elis','trial'],
    ['sword','lilia','reduced'], ['sword','lilia','normal'], ['meteor','mina','trial'],
  ]) {
    const page = await browser.newPage({viewport:{width:1280,height:760},
      reducedMotion:option==='reduced'?'reduce':'no-preference'});
    const errors=[];
    page.setDefaultTimeout(14000);
    page.on('pageerror', e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.strips=[];
      window.cards=[];
      new MutationObserver(records=>{
        for (const m of records) for (const n of m.addedNodes) {
          if (n.classList?.contains('portrait-cut')) {
            window.strips.push(n.dataset.character);
          }
          if (n.classList?.contains('portrait-flare')) window.cards.push(m.target.closest('.card')?.dataset.uid);
        }
      }).observe(document,{childList:true,subtree:true});
    });
    await page.goto(bridge+'&demo='+mode+(option==='normal'?'':'&portraits=trial'));
    if (mode==='meteor') {
      await page.getByRole('button',{name:'発動する'}).click();
      await page.locator('.meteor-cut.playing').waitFor();
      await page.getByRole('button',{name:'演出をスキップ'}).click();
      await page.getByRole('button',{name:'その場で終える'}).waitFor();
    } else {
      const button=page.locator('#commands button.active').filter({hasText:mode==='heal'?'回復':'攻撃'});
      await button.click();
      const actor=hero==='elis'?'eris':hero;
      await page.locator('.piece[data-unit="'+actor+'"].acted').waitFor();
    }
    await page.waitForTimeout(800);
    const {strips,cards}=await page.evaluate(()=>({strips:window.strips,cards:window.cards}));
    console.log(mode,option,strips,cards);
    assert.deepEqual(errors,[]);
    const active=option==='trial' && mode!=='meteor';
    assert.deepEqual(strips,active?[hero]:[]);
    if (active) assert.ok(cards.includes(hero==='elis'?'eris':hero));
    else assert.deepEqual(cards,[]);
    assert.equal(await page.locator('.portrait-cut,.portrait-flare').count(),0);
    await page.close();
  }
} finally {
  await browser.close();
}
