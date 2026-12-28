import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=process.env.SLG_BASE??'http://127.0.0.1:4486';
const url=base+'/campaign-battle.html?story=ep05&art=floating-honey-pass&demo=passage';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  for(const reducedMotion of ['no-preference','reduce']){
    const page=await browser.newPage({viewport:{width:1366,height:792},reducedMotion});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    await page.waitForLoadState('networkidle');
    const positions=()=>page.locator('.piece.player').evaluateAll(nodes=>nodes.map(n=>[
      n.dataset.hero,n.style.left,n.style.top,n.style.zIndex,n.style.translate,
      getComputedStyle(n.querySelector('.map-hp')).opacity
    ]));
    const initial=await positions();
    await page.evaluate(()=>{
      window.yields=new Set();
      new MutationObserver(records=>{
        for(const {target:n} of records){
          if(n.matches('.piece.player') && n.style.translate && n.style.getPropertyValue('--passing-hp')==='0')
            window.yields.add(n.dataset.hero);
        }
      }).observe(document.querySelector('.board-world'),{attributes:true,attributeFilter:['style'],subtree:true});
    });
    const check=async ids=>{
      const seen=await page.evaluate(()=>{const ids=[...window.yields];window.yields.clear();return ids});
      assert.deepEqual(seen,reducedMotion==='reduce'?[]:ids);
    };
    await page.locator('.phase-demo-start').click();
    await page.locator('.cell.arrived[data-cell="4,4"]').waitFor();
    await check(['lilia','fiona']);
    assert.equal(await page.locator('[data-hero="elis"] .map-hp').evaluate(e=>getComputedStyle(e).opacity),'1');
    const waiting=rows=>rows.filter(([hero])=>hero!=='elis');
    assert.deepEqual(waiting(await positions()),waiting(initial));
    await page.keyboard.press('Escape');
    await page.locator('.cell.chosen[data-cell="0,4"]').waitFor();
    await check(['fiona','lilia']);
    assert.deepEqual(await positions(),initial);
    assert.deepEqual(errors,[]);
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[]);
    console.log(reducedMotion,'passage, return, HP and position restoration OK');
    await page.close();
  }
} finally {await browser.close()}
