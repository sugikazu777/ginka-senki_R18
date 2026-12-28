import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Compare rendered pixels on the same frame, without relying on device-specific snapshots.
const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4486';
const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
try {
  const page = await browser.newPage({reducedMotion:'no-preference'});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base+'/campaign-battle.html?story=ep05&art=floating-honey-pass');
  await page.waitForSelector('.piece.enemy');
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now()+1000));
  await page.evaluate(async () => {
    const {playStrike} = await import('/src/campaign/combatFx.ts');
    const weapons = {lilia:'sword',mina:'bow',fiona:'sword',celia:'sword',serena:'magic'};
    const runs = [];
    function start(id, variant, effect, personal) {
      const world = document.createElement('div');
      const source = document.createElement('div');
      source.append(document.createElement('img'));
      const target = document.querySelector('.piece.enemy').cloneNode(true);
      source.style.cssText = 'left:0;top:0';
      target.style.cssText = 'left:200px;top:45px';
      world.append(source,target);
      const run = {key:id+variant,world,contacts:0};
      runs.push(run);
      const unit = {id,team:'player',weapon:{type:weapons[id]}};
      const event = {role:'active',hit:variant!=='miss',crit:variant==='crit',shield:false,skill:null};
      run.done = playStrike(world,source,target,unit,event,()=>run.contacts++,effect,undefined,personal);
    }
    for (const id of Object.keys(weapons)) {
      for (const variant of ['normal','crit','miss']) start(id,variant);
    }
    for (const [id,effect] of [['mina','ginka-arrow'],['lilia','ginka-blade'],['mina','meteor']]) {
      start(id,effect,effect);
      start(id,effect+'Only',effect,false);
    }
    window.readEffects = () => Object.fromEntries(runs.map(({key,world})=>{
      const fx = world.querySelector('.combat-fx');
      if (!fx) return [key,null];
      const data = fx.getContext('2d').getImageData(0,0,fx.width,fx.height).data;
      let visible = 0;
      for (let i=3; i<data.length; i+=4) if (data[i]>20) visible++;
      return [key,visible];
    }));
    window.checkCleanup = async () => {
      await Promise.all(runs.map(r=>r.done));
      return runs.filter(r=>r.contacts!==1 || r.world.querySelector('.combat-fx')).map(r=>r.key);
    };
  });
  await page.clock.runFor(320);
  const windup = await page.evaluate(()=>window.readEffects());
  for (const key of ['minaginka-arrow','liliaginka-blade','minameteor']) {
    assert.ok(windup[key]>0,key);
    assert.equal(windup[key],windup[key+'Only'],key);
  }
  await page.clock.runFor(352);
  const after = await page.evaluate(()=>window.readEffects());
  for (const id of ['lilia','mina','fiona','celia','serena']) {
    assert.ok(windup[id+'normal']>0,id+' trail');
    assert.equal(after[id+'miss'],0,id+' miss');
    assert.ok(after[id+'normal']>0,id+' hit');
    assert.ok(after[id+'crit']>after[id+'normal'],id+' critical');
  }
  await page.clock.runFor(500);
  assert.deepEqual(await page.evaluate(()=>window.checkCleanup()),[]);
  assert.deepEqual(errors,[]);
  console.log('Strike trails, hit vs miss, critical accents, art isolation and cleanup OK');
} finally {
  await browser.close();
}
