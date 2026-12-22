// Vite only. This test creates a fresh browser context, never using the player's saves.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4276';
const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const p = await browser.newPage({viewport:{width:1280,height:720}, reducedMotion:'reduce'});
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on('pageerror',e=>errors.push(e.message));
  const key = 'ginka.ep01.v1';
  const card = name=>p.locator('#cards .card').filter({hasText:name});
  const command = name=>p.locator('#commands button').filter({hasText:name});
  const dialog = p.getByRole('dialog',{name:'奥義の選択',exact:true});
  const artCommand = p.locator('#commands').getByRole('button',{name:'奥義',exact:true});
  const shot = async name => {
    if (process.env.SLG_SHOTS) await p.screenshot({path:process.env.SLG_SHOTS+'/'+name+'.png'});
  };
  const openArts = async name => {
    assert.equal(await artCommand.locator('.art-icon').count(),1);
    await artCommand.click();
    assert.equal(await dialog.locator('h2').innerText(),name+'の奥義');
    assert.equal(await dialog.locator('h3').first().innerText(),'個人奥義');
    assert.equal(await dialog.locator(':scope > small').innerText(),
      '個人奥義と合体奥義を合わせて、1戦闘につき各自1回まで。必ず当たり、反撃は受けません。');
    assert.ok(await dialog.evaluate(d => d.getBoundingClientRect().bottom <= innerHeight &&
      [d, d.querySelector('section')].every(el => el.scrollWidth <= el.clientWidth)));
  };
  const fire = async()=>{
    await dialog.getByText('発動する',{exact:true}).click();
    await p.locator('#battle-hud footer:not([inert])').waitFor();
  };
  const save = () => p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const field = base+'/campaign-battle.html?story=';
  await p.goto(field+'ep01&art=floating-valley');
  await card('リリア').waitFor();
  await p.evaluate(async k=>{
    const {initial}=await import('/src/ep01/progress.ts');
    localStorage.setItem(k,JSON.stringify({...initial(),scene:7,rules:'ginka_v7',scriptVersion:2,minaTemporaryAlly:true,battleEvents:['battleStart']}));
  },key);
  await p.goto(field+'ep01');
  await card('ミーナ').click();
  await command('待機').click();
  await card('リリア').click();
  const before = await save();
  await openArts('リリア');
  assert.match(await dialog.innerText(),/銀花の号令/);
  assert.match(await dialog.innerText(),/ミーナがもう一度行動できる/);
  await p.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  assert.equal(await card('リリア').getAttribute('aria-pressed'),'true');
  assert.deepEqual((await save()).labSnapshot,before.labSnapshot);
  await openArts('リリア');
  await p.emulateMedia({reducedMotion:'no-preference'});
  await dialog.getByText('発動する',{exact:true}).click();
  await p.locator('.rally-cut.playing').waitFor();
  await p.getByRole('button',{name:'演出をスキップ'}).click();
  await p.locator('#battle-hud footer:not([inert])').waitFor();
  await p.reload();
  await card('リリア').waitFor();
  assert.ok(await card('リリア').evaluate(e=>e.classList.contains('acted')));
  assert.ok(!await card('ミーナ').evaluate(e=>e.classList.contains('acted')));
  const afterRally = await save();
  assert.ok(afterRally.labSnapshot.state.units.find(u=>u.uid==='lilia').artUsed);
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.click('#end');
  await p.locator('#battle-hud footer:not([inert])').waitFor();
  await card('リリア').click();
  const used = command('奥義 済');
  assert.ok(await used.isDisabled());
  assert.equal(await used.getAttribute('title'),'この戦闘では奥義を使用済みです');
  assert.equal(await used.locator('.art-icon').count(),1);
  await shot('arts-used');
  // Place an enemy in range of Mina and a neighbouring partner.
  await p.evaluate(([k,v])=>{
    const units=v.labSnapshot.state.units;
    Object.assign(units.find(u=>u.uid==='lilia'),{acted:false,artUsed:false});
    Object.assign(units.find(u=>u.uid==='bandit#1'),{x:1,y:3});
    localStorage.setItem(k,JSON.stringify(v));
  },[key,afterRally]);
  await p.reload();
  await card('ミーナ').click();
  assert.match(await p.locator('#details').innerText(),/技量/);
  await shot('arts-command');
  await openArts('ミーナ');
  assert.match(await dialog.innerText(),/流星一閃/);
  // The normal route preview must also follow the shorter post-art move.
  const beforeMeteor = await save();
  await fire();
  const endHere = command('その場で終える');
  await endHere.waitFor();
  const pending = await save();
  assert.equal(pending.labSnapshot.state.canto.mover,'mina');
  await p.reload();
  await endHere.waitFor();
  const mina = pending.labSnapshot.state.units.find(u=>u.uid==='mina');
  const goal = p.locator(`.cell.reachable:not([data-cell="${mina.x},${mina.y}"])`).first();
  const dest = await goal.getAttribute('data-cell');
  await goal.hover();
  await p.locator('.move-route polyline').first().waitFor({state:'attached'});
  await goal.click();
  await endHere.waitFor({state:'detached'});
  const moved = (await save()).labSnapshot.state;
  assert.equal(moved.canto,undefined);
  const after = moved.units.find(u=>u.uid==='mina');
  assert.equal(after.x+','+after.y,dest);
  for (const method of ['Escape','right-click']) {
    await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,pending]);
    await p.reload();
    await endHere.waitFor();
    if (method==='Escape') await p.keyboard.press('Escape');
    else await p.locator('#board').click({button:'right',position:{x:300,y:200}});
    await endHere.waitFor({state:'detached'});
    const stopped = (await save()).labSnapshot.state;
    assert.equal(stopped.canto,undefined);
    const unit = stopped.units.find(u=>u.uid==='mina');
    assert.deepEqual([unit.x,unit.y],[mina.x,mina.y]);
  }
  await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,beforeMeteor]);
  await p.reload();
  await card('ミーナ').click();
  await openArts('ミーナ');
  await dialog.locator('section button').filter({hasText:'リリアと'}).first().click();
  assert.deepEqual(await dialog.locator('h3').allTextContents(),['個人奥義','合体奥義']);
  assert.ok(await dialog.locator('section').evaluate(s => s.scrollHeight <= s.clientHeight));
  assert.match(await dialog.innerText(),/銀花流星/);
  assert.match(await dialog.innerText(),/2人とも/);
  await shot('arts');
  await fire();
  assert.ok((await save()).labSnapshot.state.units.filter(u=>u.team==='player').every(u=>u.artUsed&&u.acted));
  await p.goto(field+'ep02&art=floating-hollow');
  await card('エリス').click();
  assert.equal(await command('回復').count(),1);
  await openArts('エリス');
  assert.match(await dialog.innerText(),/聖域の祈り/);
  assert.equal(await dialog.locator('.arts-preview').innerText(),'移動先や行動順を変えると、使える奥義が変わります。');
  await shot('arts-blocked');
  assert.ok(await dialog.getByRole('button',{name:'発動する'}).isDisabled());
  await dialog.getByText('戻る').click();
  await p.evaluate(async ()=>{
    const {initial,saveKey}=await import('/src/ep02/progress.ts');
    localStorage.setItem(saveKey,JSON.stringify({...initial(),rules:'ginka_v7',mode:'battle',scene:4,storyVersion:2,muted:true,battleEvents:[1]}));
  });
  await p.goto(field+'ep02');
  await card('エリス').waitFor();
  await p.evaluate(()=>{
    const k='ginka.ep02.v1', v=JSON.parse(localStorage.getItem(k));
    for (const u of v.labSnapshot.state.units) if (u.team==='player') u.hp=u.maxhp-2;
    localStorage.setItem(k,JSON.stringify(v));
  });
  await p.reload();
  await card('エリス').click();
  assert.ok(await command('回復').isEnabled());
  await openArts('エリス');
  assert.equal(await dialog.locator('.arts-preview p').count(),3);
  await fire();
  const healed=await p.evaluate(()=>JSON.parse(localStorage.getItem('ginka.ep02.v1')));
  assert.ok(healed.ch2_battle_healed);
  assert.ok(healed.labSnapshot.state.units.filter(u=>u.team==='player').every(u=>u.hp===u.maxhp));
  await p.goto(field+'ep03');
  await card('フィオナ').click();
  await openArts('フィオナ');
  assert.match(await dialog.innerText(),/不落の白百合/);
  await fire();
  assert.ok(await card('フィオナ').evaluate(e=>e.classList.contains('acted')));
  assert.deepEqual(errors,[]);
  console.log('OK ep01 rally / save / combo, ep02 staff / no targets, ep03 bulwark');
} finally {
  await browser.close();
}
