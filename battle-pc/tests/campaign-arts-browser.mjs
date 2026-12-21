// Vite only. This test creates a fresh browser context, never using the player's saves.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4276';
const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const p = await browser.newPage({viewport:{width:1280,height:760}, reducedMotion:'reduce'});
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on('pageerror',e=>errors.push(e.message));
  const key = 'ginka.ep01.v1';
  const card = name=>p.locator('#cards .card').filter({hasText:name});
  const command = name=>p.locator('#commands button').filter({hasText:name});
  const dialog = p.getByRole('dialog',{name:'技の選択',exact:true});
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
  await p.locator('#commands').getByRole('button',{name:'技',exact:true}).click();
  assert.match(await dialog.innerText(),/銀花の号令/);
  assert.match(await dialog.innerText(),/ミーナがもう一度行動できる/);
  await p.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  assert.equal(await card('リリア').getAttribute('aria-pressed'),'true');
  assert.deepEqual((await save()).labSnapshot,before.labSnapshot);
  await p.locator('#commands').getByRole('button',{name:'技',exact:true}).click();
  await p.emulateMedia({reducedMotion:'no-preference'});
  await dialog.getByText('発動する',{exact:true}).click();
  await p.locator('.rally-cut.playing').waitFor();
  await p.getByRole('button',{name:'演出をスキップ'}).click();
  await p.locator('#battle-hud footer:not([inert])').waitFor();
  await p.reload();
  await card('リリア').waitFor();
  assert.ok(await card('リリア').evaluate(e=>e.classList.contains('acted')));
  assert.ok(!await card('ミーナ').evaluate(e=>e.classList.contains('acted')));
  assert.ok((await save()).labSnapshot.state.units.find(u=>u.uid==='lilia').artUsed);
  await p.emulateMedia({reducedMotion:'reduce'});
  // Place an enemy in range of Mina and a neighbouring partner.
  await p.evaluate(k=>{
    const v=JSON.parse(localStorage.getItem(k)), units=v.labSnapshot.state.units;
    Object.assign(units.find(u=>u.uid==='lilia'),{acted:false,artUsed:false});
    Object.assign(units.find(u=>u.uid==='bandit#1'),{x:1,y:3});
    localStorage.setItem(k,JSON.stringify(v));
  },key);
  await p.reload();
  await card('ミーナ').click();
  await p.locator('#commands').getByRole('button',{name:'技',exact:true}).click();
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
  await p.locator('#commands').getByRole('button',{name:'技',exact:true}).click();
  await dialog.locator('section button').filter({hasText:'リリアと'}).first().click();
  assert.match(await dialog.innerText(),/合体奥義/);
  assert.match(await dialog.innerText(),/銀花流星/);
  assert.match(await dialog.innerText(),/2人とも/);
  if(process.env.SLG_SHOTS) await p.screenshot({path:process.env.SLG_SHOTS+'/arts.png'});
  await fire();
  assert.ok((await save()).labSnapshot.state.units.filter(u=>u.team==='player').every(u=>u.artUsed&&u.acted));
  await p.goto(field+'ep02&art=floating-hollow');
  await card('エリス').click();
  assert.equal(await command('回復').count(),1);
  await p.locator('#commands').getByRole('button',{name:'技',exact:true}).click();
  assert.match(await dialog.innerText(),/聖域の祈り/);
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
  await p.locator('#commands').getByRole('button',{name:'技',exact:true}).click();
  assert.equal(await dialog.locator('.arts-preview p').count(),3);
  await fire();
  const healed=await p.evaluate(()=>JSON.parse(localStorage.getItem('ginka.ep02.v1')));
  assert.ok(healed.ch2_battle_healed);
  assert.ok(healed.labSnapshot.state.units.filter(u=>u.team==='player').every(u=>u.hp===u.maxhp));
  await p.goto(field+'ep03');
  await card('フィオナ').click();
  await p.locator('#commands').getByRole('button',{name:'技',exact:true}).click();
  assert.match(await dialog.innerText(),/不落の白百合/);
  await fire();
  assert.ok(await card('フィオナ').evaluate(e=>e.classList.contains('acted')));
  assert.deepEqual(errors,[]);
  console.log('OK ep01 rally / save / combo, ep02 staff / no targets, ep03 bulwark');
} finally {
  await browser.close();
}
