// Run against Vite in an isolated browser context.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const base = (process.env.SLG_BASE ?? 'http://127.0.0.1:4195') + '/campaign-battle.html?story=';
const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
try {
  const p = await browser.newPage({viewport:{width:1280,height:720}, reducedMotion:'reduce'});
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on('pageerror',e=>errors.push(e.message));
  const ready = () => p.locator('footer:not([inert]) #cards .card').first().waitFor();
  const end = async () => { await p.click('#end'); await ready(); };
  const wait = async id => {
    await p.locator('#cards [data-uid="'+id+'"]').click();
    await p.getByRole('button',{name:'待機',exact:true}).click();
    await ready();
  };
  const clock = p.locator('#rewind');
  const options = p.locator('dialog.rewind .accept');
  const dialog = async () => {
    await clock.click();
    await options.first().waitFor();
    return options.allTextContents();
  };
  const save = n => p.evaluate(n=>{
    const progress = JSON.parse(localStorage.getItem('ginka.ep0'+n+'.v1'));
    // makeRng initializes unsigned, then uses signed int32 on advance or restore.
    progress.labSnapshot.rng.state >>>= 0;
    return progress;
  },n);
  await p.goto(base+'ep01&art=floating-valley');
  await ready();
  await p.evaluate(async () => {
    const first = await import('/src/ep01/progress.ts');
    const second = await import('/src/ep02/progress.ts');
    localStorage.setItem(first.episodeKey,JSON.stringify({...first.initial(),scene:7,rules:'ginka_v7',scriptVersion:2,minaTemporaryAlly:true}));
    localStorage.setItem(second.saveKey,JSON.stringify({...second.initial(),scene:3,rules:'ginka_v7',storyVersion:2,mode:'battle',muted:true}));
  });
  for (const n of [1,2]) {
    await p.goto(base+'ep0'+n);
    await ready();
    const initial = await save(n);
    assert.ok(await clock.isDisabled());
    await end();
    const next = await save(n);
    assert.equal(next.labSnapshot.state.turn,2);
    await dialog();
    await options.first().click();
    assert.deepEqual(await save(n),initial);
    assert.equal(await p.locator('#battle-talk .battle-bubble').count(),0);
    await end();
    assert.deepEqual(await save(n),next,'same turn, RNG and story flags');
    await p.reload();
    await ready();
    assert.ok(await clock.isDisabled());
    const resumed = await save(n);
    await wait('lilia');
    assert.deepEqual(await dialog(),['第2ターンの再開時点に戻す']);
    await options.first().click();
    assert.deepEqual(await save(n),resumed);
    console.log('ep0'+n,'saved turn and replay OK');
  }
  await p.goto(base+'ep05');
  await ready();
  const initialCards = await p.locator('#cards').innerText();
  await wait('lilia');
  assert.deepEqual(await dialog(),['第1ターンの開始時に戻す']);
  await p.keyboard.press('Escape');
  assert.ok(await clock.isEnabled());
  await end();
  await wait('lilia');
  assert.deepEqual(await dialog(),['第2ターンの開始時に戻す','第1ターンの開始時に戻す']);
  await options.first().click();
  assert.deepEqual(await dialog(),['第1ターンの開始時に戻す']);
  await options.first().click();
  assert.equal(await p.locator('#cards').innerText(),initialCards);
  assert.ok(await clock.isDisabled());
  await end();
  await end();
  assert.deepEqual(await dialog(),['第2ターンの開始時に戻す']);
  await p.getByRole('button',{name:'やめる'}).click();
  console.log('ep05 rollback limit, cancel and current turn OK');
  await p.goto(base+'ep03&demo=meteor');
  await p.getByRole('button',{name:'発動する'}).click();
  await ready();
  await p.getByRole('button',{name:'その場で終える'}).waitFor();
  await dialog();
  await options.first().click();
  assert.equal(await p.getByRole('button',{name:'その場で終える'}).count(),0);
  assert.match(await p.locator('[data-unit="soldier#1"]').innerText(),/21\/21/);
  console.log('pending re-move and enemy HP OK');
  await p.goto(base+'ep03&demo=ginka');
  await p.getByRole('button',{name:'発動する'}).click();
  await ready();
  for (const id of ['lilia','mina']) assert.ok(await p.locator('#cards .acted[data-uid="'+id+'"]').count());
  await dialog();
  await options.first().click();
  for (const id of ['lilia','mina']) {
    await p.locator('#cards [data-uid="'+id+'"]').click();
    assert.ok(await p.getByRole('button',{name:'奥義',exact:true}).isEnabled());
  }
  assert.deepEqual(errors,[]);
  console.log('duo action and art rights OK');
} finally { await browser.close(); }
