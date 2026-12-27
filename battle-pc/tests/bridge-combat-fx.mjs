import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Real bridge preview, isolated from saves. Fix the battle seed for a miss on the counter.
const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4219';
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
try {
  for (const id of ['lilia', 'mina']) {
    const p = await browser.newPage({
      viewport: { width: 1672, height: 941 },
      reducedMotion: 'no-preference',
    });
    p.setDefaultTimeout(12000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript(() => {
      const random = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (a) => (a instanceof Uint32Array && a.length === 1 ? a.fill(1) : random(a));
    });
    await p.goto(base + '/campaign-battle.html?story=ep03&art=floating-bridge&detail=windows-hd');
    await p.locator('.card[data-uid="' + id + '"]').click();
    const destination = p.locator('.cell.reachable[data-cell="' + (id === 'lilia' ? 10 : 9) + ',4"]');
    const box = await destination.boundingBox();
    await p.mouse.move(1300, 200);
    await p.mouse.down();
    await p.mouse.move(1300 + 800 - box.x - box.width / 2, 200 + 403 - box.y - box.height / 2, { steps: 10 });
    await p.mouse.up();
    await destination.click();
    const wolf = p.locator('.piece[data-enemy-cell="11,4"]');
    await p.locator('.cell.targetable[data-cell="11,4"]').waitFor();
    const hero = p.locator('.piece[data-unit="' + id + '"] .map-figure');
    const arrival = await hero.getAttribute('data-facing');
    assert.ok(arrival, 'the last step sets a directional stance');
    await wolf.locator('img').click();
    await p.locator('#notice').filter({ hasText: '命中' }).waitFor();
    assert.equal(await hero.getAttribute('data-facing'), 'back-right');
    await p.keyboard.press('Escape');
    assert.equal(await hero.getAttribute('data-facing'), arrival);
    await wolf.locator('img').click();
    await p.locator('#notice').filter({ hasText: '命中' }).waitFor();
    await p.evaluate(() => {
      window.effects = [];
      new MutationObserver((records) => {
        for (const record of records)
          for (const el of record.addedNodes) {
            if (!(el instanceof HTMLElement)) continue;
            if (el.matches('.combat-fx')) window.effects.push(el.dataset.effect);
            if (el.matches('.enemy-attack')) window.effects.push(el.dataset.enemy);
            if (el.matches('.combat-number')) {
              window.effects.push(el.textContent);
              if (el.textContent === '11') {
                window.firstHit = [
                  document.querySelector('[data-enemy-cell="11,4"] .map-hp').textContent,
                  document.querySelector('#details meter').value,
                ];
              }
            }
          }
      }).observe(document.querySelector('#board'), { subtree: true, childList: true });
    });
    await wolf.locator('img').click();
    await p.locator('.piece[data-unit="' + id + '"].acted').waitFor();
    assert.equal(await hero.getAttribute('data-facing'), 'back-right');
    await p.locator('.combat-number').last().waitFor({ state: 'detached' });
    const trace = await p.evaluate(() => ({ events: window.effects, hp: window.firstHit }));
    assert.deepEqual(
      trace.events,
      id === 'lilia'
        ? ['sword', '11', 'claw', 'soldier', '回避', 'sword', '10', 'scatter']
        : ['arrow', '11', 'arrow', '10', 'scatter'],
    );
    assert.deepEqual(trace.hp, ['#1 10/21', 10]);
    assert.equal(await wolf.count(), 0);
    assert.equal(await p.locator('.combat-fx,.enemy-attack,.atlas-step,.map-hp i').count(), 0);
    assert.deepEqual(errors, []);
    if (id === 'lilia') {
      // Force both rare presentations in isolation, without changing combat odds.
      const special = await p.evaluate(async () => {
        const {playStrike} = await import('/src/campaign/combatFx.ts');
        const source = document.querySelector('.piece[data-unit="lilia"]');
        const world = source.parentElement;
        const target = document.querySelector('.piece.enemy');
        const results = [];
        for (const shield of [true,false]) {
          const cues = [];
          let impacts = 0, shakes = 0;
          await playStrike(world,source,target,{id:'lilia', team:'player', weapon:{type:'sword'}},
            {hit:true, crit:!shield, shield},()=>{
              impacts++;
              shakes = world.getAnimations().filter(a => a.effect.getKeyframes().some(k => k.translate)).length;
            }, undefined, name=>cues.push(name));
          results.push({cues,impacts,shakes});
        }
        return results;
      });
      assert.deepEqual(special,[
        {cues:['blade','shield'],impacts:1,shakes:0},
        {cues:['blade','cut','critical'],impacts:1,shakes:1},
      ]);
    }
    console.log('古橋', id, trace);
    await p.close();
  }
} finally {
  await browser.close();
}
