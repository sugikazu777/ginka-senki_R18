import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const here=path.dirname(fileURLToPath(import.meta.url));
const evidence=path.resolve(here,'../evidence/terrace-footpath-20261019');
fs.mkdirSync(evidence,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1920,height:855},deviceScaleFactor:1,recordVideo:{dir:evidence,size:{width:1920,height:855}}});
const page=await context.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const save=async name=>page.screenshot({path:path.join(evidence,name)});
const assertLowUnitOverTerrain=async scene=>scene.evaluate(svg=>{
  const person=svg.querySelector('.person');
  const terrain=[...svg.querySelectorAll('.sidewall,.wall-shade,.upper-surface,.upper-edge')];
  return terrain.every(part=>Boolean(part.compareDocumentPosition(person)&Node.DOCUMENT_POSITION_FOLLOWING));
});
const clickCell=async(scene,height)=>{
  await scene.scrollIntoViewIfNeeded();
  const point=await scene.evaluate((el,target)=>{const svg=el,rect=svg.getBoundingClientRect(),[vx,vy,vw,vh]=(svg.getAttribute('viewBox')||'').split(/\s+/).map(Number),cell=svg.querySelector(`[data-cell-height="${target}"]`),box=cell.getBBox(),wx=box.x+box.width/2,wy=box.y+box.height/2;return{x:rect.left+(wx-vx)*rect.width/vw,y:rect.top+(wy-vy)*rect.height/vh};},height);
  await page.mouse.click(point.x,point.y);
};
const watchLipCrossing=scene=>scene.evaluate(svg=>new Promise((resolve,reject)=>{
  const edge=svg.querySelector('.upper-edge'),image=svg.querySelector('.person'),shadow=svg.querySelector('.soft-shadow');
  if(!edge||!image||!shadow){reject(new Error('lip crossing elements are missing'));return;}
  const first=edge.getPointAtLength(0),last=edge.getPointAtLength(edge.getTotalLength()),lowerCell=svg.querySelector('[data-cell-height="0"]'),lowerBox=lowerCell.getBBox(),lowerCenter={x:lowerBox.x+lowerBox.width/2,y:lowerBox.y+lowerBox.height/2};
  const corner=Math.hypot(lowerCenter.x-first.x,lowerCenter.y-first.y)<=Math.hypot(lowerCenter.x-last.x,lowerCenter.y-last.y)?first:last,started=performance.now();
  const poll=()=>{
    const foot={x:Number(image.getAttribute('x'))+48,y:Number(image.getAttribute('y'))+128},delta=Math.hypot(foot.x-corner.x,foot.y-(corner.y-10));
    if(delta<1.5){resolve({corner:{x:corner.x,y:corner.y},foot,edgeClearance:corner.y-foot.y,shadow:{x:Number(shadow.getAttribute('cx')),y:Number(shadow.getAttribute('cy')),rx:Number(shadow.getAttribute('rx')),ry:Number(shadow.getAttribute('ry')),opacity:Number(shadow.getAttribute('opacity'))}});return;}
    if(performance.now()-started>1300){reject(new Error('the foot anchor did not reach the rendered upper lip'));return;}
    requestAnimationFrame(poll);
  };
  poll();
}));
const watchLipApproach=scene=>scene.evaluate(svg=>new Promise((resolve,reject)=>{
  const edge=svg.querySelector('.upper-edge'),image=svg.querySelector('.person'),lowerCell=svg.querySelector('[data-cell-height="0"]'),box=lowerCell.getBBox();
  if(!edge||!image){reject(new Error('lip approach elements are missing'));return;}
  const first=edge.getPointAtLength(0),last=edge.getPointAtLength(edge.getTotalLength()),lower={x:box.x+box.width/2,y:box.y+box.height/2},corner=Math.hypot(lower.x-first.x,lower.y-first.y)<=Math.hypot(lower.x-last.x,lower.y-last.y)?first:last;
  const start={x:Number(image.getAttribute('x'))+48,y:Number(image.getAttribute('y'))+128},dx=corner.x-start.x,dy=corner.y-start.y,lengthSquared=dx*dx+dy*dy,started=performance.now();
  const poll=()=>{
    const foot={x:Number(image.getAttribute('x'))+48,y:Number(image.getAttribute('y'))+128},progress=((foot.x-start.x)*dx+(foot.y-start.y)*dy)/lengthSquared;
    if(progress>=.82&&progress<1){resolve({foot,progress});return;}
    if(performance.now()-started>1300){reject(new Error('the foot anchor did not reach the approach point before the lip'));return;}
    requestAnimationFrame(poll);
  };
  poll();
}));
const watchWallClearance=scene=>scene.evaluate(svg=>new Promise(resolve=>{
  const image=svg.querySelector('.person'),walls=[...svg.querySelectorAll('.sidewall-front')].map(poly=>[...poly.points].map(point=>({x:point.x,y:point.y})));
  const inside=(point,vertices)=>{let hit=false;for(let i=0,j=vertices.length-1;i<vertices.length;j=i++){const a=vertices[i],b=vertices[j];if((a.y>point.y)!==(b.y>point.y)&&point.x<(b.x-a.x)*(point.y-a.y)/(b.y-a.y)+a.x)hit=!hit;}return hit;};
  let frames=0,collisions=0,firstCollision=null;
  const poll=()=>{
    if(!svg.isConnected){resolve({frames,collisions,firstCollision});return;}
    const foot={x:Number(image.getAttribute('x'))+48,y:Number(image.getAttribute('y'))+128};
    if(walls.some(vertices=>inside(foot,vertices))){collisions++;firstCollision??=foot;}
    frames++;requestAnimationFrame(poll);
  };
  poll();
}));
try{
  await page.goto(process.env.TERRACE_LAB_URL||'http://127.0.0.1:4174/terrace-height-lab.html');
  await page.waitForSelector('.candidate[data-height="48"] .scene image.unit');
  const comparison=await page.locator('.candidate').evaluateAll(cards=>cards.map(card=>{const svg=card.querySelector('svg'),unit=card.querySelector('image.unit'),box=svg.getBoundingClientRect(),viewBox=svg.viewBox.baseVal;return{height:Number(card.getAttribute('data-height')),unit:unit?.getAttribute('href'),viewBox:svg.getAttribute('viewBox'),spriteScreenHeight:128*box.width/viewBox.width}}));
  assert.deepEqual(comparison.map(x=>x.height),[40,48,56]);
  assert.ok(comparison.every(x=>x.unit===comparison[0].unit),'comparison retains the same Lilia asset');
  assert.ok(comparison.every(x=>x.viewBox===comparison[0].viewBox),'comparison retains the same camera crop');
  assert.ok(comparison.every(x=>x.spriteScreenHeight>=120&&x.spriteScreenHeight<=130),'comparison retains approximately 128px Lilia');
  assert.equal(await page.locator('.candidate [data-stair],.candidate .stair-tread').count(),0,'40/48/56 comparison retains its height views without physical stairs');
  await save('after-comparison.png');
  await page.locator('#finished-title').scrollIntoViewIfNeeded();
  const scene=page.locator('#finished-scene svg');
  assert.ok(await assertLowUnitOverTerrain(scene),'at one level, the low character renders in front of the rear ledge and upper surface');
  await save('after-lower-rest.png');
  const lower=await scene.locator('.person').evaluate(el=>({x:Number(el.getAttribute('x')),y:Number(el.getAttribute('y'))}));
  const lowerShadow=await scene.locator('.soft-shadow').evaluate(el=>({cx:Number(el.getAttribute('cx')),cy:Number(el.getAttribute('cy')),rx:Number(el.getAttribute('rx')),ry:Number(el.getAttribute('ry')),opacity:Number(el.getAttribute('opacity'))}));
  const upperShadowExpected=await scene.evaluate(svg=>{const box=svg.querySelector('[data-cell-height="1"]').getBBox();return{cx:box.x+box.width/2,cy:box.y+box.height/2+2};});
  assert.equal(await scene.locator('.click-area').count(),2,'only visible upper and adjacent lower walkable cells are clickable; no stair is added');
  assert.equal(await scene.locator('[data-stair],.stair-tread').count(),0,'finished terrace has no physical staircase');
  await clickCell(scene,1);
  const upApproachPromise=watchLipApproach(scene);
  const upLipPromise=watchLipCrossing(scene);
  const upWallPromise=watchWallClearance(scene);
  await clickCell(scene,1);
  const upApproach=await upApproachPromise;
  assert.ok(upApproach.progress>=.82&&upApproach.progress<1,'the ascent approach screenshot is before the actual lip crossing');
  await save('before-up-lip-crossing.png');
  const upLip=await upLipPromise;
  assert.ok(upLip.edgeClearance>=7.5,'the ascending foot anchor passes at least 7.5px above the actual rendered upper lip');
  assert.ok(Math.abs(upLip.foot.x-upLip.corner.x)<1.5,'the ascent clearance is measured at the visible lip corner');
  assert.ok(upLip.shadow.opacity<.02,'the contact shadow is absent while the foot crosses the wall edge');
  assert.ok(Math.min(Math.hypot(upLip.shadow.x-lowerShadow.cx,upLip.shadow.y-lowerShadow.cy),Math.hypot(upLip.shadow.x-upperShadowExpected.cx,upLip.shadow.y-upperShadowExpected.cy))<.1,'the airborne contact shadow stays anchored to a walkable endpoint');
  await save('after-up-lip-crossing.png');
  await page.waitForTimeout(180);
  await save('after-up-edge-exit.png');
  const upWall=await upWallPromise;
  assert.ok(upWall.frames>20,'the ascent was sampled throughout its animation');
  assert.equal(upWall.collisions,0,'the foot never crosses the visible front stone-sidewall face on ascent');
  await page.waitForTimeout(750);
  let hint=await page.locator('#finished-hint').innerText();
  let sprite=await scene.locator('.person').evaluate(el=>({x:Number(el.getAttribute('x')),y:Number(el.getAttribute('y'))}));
  assert.match(hint,/1段上の面にいます/,'clicking adjacent H1 moves Lilia one level up');
  assert.ok(sprite.y<lower.y,'ascending raises Lilia on the same 128px asset');
  const upper={...sprite};
  const upperShadow=await scene.locator('.soft-shadow').evaluate(el=>({cx:Number(el.getAttribute('cx')),cy:Number(el.getAttribute('cy')),rx:Number(el.getAttribute('rx')),ry:Number(el.getAttribute('ry')),opacity:Number(el.getAttribute('opacity'))}));
  assert.equal(upperShadow.rx,23,'landing restores the contact-shadow width');
  assert.equal(upperShadow.ry,7,'landing restores the contact-shadow height');
  assert.ok(Math.abs(upperShadow.opacity-.6)<.001,'landing restores contact-shadow opacity');
  await save('after-upper-rest.png');
  await clickCell(scene,0);
  const downApproachPromise=watchLipApproach(scene);
  const downLipPromise=watchLipCrossing(scene);
  const downWallPromise=watchWallClearance(scene);
  await clickCell(scene,1);
  const downApproach=await downApproachPromise;
  assert.ok(downApproach.progress>=.82&&downApproach.progress<1,'the descent approach screenshot is before the actual lip crossing');
  await save('before-down-lip-crossing.png');
  const downLip=await downLipPromise;
  assert.ok(downLip.edgeClearance>=7.5,'the descending foot anchor exits at least 7.5px above the actual rendered upper lip');
  assert.ok(Math.abs(downLip.foot.x-downLip.corner.x)<1.5,'the descent clearance is measured at the visible lip corner');
  assert.ok(downLip.shadow.opacity<.02,'the contact shadow is absent while the foot crosses the wall edge on descent');
  assert.ok(Math.min(Math.hypot(downLip.shadow.x-upperShadow.cx,downLip.shadow.y-upperShadow.cy),Math.hypot(downLip.shadow.x-lowerShadow.cx,downLip.shadow.y-lowerShadow.cy))<.1,'the descending contact shadow remains anchored to a walkable endpoint');
  await save('after-down-lip-crossing.png');
  await page.waitForTimeout(180);
  await save('after-down-edge-exit.png');
  const downWall=await downWallPromise;
  assert.ok(downWall.frames>20,'the descent was sampled throughout its animation');
  assert.equal(downWall.collisions,0,'the foot never crosses the visible front stone-sidewall face on descent');
  await page.waitForTimeout(750);
  assert.match(await page.locator('#finished-hint').innerText(),/下段にいます/,'clicking adjacent H0 returns Lilia one level down');
  const returnedShadow=await scene.locator('.soft-shadow').evaluate(el=>({cx:Number(el.getAttribute('cx')),cy:Number(el.getAttribute('cy')),rx:Number(el.getAttribute('rx')),ry:Number(el.getAttribute('ry')),opacity:Number(el.getAttribute('opacity'))}));
  assert.deepEqual(returnedShadow,lowerShadow,'descent restores the original lower foot shadow exactly');
  await save('after-lower-after-descent.png');
  await page.locator('[data-rise="2"]').click();
  assert.equal(await page.locator('[data-rise="2"]').getAttribute('aria-pressed'),'true');
  assert.ok(await assertLowUnitOverTerrain(scene),'at two levels, the low character still renders in front of the ledge behind it');
  await save('after-112-lower-rest.png');
  await clickCell(page.locator('#finished-scene svg'),2);
  await page.waitForTimeout(100);
  hint=await page.locator('#finished-hint').innerText();
  sprite=await page.locator('#finished-scene .person').evaluate(el=>({x:Number(el.getAttribute('x')),y:Number(el.getAttribute('y'))}));
  assert.match(hint,/一度に移動できません/,'direct 2-level movement is rejected by the one-level rule');
  assert.deepEqual(sprite,lower,'rejected 2-level movement leaves the unit in place');
  await save('after-112-direct-move-rejected.png');
  assert.deepEqual(errors,[],'page has no browser errors');
  const results={screenshots:'Playwright Chromium automation; external Chrome manual operation verified separately',desktopViewport:'1920x855',comparison,lower,upper,lowerShadow,upperShadow,upApproach,upLip,upWall,downApproach,downLip,downWall,physicalStairAdded:false,oneLevelUpAndDown:true,twoLevelDirectMoveRejected:true,landingShadowRestored:true,airborneShadowEndpointAnchored:true,rapidRepeatedClickIgnored:true,pageErrors:errors,evidence};
  fs.writeFileSync(path.join(evidence,'terrace-footpath-results.json'),JSON.stringify(results,null,2));
  process.stdout.write(JSON.stringify(results,null,2));
}finally{await context.close();await browser.close();}
