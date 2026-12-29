import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4486';
const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const page = await browser.newPage({viewport:{width:1366,height:792}});
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(20000);
  for (const hero of ['lilia','mina','fiona','rosa','serena','elis','reduce','fallback']) {
    const id = ['reduce','fallback'].includes(hero) ? 'lilia' : hero;
    const kill = ['mina','rosa','serena'].includes(id);
    await page.emulateMedia({reducedMotion: hero === 'reduce' ? 'reduce' : 'no-preference'});
    // Block only the texture, not Vite's ?import&url module.
    if (hero === 'fallback') await page.route('**/follow-through-v1/*.webp',route=>route.abort());
    await page.goto(base+'/campaign-battle.html?story=ep05&art=floating-honey-pass&demo=recovery&hero='+id+(kill?'&finish':''));
    await page.waitForSelector('#commands button.active');
    await page.waitForLoadState('networkidle');
    await page.evaluate(id=>{
      const pieces = [...document.querySelectorAll('.piece')];
      const cells = pieces.map(p=>p.style.left+':'+p.style.top);
      if (new Set(cells).size !== pieces.length) throw new Error('overlap '+id);
      window.track = {frames:[],tail:false};
      const unit = document.querySelector('.piece[data-hero="'+id+'"]');
      new MutationObserver(()=>{
        const figure = unit.querySelector('.map-figure');
        if (figure?.style.backgroundImage.includes('follow-through-v1')) {
          const pos = figure.style.backgroundPosition;
          if (window.track.frames.at(-1)!==pos) window.track.frames.push(pos);
        }
        if (unit.querySelector('.ally-response')?.style.backgroundImage.includes('follow-through-v1')) window.track.tail=true;
      }).observe(unit,{childList:true,attributes:true,subtree:true,attributeFilter:['style']});
    },id);
    await page.locator('#commands button.active').first().click();
    await page.waitForSelector('.piece.acted[data-hero="'+id+'"]');
    const {frames,tail} = await page.evaluate(()=>window.track);
    console.log(hero,frames.length,tail,await page.locator('#notice').innerText());
    if (id === hero) {
      assert.ok(frames.length>=3,hero);
      // Lilia takes a counter before her follow-up defeats the wolf.
      assert.equal(tail,kill || hero === 'lilia',hero);
    } else assert.equal(frames.length,0);
    assert.equal(await page.locator('.piece [style*="follow-through-v1"]').count(),0);
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
