import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4486';
const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const page = await browser.newPage({viewport:{width:1366,height:792}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(18000);
  await page.addInitScript(() => {
    window.steps = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      if (this.buffer?.duration === 11.25 && args[2] === .34) {
        window.steps.push({slot:Math.floor(args[1]/1.125), take:args[1]/.375%3, when:args[0]});
      }
      return start.apply(this,args);
    };
  });
  const run = async (chapter,hero,destination) => {
    await page.goto(base+'/campaign-battle.html?story=ep0'+chapter+'&demo=footsteps&hero='+hero);
    await page.locator('.phase-demo-start').click();
    await page.locator('.cell.arrived[data-cell="'+destination+'"]').waitFor();
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[]);
    return page.evaluate(()=>window.steps);
  };
  for (const [chapter,hero,destination,gear,ground] of [
    [3,'lilia','3,2',4,[1,1,1,1]],
    [4,'mina','7,2',5,[1,1]],
    [5,'mina','4,5',5,[0,0,0]],
    [5,'elis','4,4',6,[0,0,0,0]],
    [4,'fiona','8,7',7,[2,2,2]],
    [5,'rosa','4,3',8,[0,0,0,0]],
    [5,'serena','6,9',9,[0,0,3]],
  ]) {
    const steps = await run(chapter,hero,destination);
    assert.deepEqual(steps.map(s=>s.slot),ground.flatMap(surface=>[surface,gear]),hero);
    for(let i=0;i<steps.length;i+=2) {
      const delay = steps[i+1].when - steps[i].when;
      assert.ok(delay > .02 && delay < .08);
      if(i) assert.notEqual(steps[i].take,steps[i-2].take);
    }
    console.log(chapter,hero,steps.map(s=>s.slot));
  }
  await page.keyboard.press('Escape');
  await page.locator('.cell.chosen[data-cell="9,9"]').waitFor();
  assert.deepEqual(await page.evaluate(()=>window.steps.slice(6).map(s=>s.slot)),[0,9,0,9,0,9]);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.deepEqual(await run(5,'mina','4,5'),[]);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/footsteps.wav',route=>route.abort());
  assert.deepEqual(await run(5,'rosa','4,3'),[]);
  assert.deepEqual(errors,[]);
  console.log('Footsteps, equipment, retracing, reduced motion and missing bank OK');
} finally {
  await browser.close();
}
