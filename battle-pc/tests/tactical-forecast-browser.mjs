// Run with SLG_BASE set to the local Vite server. Uses only isolated preview saves.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=(process.env.SLG_BASE??'http://127.0.0.1:4486')+'/campaign-battle.html?story=';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  for(const motion of ['no-preference','reduce']) {
    const page=await browser.newPage({viewport:{width:1366,height:792},reducedMotion:motion});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(12000);
    const cell=p=>page.locator('[data-cell="'+p+'"]');
    const dest=cell('4,5'),wolf=page.locator('[data-enemy-cell="6,5"]');
    const count=selector=>page.locator(selector).count();
    const storage=()=>page.evaluate(()=>JSON.stringify(localStorage));
    await page.goto(base+'ep05&art=floating-honey-pass&demo=tactics');
    await page.locator('.card.selected').waitFor();
    const start=await storage();
    assert.ok(await count('.reachable[data-risk]')>3);
    const tiles=page.locator('.reachable:not(.chosen)');
    assert.ok(await tiles.evaluateAll(els=>els.every(e=>getComputedStyle(e,'::after').content==='none'
      && getComputedStyle(e,'::before').backgroundImage===getComputedStyle(els[0],'::before').backgroundImage)));
    assert.equal(await count('.risk-count'),0);
    const focusCount=page.locator('.destination-halo .risk-count');
    await cell('2,4').hover();
    assert.equal(await focusCount.innerText(),'2');
    assert.equal(await count('.cover-arc'),0);
    await dest.hover();
    await page.locator('.guard-sign').waitFor();
    const arcs=await page.locator('.threat-arc').evaluateAll(els=>els.map(e=>e.dataset.source));
    assert.equal(await focusCount.innerText(),String(arcs.length));
    assert.deepEqual(await page.locator('.cell > .risk-count').evaluateAll(els=>
      els.map(e=>[e.parentElement.dataset.cell,e.textContent]).sort()),[['3,5','5'],['4,6','6'],['5,5','7']]);
    assert.equal(arcs.length,new Set(arcs).size);
    assert.ok(arcs.includes('soldier#2'));
    assert.ok((await page.innerText('.plan-note')).includes('敵 '+arcs.length+' 体の攻撃範囲内'));
    assert.equal(await page.locator('.cover-arc').getAttribute('data-source'),'fiona');
    assert.equal(await page.locator('.cover-arc path').nth(2).evaluate(e=>getComputedStyle(e).animationName),
      motion==='reduce'?'none':'aim-current');
    assert.equal(await wolf.locator('.no-counter').innerText(),'反撃なし');
    assert.equal(await wolf.locator('.can-fell').innerText(),'撃破圏');
    await page.mouse.move(5,5);
    assert.equal(await count('.plan-arc,.target-hint.transient,.risk-count'),0);
    await dest.click();
    await page.locator('.cell.arrived').waitFor();
    assert.equal(await count('.cover-arc'),1);
    assert.equal(await count('.threat-arc'),arcs.length);
    assert.equal(await count('[data-risk],.risk-count'),0);
    await wolf.locator('img').first().click();
    await page.locator('.hp-preview').first().waitFor();
    assert.equal(await count('.plan-arc'),0);
    assert.match(await page.innerText('#notice'),/撃破見込み\n反撃なし/);
    await page.keyboard.press('Escape');
    assert.equal(await count('.cover-arc'),1);
    await page.keyboard.press('Escape');
    await cell('2,5').and(page.locator('.chosen')).waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await count('.plan-arc,.target-hint,.cell[data-risk]'),0);
    assert.equal(await storage(),start);
    await wolf.locator('img').first().click();
    assert.ok(await count('.enemy-threat[data-risk]')>0);
    assert.notEqual(await page.locator('.enemy-threat[data-risk]').first().evaluate(e=>getComputedStyle(e,'::after').content),'none');
    assert.equal(await count('.risk-count'),0);
    assert.equal(await count('[data-risk]:not(.enemy-threat)'),0);
    await page.goto(base+'ep03&demo=sword');
    await page.locator('.hp-forecast-mark.lethal').waitFor();
    assert.equal(await count('.can-fell'),1);
    assert.equal(await count('.no-counter'),0,'a lethal follow-up still allows a counter');
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(motion,arcs.length,'threat paths, guard, target flags, cancel and sword OK');
  }
} finally {await browser.close()}
