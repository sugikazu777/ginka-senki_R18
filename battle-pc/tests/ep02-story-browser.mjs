import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
const page=await browser.newPage({viewport:{width:1280,height:720}});
page.setDefaultTimeout(30000);
const errors=[];page.on('pageerror',e=>errors.push(String(e)));
page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
const key='ginka.ep02.v1', url=(process.env.EP02_BASE??'http://127.0.0.1:4218')+'/chapter02.html';
const shoot=async name=>{if(process.env.EP02_SHOTS)await page.screenshot({path:process.env.EP02_SHOTS+'/ep2-'+name+'.jpg'})};
const save=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const resume=async state=>{
await page.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify(s)),[key,state]);
await page.goto(url);await page.click('#resume')};
const beat=id=>page.waitForSelector('[data-beat="'+id+'"]');
const runUntil=async id=>{
const hits=await page.evaluate(async id=>{
const seen=new Set();
for(let i=0;i<1800;i++){
 const root=document.querySelector('[data-beat]');
 const here=root?.dataset.beat;
 if(here)seen.add(here);
 if(here===id||document.querySelector(id==='battle'?'iframe':'#complete:not([hidden])')&&['battle','done'].includes(id))return [...seen];
 if(here)window.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));
 await new Promise(r=>setTimeout(r,15));
}
throw Error('Stopped '+[...seen].slice(-3))
},id);console.log(id,hits.length,hits.filter(i=>/S02-04[1-5]|S05-03[12]|S06-010/.test(i)))};
try{
await page.goto(url);await page.click('#begin');await beat('S01-001');
await runUntil('S01-003');await page.waitForTimeout(900);console.log(await page.locator('.spatial-root').getAttribute('data-voice-state'));await shoot('talk');
await runUntil('S04-014');await shoot('choice');
await page.locator('dialog button').first().click();await beat('S04-015');await runUntil('battle');
const frame=page.frameLocator('iframe');
await frame.locator('.battle-bubble').waitFor();
const st=await save();
console.log(st.herbSide,st.mode,st.battleEvents);
assert.ok(await page.evaluate(async rules=>{
 const {engineFor}=await import('/src/campaign/encounter.ts');
 const {hollowReviewEngine}=await import('/src/campaign/hollowReview.ts');
 for(const herbSide of ['A','B']){
  const {core}=hollowReviewEngine(engineFor(rules).cfg,{herbSide});
  const state=core.createBattle(1,core.standardRoster(1),1);
  const {x,y}=state.stage.enemyBlock;
  for(const team of ['enemy','player']){
   const reach=core.reachable(state,{team,x:x-1,y,mov:10},{ignoreUnits:true});
   if([...reach.values()].some(t=>t.x===x&&t.y===y)!==(team==='player'))return false;
  }
  state.units.find(u=>u.team==='enemy').x=1;
  state.units.find(u=>u.team==='enemy').y=1;
  if(core.outcome(state)!=='lose')return false;
 }
 return true;
},st.rules));
const result=await page.evaluate(async st=>{
const {engineFor}=await import('/src/campaign/encounter.ts');
const {hollowReviewEngine}=await import('/src/campaign/hollowReview.ts');
const {createLabBattle}=await import('/src/engine/battle/lab-rules.ts');
const {battleCues}=await import('/src/ep02/defense.ts');
for(let seed=258;seed<260;seed++){
 const engine=hollowReviewEngine(engineFor(st.rules).cfg,st);
 const b=createLabBattle(engine,{stage:1,roster:engine.core.standardRoster(1),seed,chapterId:'ep02',battleId:'ep02-hollow'});
 const p=structuredClone(st),s=b.raw(),boss=s.units.find(u=>u.boss);
 const logs=[];
 for(let i=0;i<110&&!s.result;i++){
 const opts=b.legalActions();
 const score=c=>{
 if(!c.to)return -10000;
 const d=Math.abs(c.to.x-boss.x)+Math.abs(c.to.y-boss.y);
 const t=s.units.find(u=>u.uid===c.target);
 const D=(x,y)=>Math.abs(c.to.x-x)+Math.abs(c.to.y-y);
 if(c.unit==='eris')return (c.type==='skill'?230:0)-D(0,4)*20;
 if(c.type==='attack')return (t.boss?2000:t.ai==='charge'?1500:500)-d;
 if(s.turn===1)return c.unit==='lilia'?-D(3,2):-D(1,3);
 return -d*4-Math.abs(c.to.y-3);
 };
 const cmd=opts.sort((a,b)=>score(b)-score(a))[0];if(!cmd)break;
 const res=b.apply(cmd);
 logs.push(...battleCues(p,res.events,s.units.find(u=>u.id==='lilia').maxhp));
 }
 if(s.result==='win')return {p:{...p,labSnapshot:b.snapshot()},logs,seed,turn:s.turn};
}
},st);
if(!result)throw Error('no victory');
console.log(result.logs,result.seed,result.turn);
await resume(result.p);
await frame.getByText('物語へ進む').click();
await beat('BATTLE-015');await runUntil('S06-041');await page.waitForTimeout(950);await shoot('end');
await runUntil('done');assert.equal((await save()).mode,'clear');
assert.equal(st.herbSide,'A');
assert.equal(result.p.ch2_battle_healed,true);
assert.equal(result.p.belowHalf,true);
await resume({...st,mode:'adv',line:13,scene:4});
await beat('S04-014');await page.locator('dialog button').last().click();await beat('S04-016');
assert.equal((await save()).herbSide,'B');
for(const [firstChoice,id] of [['A','S02-043'],['B','S02-041'],[null,'S02-045']]){
 await resume({...st,mode:'adv',scene:2,line:40,firstChoice});await beat(id);
}
await resume({...st,mode:'adv',scene:5,line:30,ch2_battle_healed:false});await beat('S05-032');
await resume({...st,mode:'adv',scene:6,line:9,belowHalf:false});await beat('S06-011');
const total=await page.evaluate(async()=>{
 const {asset}=await import('/src/ep02/story.ts');
 const {default:files}=await import('/src/ep02/adopted.json');
 const ctx=new AudioContext(),keys=Object.keys(files);
 let done=0;
 async function load(){
  while(keys.length){
   const url=asset(keys.pop());
   if(url.includes('.webp')){const img=new Image();img.src=url;await img.decode()}
   else await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
   done++;
  }
 }
 await Promise.all(Array.from({length:4},load));await ctx.close();return done;
});
assert.equal(total,271);console.log('decoded',total);
assert.deepEqual(errors,[]);console.log('ep02 branches OK');
}finally{await browser.close()}