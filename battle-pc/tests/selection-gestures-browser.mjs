// Select through the real party cards, then interrupt a pose with a board move.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const base=process.env.SLG_BASE??'http://127.0.0.1:4486';
const url=base+'/campaign-battle.html?story=ep05&art=floating-honey-pass&demo=selection';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try{
  const page=await browser.newPage({viewport:{width:1366,height:792}});
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
  const card=id=>page.locator('.card[data-uid="'+id+'"]');
  const cue=page.locator('.selection-cue');
  await page.goto(url);
  await card('lilia').waitFor();
  await page.waitForLoadState('networkidle');
  for(const id of ['lilia','mina','eris','fiona','rosa','serena']){
    await card(id).click();
    const sprite=page.locator('.piece[data-unit="'+id+'"] .selection-pose');
    await sprite.waitFor();
    assert.equal(await cue.count(),1);
    assert.equal(await card(id).getAttribute('aria-pressed'),'true');
    await page.waitForFunction(el=>getComputedStyle(el).backgroundPosition!=='0% 0%',
      await sprite.elementHandle(),{timeout:2000});
    assert.equal(await sprite.locator('i').count(),id==='serena'?1:0);
  }
  await cue.waitFor({state:'detached'});
  assert.equal(await page.locator('.piece[data-hero=serena] .map-figure').evaluate(el=>getComputedStyle(el).opacity),'1');

  await card('lilia').click();
  await page.locator('.selection-pose').waitFor();
  await page.locator('.cell.reachable[data-cell="2,5"]').click();
  assert.equal(await cue.count(),0);
  await page.locator('.cell.arrived[data-cell="2,5"]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.cell.chosen[data-cell="1,4"]').waitFor();
  assert.equal(await cue.count(),0);
  await page.keyboard.press('Escape');
  await page.locator('.cell[data-cell="1,4"]').click();
  await page.locator('.piece[data-hero=lilia] .selection-pose').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await cue.count(),0);

  await page.emulateMedia({reducedMotion:'reduce'});
  await card('mina').click();
  assert.equal(await cue.count(),0);
  assert.equal(await card('mina').getAttribute('aria-pressed'),'true');
  assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[]);
  assert.deepEqual(errors,[]);
  console.log('Selection across all six units, switching, movement, undo, reduced motion and save isolation OK');
}finally{await browser.close()}
