import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4486';
const clips = {
  lilia: ['slip','guard','cut','return','swing'],
  mina: ['slip','guard','open','reload'],
  elis: ['slip','recover','prayer','blessing'],
  fiona: ['riposte','parry','slash','cover','recover'],
  rosa: ['slip','brace','cleave','thrust','wind','cleave'],
  serena: ['slip','brace','cast','open','wind','cast'],
};
const browser = await chromium.launch({ channel:'chrome', args:['--mute-audio'] });
async function check(hero, face, reduced = false) {
  const page = await browser.newPage({
    viewport:{width:1366,height:792}, reducedMotion:reduced ? 'reduce' : 'no-preference',
  });
  const errors = [];
  try {
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base+'/campaign-battle.html?story=ep05&art=floating-honey-pass&demo=exchange&hero='+hero+'&face='+face);
    const start = page.locator('.phase-demo-start');
    await start.waitFor();
    const before = await page.evaluate(() => JSON.stringify(localStorage));
    await page.evaluate(() => {
      window.played = [];
      const record = () => {
        const layer = document.querySelector('.exchange-clip');
        if (layer) {
          const style = getComputedStyle(layer);
          const previous = window.played.at(-1);
          if (style.visibility === 'visible' && previous?.motion !== layer.dataset.motion) {
            window.played.push({
              motion: layer.dataset.motion, url: style.backgroundImage,
              facing: layer.parentElement.dataset.facing,
              overlapping: [...layer.parentElement.querySelectorAll('.answer-pose')].filter(n => n.offsetWidth).length,
            });
          }
        }
        requestAnimationFrame(record);
      };
      record();
    });
    await start.click();
    await page.getByText('もう一度再生',{exact:true}).waitFor({timeout:20000});
    const played = await page.evaluate(() => window.played);
    assert.deepEqual(errors, []);
    assert.deepEqual(played.map(p=>p.motion), reduced ? [] : clips[hero], hero+' '+face);
    for (const p of played) {
      assert.equal(p.facing,face);
      assert.ok(p.url.includes('/exchange-v1/'+hero+'/'+p.motion+'-'+face+'.webp'), p.url);
      assert.equal(p.overlapping, 1);
    }
    assert.equal(await page.locator('.exchange-clip,.answer-pose,.combat-fx,.guard-cue,.atlas-step').count(),0);
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before);
    console.log(hero, face, reduced ? 'reduced' : played.map(p=>p.motion).join(' '), 'OK');
  } finally { await page.close(); }
}
try {
  const cast = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(clips);
  for (const id of cast) {
    for (const direction of ['back','front']) {
      await Promise.all(['left','right'].map(side => check(id, direction+'-'+side)));
    }
  }
  await check('mina', 'front-left', true);
} finally { await browser.close(); }
