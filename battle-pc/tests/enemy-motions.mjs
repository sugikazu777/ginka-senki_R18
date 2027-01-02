import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Exercise every registered monster, including bosses outside the preview maps.
// One real animation per direction, in parallel on an isolated battle page.
const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4219';
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
try {
  const page = await browser.newPage({reducedMotion: 'no-preference'});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base + '/campaign-battle.html?story=ep03&art=floating-bridge&detail=windows-hd');
  await page.waitForSelector('.piece.enemy img');
  const result = await page.evaluate(async () => {
    const {enemyIdleArt} = await import('/src/s01/enemyArt.ts');
    const {enemyMotion} = await import('/src/campaign/enemyMotions.ts');
    const {playStrike} = await import('/src/campaign/combatFx.ts');
    const urls = new Set();
    for (const [id] of enemyIdleArt) {
      const motion = enemyMotion(id);
      if (!motion || urls.has(motion.url)) throw Error('Missing or duplicate sheet: ' + id);
      urls.add(motion.url);
      const sheet = new Image();
      sheet.src = motion.url;
      await sheet.decode();
      const boss = ['garda','vera','morgana','ingrid','helga','greta','odile','margit','sieglinde','elvira'].includes(id);
      const cell = boss ? 512 : 256;
      if (sheet.naturalWidth !== 4 * cell || sheet.naturalHeight !== 4 * cell ||
          !motion.frames.includes(motion.peak) ||
          motion.frames.some(n => n < 0 || n >= 16)) throw Error('Invalid atlas: ' + id);
      // Chroma keying can erase an entire pose. Check the frames used in battle.
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      const ctx = canvas.getContext('2d', {willReadFrequently: true});
      ctx.globalCompositeOperation = 'copy';
      for (const frame of motion.frames) {
        ctx.drawImage(sheet, frame % 4 * cell, Math.floor(frame / 4) * cell, cell, cell, 0, 0, 256, 256);
        const pixels = ctx.getImageData(0, 0, 256, 256).data;
        let solid = 0;
        for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 128) solid++;
        if (solid < 2500 || solid > 55000) throw Error('Invalid silhouette: ' + id + '/' + frame);
      }
    }
    const items = [];
    for (const side of [-1, 1]) {
      await Promise.all([...enemyIdleArt].map(async ([id, art]) => {
        const world = document.createElement('div');
        world.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none';
        document.body.append(world);
        const source = document.createElement('div');
        source.className = 'piece enemy';
        source.style.cssText = 'left:350px;top:300px;width:'+art.width+'px;height:'+art.width+'px';
        const idle = new Image();
        idle.src = art.url;
        source.append(idle);
        const target = source.cloneNode(true);
        target.style.left = 350 + 180 * side + 'px';
        world.append(source,target);
        let hits = 0;
        await playStrike(world,source,target,{id,team:'enemy'},{hit:side>0},()=>{
          const node = source.querySelector('.enemy-attack');
          if (!node || node.dataset.enemy !== id || (node.style.scale.startsWith('-') !== (side > 0)) ||
              getComputedStyle(idle).visibility !== 'hidden' ||
              !getComputedStyle(node).backgroundImage.includes('attack-' + id + '.png'))
            throw Error('Wrong pose: ' + id);
          hits++;
        });
        if (hits !== 1 || world.querySelector('.enemy-attack,.combat-fx') ||
            idle.style.visibility || target.firstChild.style.translate) throw Error('Cleanup: ' + id);
        items.push(id);
        world.remove();
      }));
    }
    return {heroes: [...enemyIdleArt.keys()], items};
  });
  assert.deepEqual(result.items.sort(), result.heroes.concat(result.heroes).sort());
  assert.deepEqual(errors, []);
  console.log(result.heroes.join(', '), result.items.length, 'strikes OK');
} finally {
  await browser.close();
}
