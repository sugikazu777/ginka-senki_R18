import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';

const cues = JSON.parse(readFileSync(new URL('../src/campaign/combatCues.json', import.meta.url), 'utf8'));

// Run against Vite with SLG_BASE=http://127.0.0.1:4219. Each tab has an isolated save.
const base = process.env.SLG_BASE ?? 'http://127.0.0.1:4219';
const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  for (const [episode,art,count] of [
    ['ep01','floating-valley',2],
    ['ep02','floating-hollow',3],
    ['ep03','floating-bridge',4],
    ['ep04','floating-apiary',5],
    ['ep05','floating-honey-pass',6],
    ['ep06','floating-forest-gate',6],
    ['ep07','floating-mist-ferry',6],
    ['ep08','floating-mountain-pass',6],
    ['ep09','floating-village',6],
    ['ep10','floating-marsh',6],
    ['ep11','floating-garden',6],
    ['ep12','floating-starfire',6],
    ['ep13','floating-golden-crossing',6],
  ]) {
    const p = await browser.newPage({viewport:{width:1672,height:941}});
    const errors = [];
    p.on('pageerror',err => errors.push(err.message));
    p.setDefaultTimeout(10000);
    const shot = async name => {
      if (process.env.SLG_SHOTS) await p.screenshot({path:process.env.SLG_SHOTS+'/'+episode+'-'+name+'.jpg',quality:94});
    };
    await p.goto(base+'/campaign-battle.html?story='+episode+'&art='+art);
    const cards = p.locator('#cards .card');
    await cards.first().waitFor();
    const scenery = await p.locator('#field').evaluate(el => getComputedStyle(el).backgroundImage);
    const moonlit = episode === 'ep12';
    assert.ok(scenery.includes(moonlit ? 'moonlit-valley' : 'east-farm-valley-panorama'), scenery);
    const valley = await p.locator('#field').evaluate(el => {
      const style = getComputedStyle(el, '::before');
      return style.transform !== 'none' && style.backgroundPositionX === '0%' && new DOMMatrixReadOnly(style.transform).a === -1;
    });
    assert.equal(valley, !moonlit);
    await p.locator('.farm-ground.raised-hollow canvas:first-child').waitFor({state:'attached'});
    assert.equal(await cards.count(),count);
    assert.equal(await p.locator('.card-portrait-window .portrait').count(),count);
    const wide = ['ep04','ep05','ep06','ep07','ep08','ep09','ep10','ep11','ep12','ep13'].includes(episode);
    const terrainInfo = p.locator('#terrain-info');
    const sun = p.locator('.farm-ground .forest-sunlight');
    assert.equal(await sun.count(),episode==='ep06' ? 1 : 0);
    const checkLight = async () => {
      if(episode!=='ep06') return;
      assert.ok(await sun.evaluate(layer=>{
        const a=layer.getBoundingClientRect(), b=layer.parentElement.getBoundingClientRect();
        return getComputedStyle(layer).pointerEvents==='none' &&
          ['x','y','width','height'].every(k=>Math.abs(a[k]-b[k])<1);
      }), 'sunlight follows the ground');
    };
    const checkSprings = async () => {
      const marks = p.locator('.spring-emblem');
      assert.equal(await marks.count(),episode === 'ep05' || episode === 'ep09' ? 2 : episode === 'ep06' || episode === 'ep08' || episode === 'ep10' || episode === 'ep13' ? 1 : 0);
      assert.equal(await p.locator('.spring-water').count(),episode === 'ep05' ? 2 : 0);
      assert.ok(await marks.evaluateAll(nodes => nodes.every(mark => {
        const a = mark.getBoundingClientRect();
        return getComputedStyle(mark).pointerEvents === 'none' &&
          [...document.querySelectorAll('.map-hp')].every(hp => {
            const b = hp.getBoundingClientRect();
            return a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom;
          });
      })));
    };
    await checkSprings();
    const layout = await p.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      const rail = box('#rail'), zoom = box('.map-zoom'), rewind = box('#rewind'), end = box('#end');
      const left = document.querySelector('#rail');
      const scale = innerHeight/900;
      return {
        font: getComputedStyle(left.firstElementChild).fontSize,
        transparent: getComputedStyle(left).backgroundColor === 'rgba(0, 0, 0, 0)' &&
          getComputedStyle(left).borderTopWidth === '1px',
        heights: [...left.children].map(b=>Math.round(b.getBoundingClientRect().height / scale)),
        aligned: Math.abs(rail.left-zoom.left)<1 && Math.abs(zoom.top-rail.bottom-8*scale)<1 &&
          rewind.bottom<end.top && end.bottom<=innerHeight && box('#cards').right<end.left,
      };
    });
    assert.deepEqual(layout,{font:'14px', transparent:true, heights:[85,77,77,77,77], aligned:true});
    await p.click('#danger-zone');
    assert.ok(await p.locator('.cell.in-danger').count()>0);
    await p.keyboard.press('d');
    assert.equal(await p.locator('.cell.in-danger').count(),0);
    for (const id of ['sound','fast']) {
      await p.click('#'+id);
      assert.equal(await p.getAttribute('#'+id,'aria-pressed'),'true');
      await p.click('#'+id);
      assert.equal(await p.getAttribute('#'+id,'aria-pressed'),'false');
    }
    await p.click('#field-menu');
    const opacity = p.locator('#grid-opacity');
    assert.ok(await opacity.isHidden());
    await p.click('#settings');
    assert.equal(await p.innerText('#panel-title'),'設定');
    assert.equal(await p.getAttribute('#settings','aria-pressed'),'true');
    assert.ok(await opacity.isVisible());
    assert.ok(await p.locator('#panel-content').isHidden());
    if (episode === 'ep13') {
      const lines = () => p.locator('.cell').first().evaluate(cell => getComputedStyle(cell).backgroundImage);
      const standard = await lines();
      assert.equal(await opacity.inputValue(),'50');
      assert.match(standard,/stroke-width='1' stroke-opacity='0.650'/);
      assert.notEqual(standard,'none');
      await opacity.press('Home');
      assert.equal(await lines(),'none');
      assert.equal(await p.innerText('#grid-value'),'非表示');
      await opacity.press('End');
      assert.equal(await opacity.inputValue(),'100');
      assert.match(await lines(),/stroke-width='2' stroke-opacity='1.000'/);
      await opacity.press('ArrowLeft');
      assert.equal(await opacity.inputValue(),'95');
      await p.click('#intel');
      assert.ok(await opacity.isHidden());
      assert.match(await p.innerText('#panel-content'),/敵残数/);
      await p.click('#settings');
      assert.equal(await opacity.inputValue(),'95');
      await p.click('#grid-reset');
      assert.equal(await lines(),standard);
    }
    await p.click('#units');
    assert.ok(await opacity.isHidden());
    assert.ok(await p.locator('#panel-content .unit-row').count()>count);
    await p.keyboard.press('Escape');
    assert.ok(await p.locator('#intel-panel').isHidden());
    await p.click('#help');
    assert.match(await p.innerText('#panel-content'),/危険範囲/);
    await p.click('#close-panel');
    await p.click('#conditions');
    assert.match(await p.innerText('#panel-content'),/勝利/);
    await p.click('#close-panel');
    assert.equal(await p.locator('#zoom-reset').innerText(),['ep11','ep12','ep13'].includes(episode) ? '39%' : episode === 'ep10' ? '43%' : episode === 'ep09' ? '52%' : episode === 'ep08' ? '42%' : episode === 'ep07' ? '36%' : episode === 'ep06' ? '55%' : wide ? '80%' : '100%');
    if (episode === 'ep01') {
      const boss = p.locator('.piece.boss[data-unit^="garda#"]');
      assert.equal(await boss.evaluate(el=>el.offsetWidth),230);
      assert.equal(await p.locator('.piece[data-unit^="bandit#"]').first().evaluate(el=>el.offsetWidth),138);
    }
    if (episode === 'ep02') {
      const boss = p.locator('.piece.boss[data-unit^="vera#"]');
      assert.deepEqual(await boss.evaluate(el=>[el.offsetWidth,parseFloat(el.style.marginTop)]),[224,12]);
      assert.equal(await p.locator('.piece[data-unit^="merc#"]').first().evaluate(el=>el.offsetWidth),142);
    }
    if (episode === 'ep07') {
      assert.equal(await p.locator('.cell').count(),176);
      assert.equal(await p.locator('.piece.enemy').count(),11);
      assert.match(await p.innerText('#conditions'),/後から現れる敵を含む/);
      assert.equal(await p.locator('.cell[aria-label*="吊り橋"]').count(),4);
      assert.equal(await p.locator('.cell[aria-label*="渓谷"][aria-label*="進入不可"]').count(),18);
      assert.match(await p.getAttribute('[data-cell="14,1"]','aria-label'),/狩人の家/);
      assert.match(await p.getAttribute('[data-cell="12,8"]','aria-label'),/木こり小屋/);
      assert.equal(await p.locator('[data-enemy-cell="10,3"] .map-hp').getAttribute('data-name'),'疾風鹿');
      await p.locator('[data-enemy-cell="10,3"] img').click();
      assert.match(await p.locator('#details img.enemy-portrait').getAttribute('src'),/base-cavalry/);
      await p.keyboard.press('Escape');
    }
    if (episode === 'ep13') {
      // Units stand forward of their tactical cell, including Rosa in the forest.
      const positions = {lilia:'1,6', mina:'0,5', elis:'0,6', fiona:'2,5', serena:'1,5', rosa:'2,6'};
      for (const [hero,cell] of Object.entries(positions)) {
        const offset = await p.locator('.piece.player[data-hero="'+hero+'"]').evaluate((piece,key) => {
          const tile = document.querySelector('[data-cell="'+key+'"]');
          return [piece.offsetLeft-tile.offsetLeft, piece.offsetTop-tile.offsetTop];
        },cell);
        assert.deepEqual(offset,[0,24],hero);
      }
      assert.equal(await p.locator('.cell').count(),176);
      assert.equal(await p.locator('.piece.enemy').count(),12);
      assert.equal(await p.locator('.cell.water[aria-label*="進入不可"]').count(),54);
      for (const bridge of ['石橋','木橋']) {
        assert.equal(await p.locator('.cell.bridge[aria-label*="'+bridge+'"]').count(),6);
      }
      assert.match(await p.innerText('#conditions'),/金枝の疾風鹿を撃破/);
      assert.match(await p.getAttribute('[data-cell="13,5"]','aria-label'),/回復の泉.*HP回復 20%/);
      assert.deepEqual(await p.locator('.farm-ground canvas:first-child').evaluate(c => [c.width,c.height]),[3344,2266]);
      const boss = p.locator('[data-enemy-cell="13,5"]');
      assert.equal(await boss.locator('.map-hp').getAttribute('data-name'),'金枝の疾風鹿');
      const deer = p.locator('[data-enemy-cell="13,4"]');
      assert.equal(await deer.evaluate(el=>el.offsetWidth),144);
      assert.deepEqual(await boss.evaluate(el=>[el.offsetWidth,parseFloat(el.style.marginLeft),parseFloat(el.style.marginTop)]),[230,-10,24]);
      assert.equal(await deer.evaluate(el=>el.offsetLeft-document.querySelector('[data-cell="13,4"]').offsetLeft),-24);
      // 角が張り出しても、奥の疾風鹿の胴をクリックできる。
      await deer.locator('img').click();
      assert.match(await p.locator('#details img.enemy-portrait').getAttribute('src'),/base-cavalry/);
      await p.keyboard.press('Escape');
      await boss.locator('.beast-clip').waitFor({state:'attached'});
      await boss.locator('img').click();
      assert.match(await p.locator('#details img.enemy-portrait').getAttribute('src'),/base-sieglinde/);
      await p.keyboard.press('Escape');
    }
    if (episode === 'ep12') {
      assert.equal(await p.locator('.cell').count(),176);
      assert.equal(await p.locator('.cell.forest').count(),84);
      assert.equal(await p.locator('.piece.enemy').count(),14);
      assert.match(await p.innerText('#conditions'),/敵の全滅/);
      assert.deepEqual(await p.locator('.farm-ground canvas:first-child').evaluate(c => [c.width,c.height]),[3344,2266]);
      for (const pos of ['6,2','7,6','10,4','12,8']) {
        const piece = p.locator('[data-enemy-cell="'+pos+'"]');
        assert.equal(await piece.locator('.map-hp').getAttribute('data-name'),'影狼');
        assert.match(await piece.locator('.beast-clip').evaluate(el=>getComputedStyle(el).filter),/230, 212, 255/);
      }
      await p.locator('[data-enemy-cell="6,2"] img').click();
      assert.match(await p.locator('#details img.enemy-portrait').getAttribute('src'),/base-wolf/);
      await p.keyboard.press('Escape');
    }
    if (episode === 'ep11') {
      assert.equal(await p.locator('.cell').count(),176);
      assert.equal(await p.locator('.piece.enemy').count(),15);
      assert.equal(await p.locator('.cell.house[aria-label*="石の祠"]').count(),6);
      assert.equal(await p.locator('.cell.bridge[aria-label*="石橋"]').count(),3);
      assert.match(await p.innerText('#conditions'),/苔冠の岩鎧獣を撃破/);
      const boss = p.locator('.piece.boss[data-unit^="margit#"]');
      assert.deepEqual(await boss.evaluate(el=>[el.offsetWidth,parseFloat(el.style.marginLeft),parseFloat(el.style.marginTop)]),[241,12,-2]);
      const anchor = await boss.locator('.map-hp').evaluate(el=>parseFloat(el.style.getPropertyValue('--hp-anchor')));
      assert.ok(Math.abs(anchor - 12) < .01);
      assert.deepEqual(await p.locator('.piece[data-unit^="knight#"]').evaluateAll(ns=>ns.map(n=>n.offsetWidth)),[150,150,150]);
      assert.match(await p.getAttribute('[data-cell="14,1"]','aria-label'),/苔の祭壇.*HP回復 10%/);
      assert.doesNotMatch(await p.getAttribute('[data-cell="14,1"]','aria-label'),/制圧/);
      assert.deepEqual(await p.locator('.farm-ground canvas:first-child').evaluate(c => [c.width,c.height]),[3344,2266]);
      for (const [pos,name] of [['14,1','苔冠の岩鎧獣'],['7,2','岩鎧獣'],['8,7','岩鎧獣']]) {
        const piece = p.locator('[data-enemy-cell="'+pos+'"]');
        assert.equal(await piece.locator('.map-hp').getAttribute('data-name'),name);
        await piece.locator('.beast-clip').waitFor({state:'attached'});
      }
      await p.locator('[data-enemy-cell="14,1"] img').click();
      assert.match(await p.locator('#details img.enemy-portrait').getAttribute('src'),/base-margit/);
      await p.keyboard.press('Escape');
    }
    if (episode === 'ep10') {
      assert.equal(await p.locator('.cell').count(),176);
      assert.equal(await p.locator('.cell.forest').count(),34);
      assert.equal(await p.locator('.cell.water[aria-label*="進入不可"]').count(),23);
      assert.equal(await p.locator('.piece.enemy').count(),13);
      assert.match(await p.innerText('#conditions'),/狐火の白姫を撃破/);
      const princess = p.locator('.piece.boss[data-unit^="odile#"]');
      assert.deepEqual(await princess.evaluate(el=>[el.offsetWidth,parseFloat(el.style.marginLeft),parseFloat(el.style.marginTop)]),[230,34,10]);
      assert.equal(await p.locator('[data-enemy-cell="11,2"]').evaluate(el=>el.offsetWidth),144);
      assert.match(await p.getAttribute('[data-cell="13,4"]','aria-label'),/白姫の泉.*HP回復 20%/);
      assert.deepEqual(await p.locator('.farm-ground canvas:first-child').evaluate(c => [c.width,c.height]),[3344,2266]);
      for (const [pos,name] of [['13,4','狐火の白姫'],['6,2','影狼'],['11,2','鬼火狐']]) {
        const piece = p.locator('[data-enemy-cell="'+pos+'"]');
        assert.equal(await piece.locator('.map-hp').getAttribute('data-name'),name);
        await piece.locator('.beast-clip').waitFor({state:'attached'});
      }
    }
    if (episode === 'ep09') {
      assert.equal(await p.locator('.cell').count(),176);
      assert.equal(await p.locator('.piece.enemy').count(),10);
      assert.match(await p.innerText('#conditions'),/10ターン生存/);
      assert.equal(await p.locator('.cell[aria-label*="廃屋"]').count(),8);
      assert.equal(await p.locator('.cell[aria-label*="石塀"][aria-label*="進入不可"]').count(),18);
      for (const pos of ['7,4','8,6']) {
        assert.match(await p.getAttribute('[data-cell="'+pos+'"]','aria-label'),/回復の泉/);
      }
      assert.deepEqual(await p.locator('.farm-ground canvas:first-child').evaluate(c => [c.width,c.height]),[3344,2266]);
    }
    if (episode === 'ep08') {
      assert.equal(await p.locator('.cell').count(),176);
      assert.equal(await p.locator('.piece.enemy').count(),14);
      assert.match(await p.innerText('#conditions'),/夕星の雪梟を撃破/);
      assert.match(await p.getAttribute('[data-cell="13,4"]','aria-label'),/回復の泉/);
      assert.match(await p.getAttribute('[data-cell="0,0"]','aria-label'),/岩山.*重装進入不可/);
      assert.equal(await p.locator('[data-enemy-cell="13,4"] .map-hp').getAttribute('data-name'),'夕星の雪梟');
      const owl = p.locator('.piece.boss[data-unit^="greta#"]');
      assert.deepEqual(await owl.evaluate(el=>[el.offsetWidth,parseFloat(el.style.marginLeft),parseFloat(el.style.marginTop)]),[140,-6,6]);
      const wolf = p.locator('.spring-wolf[data-enemy-cell="14,3"]');
      assert.deepEqual(await wolf.evaluate(el=>{
        const cell = document.querySelector('[data-cell="14,3"]');
        return [el.offsetLeft-cell.offsetLeft,el.offsetTop-cell.offsetTop];
      }),[62,-18]);
      await p.locator('[data-enemy-cell="13,4"] img').click();
      assert.match(await p.locator('#details img.enemy-portrait').getAttribute('src'),/face-greta/);
      await p.keyboard.press('Escape');
    }
    if (episode === 'ep06') {
      assert.equal(await p.locator('.piece.enemy').count(),16);
      assert.deepEqual(await p.locator('.farm-ground canvas:first-child').evaluate(c => [c.width,c.height]),[3344,2266]);
      await checkLight();
      const sample = () => sun.evaluate(c=>{
        const data = c.getContext('2d').getImageData(440,450,120,60).data;
        return data.reduce((sum,v,i)=>i%4===3 ? sum+v*(i+1) : sum,0);
      });
      const before=await sample();
      await p.waitForTimeout(360);
      assert.notEqual(await sample(),before,'leaf shadows should drift');
      await p.emulateMedia({reducedMotion:'reduce'});
      await sun.waitFor({state:'hidden'});
      await p.emulateMedia({reducedMotion:'no-preference'});
      await sun.waitFor({state:'visible'});
      assert.equal(await p.locator('.cell.wall').count(),78);
      assert.equal(await p.locator('[data-enemy-cell="8,1"]').count(),0);
      assert.match(await p.innerText('#conditions'),/石門の敵将を撃破/);
      assert.match(await p.getAttribute('[data-cell="8,1"]','aria-label'),/街道の石門/);
      assert.match(await p.getAttribute('[data-cell="7,9"]','aria-label'),/回復の泉/);
    }
    if (episode === 'ep05') {
      const boss = p.locator('.piece.boss[data-unit^="ingrid#"]');
      assert.deepEqual(await boss.evaluate(el=>[el.offsetWidth,parseFloat(el.style.marginLeft),parseFloat(el.style.marginTop)]),[235,-4,-30]);
      const bears = p.locator('.piece[data-unit^="armor#"]');
      assert.deepEqual(await bears.evaluateAll(nodes=>nodes.map(n=>n.offsetWidth)),[150,150,150]);
      assert.equal(await p.locator('.piece.enemy').count(),15);
      assert.equal(await p.locator('.cell').count(),176);
      assert.equal(await p.locator('.cell.fort[aria-label*="回復の泉"]').count(),2);
      const notice = await p.innerText('#notice');
      for (const child of ['img','.map-hp']) {
        await p.locator('[data-enemy-cell="6,9"] '+child).hover();
        assert.equal(await terrainInfo.locator('strong').innerText(),'回復の泉');
        assert.equal(await terrainInfo.locator('.recovery').innerText(),'HP回復 20%');
        assert.deepEqual(await terrainInfo.locator('div b').allTextContents(),['1','+2','+20']);
      }
      assert.equal(await p.innerText('#notice'),notice);
      await p.mouse.move(0,0);
      assert.ok(await terrainInfo.isHidden());
      assert.match(await p.textContent('#objective'),/白傷の大熊を撃破/);
      assert.match(await p.textContent('#defeat'),/味方が全員戦闘不能/);
      await cards.last().click();
      assert.match(await p.innerText('#details .unit-name'),/ローザ/);
      await p.keyboard.press('Escape');
    }
    if (episode === 'ep04') {
      assert.equal(await p.locator('.piece.enemy').count(),11);
      assert.equal(await p.locator('.cell').count(),176);
      assert.equal(await p.locator('.cell.house[aria-label*="木柵"]').count(),6);
      const altar = p.locator('.cell.throne[aria-label*="森の祭壇"]');
      assert.equal(await altar.count(),1);
      const boss = p.locator('.piece.boss[data-unit^="morgana#"]');
      assert.equal(await boss.getAttribute('data-enemy-cell'),await altar.getAttribute('data-cell'));
      assert.deepEqual(await boss.evaluate(el=>[el.offsetWidth,parseFloat(el.style.marginLeft),parseFloat(el.style.marginTop)]),[218,16,6]);
      assert.equal(await p.locator('.piece[data-unit^="mage#"]').first().evaluate(el=>el.offsetWidth),140);
      assert.match(await p.locator('#objective').textContent(),/敵を全て撃退/);
      assert.match(await p.locator('#defeat').textContent(),/味方が全員戦闘不能/);
      assert.equal(await p.locator('.cell.bridge').count(),5);
      for (const bridge of await p.locator('.cell.bridge').all()) {
        const r=await bridge.boundingBox();
        assert.ok(r.x>=0 && r.x+r.width<=1672 && r.y>=0 && r.y+r.height<=675);
      }
      await cards.last().click();
      assert.match(await p.locator('#details .unit-name').innerText(),/セレナ/);
      await p.keyboard.press('Escape');
    }
    const stats = await p.locator('#details .stats span').evaluateAll(items => items.map(e => {
      const {x,y} = e.getBoundingClientRect();
      return {x,y,label:e.firstChild.textContent};
    }));
    for (const [x,labels] of [[stats[0].x,['攻撃','守備','速さ','技量']],[stats[1].x,['魔防','射程','移動']]]) {
      assert.deepEqual(stats.filter(s=>s.x===x).sort((a,b)=>a.y-b.y).map(s=>s.label),labels);
    }
    assert.ok(stats[0].x < stats[1].x);
    await p.waitForTimeout(500);
    await shot('start');
    if (episode === 'ep03') {
      const bubble = p.locator('#battle-talk .battle-bubble');
      assert.match(await bubble.innerText(),/8ターン/);
      await bubble.waitFor({state:'detached'});
      const bridge = await p.locator('[data-cell="7,4"]').boundingBox();
      assert.ok(bridge.x > 0 && bridge.x+bridge.width < 1672 && bridge.y > 60 && bridge.y+bridge.height < 660);
    }
    await shot('map');
    await cards.first().click();
    assert.notEqual(await cards.first().locator('.card-portrait-window').evaluate(e=>getComputedStyle(e).clipPath),'none');
    await shot('select');
    const hpSizes = () => p.locator('.piece .map-hp').evaluateAll(nodes => nodes.map(node => {
      const {width,height} = node.getBoundingClientRect();
      return [Math.round(width),Math.round(height)];
    }));
    assert.ok(await p.locator('.piece.enemy .map-hp').evaluateAll(labels => {
      const card = getComputedStyle(document.querySelector('#cards .card b'));
      return labels.length > 0 && labels.every(label => {
        const style = getComputedStyle(label, '::before');
        const name = label.parentElement.querySelector('img').alt.replace(/\s+\d+$/, '');
        const track = label.querySelector('.enemy-hp-track');
        return label.dataset.name === name && style.content === JSON.stringify(name) &&
          style.fontFamily === card.fontFamily && style.fontWeight === card.fontWeight &&
          style.fontSize === '14px' && style.borderTopWidth === '0px' &&
          track.offsetWidth === 38 && track.offsetLeft > 0;
      });
    }), episode + ' enemy names should match party typography and precede the HP bar');
    const initialHp = await hpSizes();
    assert.ok(initialHp.length >= count);
    assert.ok(await p.locator('.piece .map-hp').evaluateAll(nodes => nodes.every(node =>
      node.getAttribute('aria-label').includes('HP ') &&
      node.querySelector('.hp-value').offsetWidth === 1 &&
      (!node.closest('.player') || (node.getBoundingClientRect().bottom < node.parentElement.getBoundingClientRect().bottom &&
        getComputedStyle(node,'::after').height === '7px'))
    )));
    for (let n=0;n<(['ep07','ep11','ep12','ep13'].includes(episode)?17:episode==='ep08'||episode==='ep10'?16:episode==='ep06'||episode==='ep09'?15:wide?12:10);n++) await p.click('#zoom-in');
    assert.equal(await p.locator('#zoom-reset').innerText(),'200%');
    await checkLight();
    await checkSprings();
    assert.deepEqual(await hpSizes(),initialHp);
    await p.click('#zoom-reset');
    for (let n=0;n<(wide?8:7);n++) await p.click('#zoom-out');
    assert.equal(await p.locator('#zoom-reset').innerText(),wide ? '27%' : '30%');
    await checkLight();
    await checkSprings();
    assert.deepEqual(await hpSizes(),initialHp);
    assert.ok(await p.isDisabled('#zoom-out'));
    const route = p.locator('.move-route');
    const tile = p.locator('.cell.reachable:not(.chosen)').first();
    await tile.hover();
    await route.waitFor({state:'attached'});
    assert.ok(await terrainInfo.isVisible());
    assert.equal(await terrainInfo.getAttribute('data-at'),await tile.getAttribute('data-cell'));
    assert.equal(await cards.first().getAttribute('aria-pressed'),'true');
    // The preview shares the board transform and never intercepts a click.
    assert.ok(await tile.evaluate(cell=>{
      const r=cell.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
      const line=document.querySelector('.move-route polyline');
      const end=line.points.getItem(line.points.length-1).matrixTransform(line.getScreenCTM());
      return Math.hypot(end.x-x,end.y-y)<1 && document.elementFromPoint(x,y).closest('.cell')===cell;
    }));
    await p.mouse.move(0,0);
    assert.equal(await route.count(),0);
    if (episode === 'ep03') {
      await p.emulateMedia({reducedMotion:'no-preference'});
      const start=await p.locator('.cell.chosen').getAttribute('data-cell');
      const goal=p.locator('.cell.reachable[data-cell="2,2"]');
      await goal.hover();
      const line=route.locator('polyline').first();
      const length=()=>line.evaluate(el=>el.points.numberOfItems);
      const pointCount=await length();
      assert.ok(pointCount>2);
      await goal.click();
      await p.mouse.move(0,0);
      await p.waitForFunction(n=>{
        const points=document.querySelector('.move-route polyline')?.points;
        return points && points.numberOfItems<n;
      },pointCount);
      await p.locator('.cell.arrived[data-cell="2,2"]').waitFor();
      assert.equal(await p.locator('.move-route,.step-dust').count(),0);
      await p.emulateMedia({reducedMotion:'reduce'});
      await p.keyboard.press('Escape');
      await p.locator(`.cell.chosen[data-cell="${start}"]`).waitFor();
      await goal.focus();
      assert.equal(await length(),pointCount);
      assert.equal(await route.evaluate(el=>el.getAnimations({subtree:true}).length),0);
      await goal.blur();
      assert.equal(await route.count(),0);
      assert.equal(await p.locator('#zoom-reset').innerText(),'30%');
    }
    // 敵の絵とHP表示のどちらからでも、選択中の味方を維持して個体を確認できる。
    const enemies = p.locator('.piece.enemy');
    const details = p.locator('#details');
    const allyPortrait = await details.locator('img.detail-portrait').getAttribute('src');
    const cardPortrait = await cards.first().locator('img.portrait').getAttribute('src');
    assert.notEqual(allyPortrait, cardPortrait, 'the angled portrait belongs to the detail panel only');
    for (const img of [details.locator('img.detail-portrait'), cards.first().locator('img.portrait')]) {
      await img.evaluate(node => node.decode());
    }
    const checkEnemy = async piece => {
      const sprite = piece.locator('img');
      const portrait = details.locator('img.enemy-portrait');
      assert.equal(await portrait.getAttribute('src'), await sprite.getAttribute('src'));
      assert.equal(await portrait.getAttribute('alt'), await sprite.getAttribute('alt'));
      assert.ok(await portrait.evaluate(async img => {await img.decode(); return img.naturalWidth > 0;}));
      assert.equal(await details.locator('.unit-gauges span').innerText(),
        'HP '+(await piece.locator('.map-hp').innerText()).split(' ').pop());
      assert.equal(await details.locator('.stats b').count(),7);
      assert.equal(await details.locator('meter').count(),1);
      assert.ok(await piece.evaluate(e => e.classList.contains('inspected')));
    };
    await enemies.first().locator('img').click();
    await checkEnemy(enemies.first());
    assert.equal(await cards.first().getAttribute('aria-pressed'),'true');
    await enemies.nth(1).locator('.map-hp').click();
    await checkEnemy(enemies.nth(1));
    await p.keyboard.press('Escape');
    assert.equal(await details.locator('img.detail-portrait').getAttribute('src'),allyPortrait);
    assert.equal(await cards.first().getAttribute('aria-pressed'),'true');
    await p.keyboard.press('Escape');
    await enemies.first().locator('img').click();
    await checkEnemy(enemies.first());
    assert.ok(await p.locator('.cell.enemy-threat').count() > 0);
    await shot('enemy');
    await enemies.first().locator('img').click();
    assert.equal(await details.locator('.enemy-portrait').count(),0);
    await p.click('#zoom-reset');
    assert.equal(await p.locator('#zoom-reset').innerText(),'100%');
    // Drag to the near edge at 100%. The painted tip must be intact and clear of the HUD.
    for (let i=0; i<5; i++) {
      await p.mouse.move(840,580);
      await p.mouse.down({button:'right'});
      await p.mouse.move(840,120,{steps:3});
      await p.mouse.up({button:'right'});
    }
    const edge = await p.locator('.farm-ground canvas:first-child').evaluate(c => {
      const rows = 256;
      const pixels = c.getContext('2d').getImageData(0,c.height-rows,c.width,rows).data;
      const last = pixels.findLastIndex((alpha,i) => i%4===3 && alpha>128);
      const blank = rows - 1 - Math.floor(last/(4*c.width));
      const box = c.getBoundingClientRect();
      return {blank, bottom:box.bottom-blank*box.height/c.height};
    });
    assert.ok(edge.blank > 0 && edge.blank < 256, 'plinth tip fits the canvas');
    assert.ok(edge.bottom > 0 && edge.bottom < (await p.locator('#notice').boundingBox()).y, 'plinth clears the HUD');
    await shot('plinth');
    if (episode === 'ep01') {
      // Isolated chapter save. Lilia defeats the first wolf, then the second downs Mina.
      await p.evaluate(async()=>{
        const {initial,episodeKey}=await import('/src/ep01/progress.ts');
        const {defaultRules}=await import('/src/campaign/encounter.ts');
        localStorage.setItem(episodeKey,JSON.stringify({...initial(),rules:defaultRules,scene:7}));
      });
      await p.goto(base+'/campaign-battle.html?story=ep01&battle=old');
      await cards.first().waitFor();
      await p.evaluate(()=>{
        const key='ginka.ep01.v1', save=JSON.parse(localStorage.getItem(key));
        const unit=id=>save.labSnapshot.state.units.find(u=>u.uid===id);
        Object.assign(unit('bandit#1'),{x:3,y:5,hp:1});
        Object.assign(unit('bandit#2'),{x:1,y:6,skl:100});
        unit('mina').hp=1;
        localStorage.setItem(key,JSON.stringify(save));
      });
      await p.emulateMedia({reducedMotion:'no-preference'});
      await p.reload();
      await cards.first().click();
      const wolf=p.locator('[data-unit="bandit#1"] img');
      await wolf.click();
      await wolf.click();
      await p.locator('[data-effect="scatter"]').waitFor();
      await p.locator('[data-unit="bandit#1"]').waitFor({state:'detached'});
      await p.click('#end');
      await p.locator('[data-effect="kneel"]').waitFor();
      const fallen=p.locator('#cards [data-uid="mina"]');
      assert.ok(await fallen.isDisabled());
      assert.match(await fallen.innerText(),/戦闘不能/);
      assert.match(await fallen.locator('.portrait').getAttribute('src'),/mina-relief\.webp/);
      await p.waitForFunction(()=>!document.querySelector('footer').inert);
      assert.equal(await p.locator('.combat-fx,[data-unit="mina"]').count(),0);
      assert.match(await fallen.innerText(),/戦闘不能/);
    }
    if (episode === 'ep02') {
      // Resume a battle with Mina down and Eris still available.
      await p.evaluate(async () => {
        const {initial,saveKey} = await import('/src/ep02/progress.ts');
        const {defaultRules} = await import('/src/campaign/encounter.ts');
        localStorage.setItem(saveKey,JSON.stringify({...initial(),rules:defaultRules,mode:'battle',scene:4}));
      });
      await p.goto(base+'/campaign-battle.html?story=ep02');
      await cards.first().waitFor();
      await p.evaluate(() => {
        const key='ginka.ep02.v1', state=JSON.parse(localStorage.getItem(key));
        Object.assign(state.labSnapshot.state.units.find(u=>u.id==='mina'),{alive:false,hp:0});
        // 仮移動先の隣に迅狼を置く。
        Object.assign(state.labSnapshot.state.units.find(u=>u.uid==='merc#1'),{x:5,y:3,hp:13});
        localStorage.setItem(key,JSON.stringify(state));
      });
      await p.reload();
      await cards.first().waitFor();
      assert.equal(await cards.count(),3);
      const down = cards.nth(1);
      assert.ok(await down.isDisabled());
      assert.match(await down.innerText(),/戦闘不能/);
      assert.match(await down.locator('.portrait').getAttribute('src'),/mina-relief\.webp/);
      assert.equal(await down.locator('.card-portrait-window canvas').count(),0);
      assert.match(await down.locator('.portrait').evaluate(e=>getComputedStyle(e).filter),/brightness\(0\./);
      assert.ok(await cards.last().isEnabled());
      await shot('down');
      await p.emulateMedia({reducedMotion:'reduce'});
      await cards.first().click();
      for (let n=0;n<5;n++) await p.click('#zoom-out');
      await p.locator('.cell.reachable[data-cell="5,4"]').click();
      const near = p.locator('.piece[data-enemy-cell="5,3"]');
      await near.locator('img').click();
      await checkEnemy(near);
      assert.match(await p.innerText('#notice'),/攻撃.*命中/);
      await enemies.nth(1).locator('img').click();
      await checkEnemy(enemies.nth(1));
      assert.match(await p.innerText('#notice'),/攻撃対象外/);
      await p.locator('#board').click({button:'right',position:{x:200,y:200}});
      assert.equal(await details.locator('.enemy-portrait').count(),0);
      assert.equal(await p.locator('.chosen[data-cell="5,4"]').count(),1);
      await near.locator('img').click();
      assert.match(await p.innerText('#notice'),/攻撃.*命中/);
      await near.locator('img').click();
      await p.locator('.piece[data-unit="lilia"].acted').waitFor();
    }
    if (episode === 'ep03') {
      await p.emulateMedia({reducedMotion:'no-preference'});
      const banner = p.locator('.phase-banner');
      assert.equal(await banner.count(),0);
      await p.evaluate(() => {
        window.phaseSounds = [];
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function(...args) {
          const phase = document.querySelector('.phase-banner');
          if (phase && args.length === 3) window.phaseSounds.push([phase.dataset.side, args[1], args[2]]);
          return start.call(this, ...args);
        };
      });
      await p.click('#end');
      for (const [side,label,turn] of [['enemy','敵フェーズ',1],['ally','味方フェーズ',2]]) {
        const phase = p.locator(`.phase-banner[data-side="${side}"]`);
        await phase.waitFor({timeout:20000});
        assert.equal(await phase.locator('strong').textContent(),label);
        assert.equal(await phase.locator('.phase-claws i').count(),side === 'enemy' ? 3 : 0);
        assert.equal(await phase.locator('.phase-petal').count() > 0,side === 'ally');
        assert.equal(await phase.locator('small').textContent(),'TURN 0'+turn);
        assert.equal(await p.innerText('#round'),label+'　'+turn);
      }
      await banner.waitFor({state:'detached'});
      assert.deepEqual(await p.evaluate(() => window.phaseSounds), [
        ['enemy', ...cues.phaseEnemy], ['ally', ...cues.phaseAlly],
      ]);
      await p.waitForFunction(()=>!document.querySelector('footer').inert);
      assert.match(await p.innerText('#remaining'),/行動可能/);
      await cards.first().click();
      await p.locator('.cell.reachable').first().waitFor();
    }
    if (episode === 'ep02' || episode === 'ep04') {
      // End turns in an isolated preview. Check both a lone arrival and a shared camera shot.
      await p.emulateMedia({reducedMotion:'reduce'});
      await p.goto(base+'/campaign-battle.html?story='+episode+'&art='+art);
      const ready = () => p.waitForFunction(() => !document.querySelector('footer').inert);
      for (let turn = 2; turn <= 4; turn++) {
        await p.click('#end');
        await ready();
        assert.equal(await p.innerText('#round'), '味方フェーズ　'+turn);
        assert.doesNotMatch(await p.innerText('#notice'), /姿を現した/);
      }
      const message = episode === 'ep02' ? '荒狼が姿を現した！' : '迅狼と黒狼が姿を現した！';
      const zoom = await p.innerText('#zoom-reset');
      if (episode === 'ep04') await p.emulateMedia({reducedMotion:'no-preference'});
      await p.click('#end');
      if (episode === 'ep04') {
        const cue = p.locator('.arrival-banner:not(.revealed)');
        await cue.waitFor({timeout:20000});
        assert.equal(await cue.innerText(),'新たな獣の気配がする……');
      }
      const banner = p.locator('.arrival-banner.revealed');
      assert.equal(await banner.innerText(),message);
      const marks = p.locator('.piece.enemy.arriving');
      assert.equal(await marks.count(),episode === 'ep02' ? 1 : 2);
      for (const piece of await marks.all()) {
        const r = await piece.boundingBox();
        assert.ok(Math.abs(r.x+r.width/2-836)<100 && Math.abs(r.y+r.height-433)<90);
      }
      await shot('arrivals');
      await ready();
      assert.equal(await p.innerText('#round'),'味方フェーズ　5');
      assert.equal(await p.innerText('#zoom-reset'),zoom);
      assert.ok((await p.innerText('#notice')).startsWith(message));
      assert.equal(await p.locator('.arrival-banner,.arriving').count(),0);
    }
    assert.deepEqual(errors,[]);
    console.log(episode,'OK');
    await p.close();
  }
  // The rehearsal uses the same command, event timer and rewind as normal play.
  const p=await browser.newPage({viewport:{width:1672,height:941}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/campaign-battle.html?story=ep06&art=floating-forest-gate&demo=moonwolf');
  await p.click('.phase-demo-start');
  const speaker=id=>p.locator('.field-exchange[data-speaker="'+id+'"]');
  await speaker('mina').waitFor();
  await speaker('eris').waitFor();
  await p.locator('.moonlit .gate-fire').waitFor();
  const boss=p.locator('[data-enemy-cell="8,1"] .map-hp');
  assert.equal(await boss.count(),0);
  assert.doesNotMatch(await p.innerText('#conditions'),/魔狼/);
  await speaker('lilia').waitFor();
  assert.equal(await boss.getAttribute('data-name'),'魔狼');
  assert.equal(await p.locator('.piece.boss[data-unit^="helga#"]').evaluate(el=>el.offsetWidth),224);
  await p.locator('.gate-skip').waitFor({state:'detached'});
  assert.equal(await p.locator('.gate-fire,.gate-sky').count(),0);
  assert.match(await p.innerText('#conditions'),/魔狼を撃破/);
  await p.click('#rewind');
  await p.click('dialog.rewind .accept');
  await p.locator('#field.valley-view').waitFor();
  assert.equal(await boss.count(),0);
  assert.doesNotMatch(await p.innerText('#conditions'),/魔狼/);
  await p.reload();
  await p.click('.phase-demo-start');
  await p.click('.gate-skip');
  await p.locator('#field.moonlit').waitFor();
  assert.equal(await boss.count(),1);
  assert.equal(await p.locator('.gate-fire,.gate-sky,.gate-skip,.field-exchange').count(),0);
  assert.deepEqual(errors,[]);
  console.log('ep06 moonrise OK');
  await p.close();
} finally {
  await browser.close();
}
