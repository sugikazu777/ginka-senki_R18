// Isolated, unsaved bridge rehearsals. Run with a local Vite server.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const cues=JSON.parse(readFileSync(new URL('../src/campaign/fieldCues.json',import.meta.url),'utf8'));
const base=process.env.SLG_BASE??'http://127.0.0.1:4485';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const page=await browser.newPage({viewport:{width:1280,height:760}});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
  page.setDefaultTimeout(18000);
  await page.addInitScript(()=>{
    window.sounds=[];
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      window.sounds.push([args[1],args[2],this.loop,this.loopEnd]);
      return start.apply(this,args);
    };
  });
  const sound=async c=>page.waitForFunction(c=>window.sounds.some(([t,d])=>t===c.start && d===c.duration),c);
  const open=async mode=>{
    await page.goto(base+'/campaign-battle.html?story=ep03&demo='+mode);
    await page.locator('#cards .card').first().waitFor();
  };
  const shot=async name=>{
    if(process.env.SLG_SHOTS)await page.screenshot({path:process.env.SLG_SHOTS+'/'+name+'.jpg',quality:94});
  };
  const start=()=>page.locator('.phase-demo-start').click();
  await open('bonds');
  const cell=page.locator('[data-cell="7,4"]');
  const bridge=await cell.elementHandle();
  const river=await page.locator('.river-light').first().elementHandle();
  const checkTerrain=async()=>{
    assert.ok(await cell.evaluate((cell,original)=>cell===original,bridge),'bridge survives command handoff');
    assert.ok(await river.evaluate(light=>light.isConnected),'river animation is not restarted');
    assert.equal(await page.locator('.move-route').count(),0);
  };
  await cell.hover();
  await page.locator('.plan-layer .thread').waitFor({state:'attached'});
  assert.match(await page.innerText('.plan-note'),/攻撃範囲内.*銀花流星/);
  assert.equal(await page.locator('.route-step').count(),2);
  await page.waitForTimeout(480);
  await shot('preview');
  await cell.click();
  await sound(cues.beds.bridge);
  await sound(cues.beds.bell);
  await page.waitForTimeout(390);
  assert.equal(await page.locator('#cards .paired').count(),2);
  assert.equal(await page.locator('.bond-live .bond-flower b').count(),6);
  assert.equal(await page.locator('.plan-layer').count(),0);
  await checkTerrain();
  for(const c of [cues.beds.woods,cues.beds.brook])
    assert.ok(await page.evaluate(c=>window.sounds.some(r=>r[2]&&Math.abs(r[3]-(c.start+c.duration))<.001),c));
  await shot('link');
  await page.locator('#cancel').click();
  await page.locator('.command.paired').waitFor({state:'detached'});
  assert.equal(await page.locator('.bond-live').count(),0);
  // Use actual board movement, including cancel and wait, in all four directions.
  const mina = page.locator('.piece[data-unit="mina"]');
  const idle = dir => mina.locator('.idle-clip[style*="mina-'+dir+'.webp"]:visible');
  await idle('back-right').waitFor();
  await checkTerrain();
  await bridge.dispose();
  await river.dispose();
  console.log('Preview, bridge, chime and rollback OK');
  const origin = await mina.evaluate(e=>[e.style.left,e.style.top]);
  for (const [dest,dir] of [['6,3','back-left'],['7,4','back-right'],['5,4','front-left'],['6,5','front-right']]) {
    await page.locator('[data-cell="'+dest+'"]').click();
    await page.locator('.piece[data-unit="mina"].walking, .piece[data-unit="mina"] .atlas-step').first().waitFor({state:'attached'});
    assert.equal(await mina.locator('.idle-clip:visible').count(),0);
    await idle(dir).waitFor();
    assert.notDeepEqual(await mina.evaluate(e=>[e.style.left,e.style.top]),origin);
    await page.locator('#cancel').click();
    await idle('back-right').waitFor();
    assert.deepEqual(await mina.evaluate(e=>[e.style.left,e.style.top]),origin);
  }
  await page.locator('[data-cell="6,3"]').click();
  await idle('back-left').waitFor();
  await page.getByRole('button',{name:'待機',exact:true}).click();
  await page.locator('.piece.acted[data-unit="mina"]').waitFor();
  await idle('back-left').waitFor();
  console.log('Walk, rollback and wait headings OK');
  await open('call&hero=mina');
  await start();
  await sound(cues.cries.mina);
  await page.getByText(cues.cries.mina.text,{exact:true}).waitFor();
  await page.waitForTimeout(400);
  await shot('call');
  await page.locator('.field-exchange').waitFor({state:'detached'});
  assert.equal(await page.locator('.calling').count(),0);
  console.log('Reaction and timing OK');
  await open('report');
  await start();
  await page.locator('.field-ending').click();
  await page.locator('.war-record').waitFor();
  await page.waitForTimeout(450);
  await shot('record');
  assert.equal(await page.innerText('.war-record aside strong'),'ミーナ');
  assert.deepEqual(await page.locator('.war-record tr').last().locator('td').allTextContents(),['1','9','―','1','6']);
  await page.keyboard.press('Escape');
  await page.locator('.war-record').waitFor({state:'detached'});
  console.log('Sample score and contribution totals OK');
  await open('threat');
  await start();
  await page.locator('footer:not([inert]) .card').first().waitFor({timeout:40000});
  await page.locator('#rewind').click();
  await page.locator('.rewind .accept').last().click();
  await page.locator('.rewind-petal').first().waitFor({state:'attached'});
  await page.locator('.rewind-petal').first().waitFor({state:'detached'});
  // Every hero runs their own idle sheet while the gauges stay put.
  await page.waitForFunction(() => {
    const allies = document.querySelectorAll('.at-rest .piece.player');
    return allies.length >= 2 && [...allies].every(n => n.querySelector('.idle-clip'));
  });
  const sample = () => page.locator('.at-rest .piece.player').evaluateAll(nodes => nodes.map(node => {
    const f = node.querySelector('.idle-clip');
    const hp = node.querySelector('.map-hp').getBoundingClientRect();
    const look = getComputedStyle(f);
    return {pose:look.backgroundPosition, phase:look.animationDelay, hp:[hp.x,hp.y]};
  }));
  const first = await sample();
  assert.ok(first.length >= 2);
  assert.equal(new Set(first.map(f=>f.phase)).size,first.length);
  await page.waitForTimeout(630);
  const second = await sample();
  second.forEach((f,i) => {
    assert.notEqual(f.pose,first[i].pose);
    assert.deepEqual(f.hp,first[i].hp);
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.locator('.idle-clip:visible').count(),0);
  assert.equal(await page.evaluate(()=>document.getAnimations().filter(a=>a.animationName?.startsWith('idle-')).length),0);
  console.log('Rewind, independent idle, fixed gauges, reduced motion OK');
  await open('last-stand');
  await start();
  await page.locator('.field-ending').click({timeout:40000});
  await page.locator('.war-record').waitFor();
  await page.getByText('戦場に戻る',{exact:true}).click();
  await page.getByRole('button',{name:'戦果報告',exact:true}).click();
  await page.locator('.war-record').waitFor();
  assert.match(await page.innerText('.war-record p'),/^8 ターン/);
  await shot('actual');
  console.log('Actual victory from final phase and reopen OK');
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
