// Run against Vite. All rehearsals use an isolated browser with unsaved battles.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

import {readFileSync} from 'node:fs';
const lines=JSON.parse(readFileSync(new URL('../src/campaign/exchangeCues.json',import.meta.url),'utf8'));
const url=(process.env.SLG_BASE ?? 'http://127.0.0.1:4485')+'/campaign-battle.html?story=';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(18000);
  await page.addInitScript(()=>{
    window.takes=[];
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args) {
      if (this.buffer?.duration>45 && this.buffer.duration<85 && args.length===3) window.takes.push(args[1]);
      return start.apply(this,args);
    };
  });
  const check=async (demo,selector)=>{
    await page.goto(url+demo);
    await page.locator(selector).first().waitFor();
  };
  const ready=()=>page.locator('footer:not([inert]) .card').first().waitFor();
  const shot=async name=>{
    if (process.env.SLG_SHOTS) await page.screenshot({path:process.env.SLG_SHOTS+'/'+name+'.jpg',quality:94});
  };
  await check('ep03&demo=sword','.hp-preview');
  assert.equal(await page.locator('.hp-preview').count(),2);
  assert.ok(await page.locator('.piece.enemy .hp-preview').evaluate(segment=>{
    const bar = segment.closest('.enemy-hp-track').getBoundingClientRect();
    const fill = segment.getBoundingClientRect();
    return fill.width > 0 && fill.left >= bar.left && fill.right <= bar.right &&
      fill.top >= bar.top && fill.bottom <= bar.bottom;
  }), 'enemy damage forecast should stay inside its HP bar');
  assert.equal(await page.locator('.hp-forecast-mark.lethal').textContent(),'⚔');
  assert.equal(await page.locator('.river-light').count()>0,true);
  const previews=await page.evaluate(async()=>{
    const {exchange,Exchanges,victoryPhrase}=await import('/src/campaign/battlePolish.ts');
    const allies=['lilia','mina','fiona','rosa','eris','serena'].map(id=>({id,uid:id,alive:true,team:'player'}));
    const changes=new Exchanges();
    const choose=(event,turn)=>changes.choose([event],allies,turn,true,1)?.map(p=>p[0]);
    const guard={type:'intercepted',by:'fiona',target:'lilia'};
    const f={a:{hit:100,dmg:6,double:true},d:{hit:80,dmg:4,double:false}};
    return [
      exchange(9,5,f).counter,exchange(3,9,f).loss,exchange(9,9,f).loss,
      choose({type:'strike',target:'lilia',attacker:'wolf',damage:2},1),
      choose({type:'strike',target:'wolf',attacker:'mina',defeated:true},2),
      choose(guard,2),choose(guard,3),choose(guard,4),
      allies.map(u=>victoryPhrase(allies,u.uid)?.[0]),
    ];
  });
  assert.deepEqual(previews,[0,6,12,undefined,['mina','lilia'],undefined,['fiona','lilia'],undefined,
    ['lilia','mina','fiona','rosa','eris','serena']]);
  await shot('forecast');
  await page.getByRole('button',{name:'取消',exact:true}).click();
  await page.locator('.hp-preview').first().waitFor({state:'detached'});
  assert.equal(await page.locator('.hp-forecast-mark').count(),0);
  await check('ep03&demo=bow','.hp-preview');
  assert.equal(await page.locator('.hp-preview').count(),1);
  assert.match(await page.innerText('#notice'),/反撃なし/);
  await check('ep03&demo=rescue','.hp-preview.gain');
  assert.equal(await page.locator('#cards .danger,#details.danger').count(),2);
  await page.getByRole('button',{name:'回復',exact:true}).click();
  await page.getByText(lines.eris.rescue.text,{exact:true}).waitFor();
  assert.equal(await page.locator('.danger,.hp-preview').count(),0);
  await page.getByText(lines.lilia.rescue.text,{exact:true}).waitFor();
  await page.waitForFunction(start=>window.takes.includes(start),lines.lilia.rescue.start);
  assert.deepEqual(await page.evaluate(()=>window.takes.slice(-2)),[lines.eris.rescue.start,lines.lilia.rescue.start]);
  await check('ep03&demo=rescue&hero=mina','.hp-preview.gain');
  await page.getByRole('button',{name:'回復',exact:true}).click();
  await page.getByText(lines.mina.rescue.text,{exact:true}).waitFor();
  await page.waitForFunction(start=>window.takes.includes(start),lines.mina.rescue.start);
  await check('ep03&demo=finale&hero=mina','.phase-demo-start');
  await page.locator('.phase-demo-start').click();
  await page.waitForFunction(start=>window.takes.includes(start),lines.mina.victory.start);
  assert.ok((await page.innerText('.field-ribbon')).includes(lines.mina.victory.text));
  await page.waitForTimeout(lines.mina.victory.duration*1000-200);
  assert.ok(await page.locator('.field-ending').isVisible());
  await ready();
  await check('ep03&demo=threat','.phase-demo-start');
  await page.locator('.phase-demo-start').click();
  await page.locator('.hunting').first().waitFor({state:'attached'});
  await page.locator('.wolf-sight').first().waitFor({state:'attached'});
  await ready();
  assert.equal(await page.locator('.wolf-sight,.hunting,.combat-fx').count(),0);
  for (const [art,title] of [['ep01&art=floating-valley','赤牙の荒狼'],['ep02&art=floating-hollow','銀爪の迅狼'],['ep04','月影の妖狼'],['ep05','白傷の大熊']]) {
    await check(art+'&demo=finale','.phase-demo-start');
    await page.locator('.phase-demo-start').click();
    assert.equal(await page.locator('.chief-name strong').textContent(),title);
    await page.locator('.field-ending').click();
    await ready();
    assert.equal(await page.locator('.chief-entrance,.field-ending').count(),0);
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await check('ep03&demo=finale&result=loss','.phase-demo-start');
  await page.locator('.phase-demo-start').click();
  assert.equal(await page.locator('.field-ribbon strong').textContent(),'戦闘敗北');
  assert.equal(await page.locator('.field-weather').isHidden(),true);
  await ready();
  assert.deepEqual(errors,[]);
  console.log('Battle forecasts, recovery, voice cues, enemy tells, four bosses, victory skip and reduced-motion defeat OK');
} finally {
  await browser.close();
}