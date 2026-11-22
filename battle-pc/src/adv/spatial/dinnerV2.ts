import type {SpatialScene,Performance,Cue} from './types';
import {dinnerScene as original} from './dinnerV1';
import {cameraWide,cameraFocusTwo,characterPerform as act,characterLookAt as look} from './presets';
const files=import.meta.glob('../../../assets/images/collections/inn-dining/lilia-reaction/*.png',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const atlas=files['../../../assets/images/collections/inn-dining/lilia-reaction/lilia-relief.png'];
const cue=(action:Cue['action'],at=0):Cue=>({at,action});
const sound=(value:string,at=0)=>cue({type:'sound',value},at);
const lilia:Record<string,Performance>=Object.fromEntries(Object.entries({watchLeft:0,watchCenter:1,relief:5,share:3,straight:4,crumb:4,exasperated:5,eat:5}).map(([key,frame])=>[key,{atlas,frame,posture:'sit',facing:frame<3?'left':'right'}]));
/** Evening direction v2. V1 and the canonical screenplay remain unchanged. */
export const dinnerScene:SpatialScene={...original,lighting:'hearth',musicMood:'homecoming',
 actors:original.actors.map(a=>a.id==='lilia'?{...a,performances:lilia,initialPerformance:'watchLeft'}:a),
 beats:original.beats.flatMap(b=>{
  const beat={...b,actions:[...b.actions],duration:b.duration+350};
  if(b.id==='homecoming')beat.actions=[cameraWide(0),...b.actions.slice(1),act('mina','sip',1500),act('fiona','eat',1600)];
  if(b.id==='mina-tease')beat.actions=[cameraFocusTwo('fiona','mina',1.22,1400),...b.actions.slice(1)];
  if(b.id==='elis-lulu')beat.actions=[cameraFocusTwo('serena','elis',1.13,1450),...b.actions.slice(1),sound('lulu',300)];
  if(b.id==='serena-concern')beat.actions=b.actions.map(c=>c.action.type==='bgm'?cue({type:'bgm',level:.78},c.at):c);
  if(b.id==='lilia-tomorrow')beat.actions=[...b.actions,act('serena','smile',1500),act('lilia','watchCenter',250)];
  if(b.id==='celia-before'){beat.group=4;beat.actions=[cameraFocusTwo('lilia','celia',1.17,1450),act('celia','listen'),act('celia','tease',600),cue({type:'bgm',level:.9},500)];}
  if(b.id==='celia-soup'||b.id==='lilia-smile')beat.group=4;
  if(b.id==='lilia-smile')return [beat,{id:'lilia-relief',group:4,duration:4600,text:'',actions:[
   act('mina','laugh'),act('fiona','laugh',150),act('elis','lulu-calm',200),act('serena','smile',300),
   cue({type:'cameraFocus',ids:['lilia'],zoom:1.27,duration:1800},350),
   act('lilia','watchLeft',350),look('lilia','fiona',350),act('lilia','watchCenter',1250),look('lilia','serena',1250),
   act('lilia','relief',2300),cue({type:'bgm',level:1},1600),
   act('celia','smile',2800),look('celia','lilia',2800),act('lilia','share',3400),look('lilia','celia',3400)
  ]}];
  if(b.id==='home'){beat.group=5;beat.duration=6500;beat.actions=[cameraWide(2400),act('fiona','eat',400),act('mina','rest',650),act('serena','eat',1000),act('elis','eat',1200),act('lilia','eat',1400),sound('spoon',1300),act('celia','smile',1500),act('elis','lulu-calm',2300),sound('cup',2700),cue({type:'fade',opacity:1,duration:2400},4000),cue({type:'bgm',level:.3},4300)];}
  return [beat];
 })
};
