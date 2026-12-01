import type {ActorSpec, Beat, Cue, SpatialScene} from '../adv/spatial/types';
import {diningAsset} from '../adv/spatial/innDining';
import {displayText} from '../adv/data';
import script from './inn-dialogue.json';
import durations from '../../assets/audio/dialogue/ep01/inn/duration.json';
import dusk from '../../assets/images/backgrounds/silver-fawn-inn/exterior/entrance-dusk.webp?url';
import wagon from '../../assets/images/backgrounds/silver-fawn-inn/exterior/wagon-side.webp?url';
import night from '../../assets/images/backgrounds/silver-fawn-inn/exterior/entrance-night.webp?url';
import still from '../../assets/images/event-cg/ep01/inn/a07-wagon-still.webp?url';
import beforeCloth from '../../assets/images/event-cg/ep01/inn/lilia-before-cloth.webp?url';
import clothReaction from '../../assets/images/event-cg/ep01/inn/lilia-receives-cloth.webp?url';
import dessert from '../../assets/images/event-cg/ep01/inn/sharing-honey-cakes-casual.webp?url';
import dining from '../../assets/images/collections/inn-dining/dinner/evening.png?url';
import biscuits from '../../assets/images/props/dining/biscuits.webp?url';
import road from '../../assets/images/backgrounds/berna/east-farm-evening.webp?url';
import supperMusic from '../../assets/audio/music/inn/dinner-yue2-full/song.mp3?url';
import quietMusic from '../../assets/audio/music/inn/lilia-night-02/lamp-after-rain-hushed.mp3?url';

import casualLilia from '../../assets/images/characters/lilia/actions/ep01-inn-casual.webp?url';
import dinnerBashful from '../../assets/images/characters/mina/actions/ep01-inn-dinner-bashful.webp?url';
import honeySmile from '../../assets/images/characters/lilia/actions/ep01-inn-honey-smile.webp?url';
import farewellNod from '../../assets/images/characters/lilia/actions/ep01-inn-farewell-nod.webp?url';
import departureWalk from '../../assets/images/characters/mina/actions/ep01-inn-departure-walk.webp?url';
import farewellWave from '../../assets/images/characters/mina/actions/ep01-inn-farewell-wave.webp?url';
import casualMina from '../../assets/images/characters/mina/actions/ep01-inn-casual.webp?url';
import armoredLilia from '../../assets/images/characters/lilia/actions/ep01-inn-road-armored.webp?url';
import armoredMina from '../../assets/images/characters/mina/actions/ep01-inn-road-armored.webp?url';

const voices=import.meta.glob('../../assets/audio/dialogue/ep01/inn/*.wav',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const foley=import.meta.glob(['../../assets/audio/sfx/ep01/inn/*.wav','../../assets/audio/sfx/inn/inn-foley-v1/runtime/{steps,cup,spoon,door,cloth}.wav'],{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const sounds=Object.fromEntries(Object.entries(foley).map(([path,url])=>[path.split('/').pop()!.slice(0,-4),url]));
const titles=['宿の灯り','荷馬車の脇で','ローザからの紹介状','二人の夕食','蜂蜜菓子と夜の玄関'];
const action=(a:Cue['action'],at=0):Cue=>({at,action:a});
const sound=(value:string,at=0)=>action({type:'sound',value},at);
const layer=(id:string,visible:boolean)=>action({type:'layer',id,visible});
const honeyTastePauseMs=1500;
const pose=(id:string,key:string,at=0)=>action({type:'perform',id,key},at);
const focus=(ids:string[],zoom:number)=>action({type:'cameraFocus',ids,zoom,duration:550});
const duck=(level:number)=>action({type:'bgm',level});
const cues:Record<string,Cue[]>={
 'inn-01-01':[sound('steps'),duck(.50),pose('mina','smile')],'inn-01-02':[pose('lilia','smile')],'inn-01-03':[pose('mina','surprise')],'inn-01-04':[layer('entrance',true),sound('steps'),pose('lilia','smile')],
 'inn-01-05':[sound('crate'),pose('mina','surprise')],'inn-01-06':[pose('lilia','worried')],
 'inn-02-01':[layer('before-cloth',true),duck(.18),sound('cloth')],'inn-02-02':[pose('lilia','surprise'),focus(['lilia'],1.08)],
 'inn-02-03':[layer('before-cloth',false),layer('cloth-reaction',true),pose('lilia','blush')],'inn-02-05':[sound('cloth'),action({type:'move',id:'mina',x:55,y:85,duration:500}),action({type:'perform',id:'mina',key:'serious'},510)],
 'inn-02-06':[layer('cloth-reaction',false)],'inn-02-07':[pose('mina','smile')],'inn-02-08':[pose('lilia','blush'),duck(.48)],
 'inn-02-12':[pose('lilia','smile')],'inn-02-15':[sound('crate')],'inn-02-19':[sound('paper')],
 'inn-03-01':[sound('paper'),pose('lilia','surprise')],'inn-03-06':[pose('lilia','smile'),sound('paper')],
 'inn-03-15':[pose('mina','smile')],'inn-03-18':[pose('lilia','serious')],'inn-03-19':[pose('mina','smile')],
 'inn-03-21':[sound('crate')],'inn-03-23':[sound('door',300)],
 'inn-04-01':[duck(.55),sound('spoon')],'inn-04-02':[sound('stew-bowl-set-down')],'inn-04-06':[pose('lilia','straight')],
 'inn-04-09':[pose('mina','tease'),sound('cup')],'inn-04-10':[duck(.23),pose('mina','rest'),sound('dining-chair-creak')],
 'inn-04-13':[pose('lilia','straight'),sound('spoon')],'inn-04-15':[pose('mina','tease')],
 'inn-04-17':[pose('mina','tease')],'inn-04-18':[pose('lilia','crumb')],
 'inn-04-20':[pose('lilia','exasperated')],'inn-04-21':[pose('mina','turn'),pose('mina','dinnerBashful',650)],
 'inn-04-22':[duck(.52)],'inn-04-23':[sound('cup'),action({type:'propState',id:'meal',state:'finished'})],
 'inn-05-01':[pose('lilia','eat'),sound('cup'),pose('lilia','honeySmile',honeyTastePauseMs)],'inn-05-04':[pose('mina','tease')],
 'inn-05-06':[pose('lilia','crumb')],'inn-05-09':[layer('dessert',true)],
 'inn-05-13':[layer('dessert',false),sound('spoon')],'inn-05-17':[layer('outside',true),action({type:'posture',id:'lilia',value:'stand'}),action({type:'posture',id:'mina',value:'stand'}),sound('door'),pose('lilia','smile'),pose('mina','smile')],
 'inn-05-23':[pose('mina','farewell')],'inn-05-24':[pose('lilia','farewellNod'),sound('steps-away',400),action({type:'exit',id:'mina',x:112,y:83,duration:2100,performance:'departureWalk'},350)],
};
export function innScene(index:number,actor:(id:string,x:number,y:number,close:boolean)=>ActorSpec):SpatialScene {
 const seated=index>=4;
 const name=localStorage.getItem('ginka.playerName')?.trim()||'従者';
 const people=[actor('lilia',seated?38:34,85,true),actor('mina',seated?62:64,85,true)];
 for(const a of people){
  if(index<=3){
   a.atlas=a.id==='lilia'?armoredLilia:armoredMina;
   if(index===2&&a.id==='mina')a.walkFrames={left:[0],right:[0]};
   for(const performance of Object.values(a.performances??{}))performance.atlas=a.atlas;
  }
  if(seated){
   const lilia=a.id==='lilia';
   a.height=60;
   a.atlas=lilia?casualLilia:casualMina;
   const frames:Record<string,number>=lilia?{eat:0,straight:2,crumb:1,exasperated:3}:{tease:1,rest:2,turn:3};
   a.performances=Object.fromEntries(Object.entries(frames).map(([key,frame])=>[key,{atlas:a.atlas,frame,posture:'sit' as const}]));
   a.performances.smile={atlas:a.atlas,frame:4,posture:'stand'};
   if(index===4&&!lilia)a.performances.dinnerBashful={atlas:dinnerBashful,frame:0,posture:'sit',sequence:{columns:4,rows:4,frames:16,fps:12}};
   if(index===5&&lilia)a.performances.honeySmile={atlas:honeySmile,frame:0,posture:'sit',sequence:{columns:4,rows:3,frames:12,fps:12}};
   if(index===5&&lilia)a.performances.farewellNod={atlas:farewellNod,frame:0,posture:'stand',sequence:{columns:4,rows:2,frames:8,fps:8}};
   if(index===5&&!lilia)a.performances.farewell={atlas:farewellWave,frame:0,posture:'stand',sequence:{columns:6,rows:2,frames:11,fps:9}};
   if(index===5&&!lilia)a.performances.departureWalk={atlas:departureWalk,frame:0,sequence:{columns:4,rows:4,frames:16,fps:18.67}};
   a.walkFrames={left:[5],right:[5]};
   a.initialPerformance=lilia?'straight':'rest';
  }
 }
 const invisible=(id:string,label:string):ActorSpec=>({...people[0],id,name:label,visible:false});
 const cast=[...people,invisible('youth','青年'),invisible('attendant',name),invisible('rosa','ローザの手紙')];
 const beats:Beat[]=script[index-1].map((r,i)=>{
  const voiced=r.actor!=='attendant'&&(r.actor!=='rosa'||localStorage.getItem('ginka.ep01.letterVoice')!=='off');
  const src=voiced?voices['../../assets/audio/dialogue/ep01/inn/'+r.id+'.wav']:undefined;
  const durationMs=src?((durations as Record<string,number>)[r.id]??0):0;
  const speaker=r.name==='青年'?'youth':r.actor;
  const prior=script[index-1][i-1];
  const lead=r.id==='inn-05-01'?honeyTastePauseMs:250;
  return {id:r.id,speaker,text:displayText(r.text,name),lead,duration:(lead-250)+Math.max(durationMs+550,1100+r.text.length*70),
   voice:src?{src,durationMs}:undefined,
   dialogue:prior?{mode:'duo',retain:prior.id}:undefined,
   focusIds:r.actor==='attendant'||r.actor==='rosa'?['mina','lilia']:[r.actor],actions:cues[r.id]??[]};
 });
 if(index===2)beats.unshift({
  id:'inn-a07',text:'',duration:550,clickReveal:{layer:'a07',readyAt:550},
  // The snap lasts 190 ms and the clasp 320 ms. Let the metal die away before the reveal.
  actions:[action({type:'silenceMusicNow'}),sound('leather-snap'),sound('clasp',200)]
 });
 if(index===2)beats[1].actions=[layer('a07',false),...beats[1].actions];
 if(index===5)beats.push({id:'inn-goodnight',text:'',duration:2300,timedCut:true,actions:[duck(.12),action({type:'fade',opacity:1,duration:1150},1050)]});
 return {title:titles[index-1],background:[road,wagon,dusk,dining,dining][index-1],
  actors:cast,beats,music:index===5?quietMusic:supperMusic,musicMood:'homecoming',evening:true,soundFiles:sounds,
  layers:index===1?[{id:'entrance',src:dusk}]:index===2?[{id:'a07',src:still},{id:'before-cloth',src:beforeCloth},{id:'cloth-reaction',src:clothReaction}]:index===5?[{id:'dessert',src:dessert},{id:'outside',src:night}]:[],
  props:seated?[{id:'meal',src:diningAsset(index===4?'table-meal':'table-finished'),states:{finished:diningAsset('table-finished')},x:50,y:97,height:43,depth:95},...(index===5?[{id:'cakes',src:biscuits,x:49,y:77,height:9,depth:97}]:[])]:[],
 };
}

/** Optional scenes after Mina has left. Only Lilia remains at the inn. */
export function returnVisitScene(place:'dining'|'entrance'):SpatialScene {
 const diningRoom=place==='dining';
 const lilia:ActorSpec={id:'lilia',name:'リリア',atlas:casualLilia,x:49,y:85,height:60,facing:'right',
  performances:{seated:{atlas:casualLilia,frame:2,posture:'sit'},standing:{atlas:casualLilia,frame:4,posture:'stand'},
   smile:{atlas:honeySmile,frame:0,posture:'sit',sequence:{columns:4,rows:3,frames:12,fps:12}}},
  initialPerformance:diningRoom?'seated':'standing'};
 const lines: [string,string,Cue[]][] = diningRoom ? [
  ['', '卓に戻ると、籠の底に蜂蜜菓子がひとつ残っていた。', []],
  ['lilia','女将さん、これを包んでいただけますか？　明日の楽しみにしたくて。',[pose('lilia','smile')]],
  ['', '女将は小さな紙を四角く折って、包みの口をきゅっとひねった。',[sound('paper')]],
  ['lilia','ありがとうございます。……朝のお茶に、きっと合いますね。',[]],
 ] : [
  ['', '玄関の戸を引くと、夜風が包み紙の端を鳴らした。',[sound('door')]],
  ['lilia','あら……。あなたまで、お散歩したいの？',[]],
  ['', 'リリアは浮いた紙の端をそっと折り込み、包みを両手で抱えて宿の灯りへ戻った。',[sound('paper')]],
 ];
 return {title:diningRoom?'明日のひと包み':'夜風のいたずら',background:diningRoom?dining:night,
  music:quietMusic,evening:true,actors:[lilia],soundFiles:sounds,
  props:diningRoom?[{id:'meal',src:diningAsset('table-finished'),x:50,y:97,height:43,depth:95},
   {id:'cakes',src:biscuits,x:49,y:77,height:9,depth:97}]:[],
  beats:lines.map(([speaker,text,actions],i)=>{
   const id=place+'-'+(i+1);
   const src=speaker?voices['../../assets/audio/dialogue/ep01/inn/'+id+'.wav']:undefined;
   const durationMs=(durations as Record<string,number>)[id]??0;
   return {id,speaker:speaker||undefined,text,actions,voice:src?{src,durationMs}:undefined,
    duration:Math.max(1400+text.length*80,durationMs+550)};
  })};
}
