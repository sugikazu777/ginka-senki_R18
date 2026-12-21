import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4219';
const browser = await chromium.launch({channel: 'chrome', args: ['--mute-audio']});
try {
  const page = await browser.newPage({reducedMotion: 'no-preference'});
  await page.goto(base + '/campaign-battle.html?story=ep03&art=floating-bridge&detail=windows-hd');
  await page.waitForSelector('.piece.player .map-figure');
  const count = await page.evaluate(async () => {
    const { battlePose, faceOpponent } = await import('/src/campaign/allyFacing.ts');
    const { playStrike } = await import('/src/campaign/combatFx.ts');
    const { gameId } = await import('/src/campaign/encounter.ts');
    const weapons = {lilia:'sword', mina:'bow', fiona:'sword', eris:'staff', celia:'sword', serena:'magic'};
    const origin = {x:300, y:300};
    let hits = 0;
    for (const dx of [-100, 100]) for (const dy of [-70, 70]) {
      await Promise.all(Object.entries(weapons).map(async ([id,type]) => {
        const world = document.createElement('div');
        world.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none';
        document.body.append(world);
        const source = document.querySelector('.piece.player').cloneNode(true);
        const target = document.querySelector('.piece.enemy').cloneNode(true);
        world.append(source, target);
        const figure = source.querySelector('.map-figure');
        source.style.left = origin.x + 'px';
        source.style.top = origin.y + 'px';
        target.style.left = (origin.x + dx) + 'px';
        target.style.top = (origin.y + dy) + 'px';
        const pose = battlePose(gameId(id),origin,{x:origin.x+dx,y:origin.y+dy});
        faceOpponent(figure,pose);
        const suffix = dx < 0 ? '-left' : '';
        const folder = dy < 0 ? 'motion-v15' : suffix ? 'motion-left-v2' : 'attack-front-right';
        const file = '/' + folder + '/' + gameId(id) + suffix + '.webp';
        const sheet = new Image();
        sheet.src = pose.url;
        await sheet.decode();
        if (sheet.naturalWidth !== 1536 || sheet.naturalHeight !== (folder === 'attack-front-right' ? 256 : 768))
          throw Error('Wrong attack cell size: ' + file);
        const verify = () => {
          const style = getComputedStyle(figure);
          if (style.backgroundSize !== '400%' && style.backgroundSize !== '400% auto')
            throw Error('Incorrect attack proportions: ' + style.backgroundSize);
          if (!style.backgroundImage.includes(file) || style.scale !== 'none' ||
              getComputedStyle(figure.querySelector('canvas')).visibility !== 'hidden')
            throw Error('Wrong facing for ' + file + ' → ' + style.backgroundImage);
        };
        await playStrike(world,source,target,{id,team:'player',weapon:{type}},{hit:true},()=>{
          if (!figure.classList.contains('atlas-step')) throw Error('Missing strike ' + id);
          verify();
          hits++;
        });
        verify();
        if (figure.classList.contains('atlas-step') || figure.style.backgroundPosition)
          throw Error('Pose did not settle: ' + id);
        world.remove();
      }));
    }
    return hits;
  });
  assert.equal(count, 24);
  console.log('6 allies × 4 directions OK');
} finally {
  await browser.close();
}
