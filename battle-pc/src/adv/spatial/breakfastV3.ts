import type {SpatialScene,Cue,Performance} from './types';
import {cameraWide,cameraFocusTwo,characterLookAt as look,characterLean as lean,characterEnter,characterPerform as act,ambientMotion} from './presets';
const files=import.meta.glob(['../../../assets/images/collections/silver-fawn-inn/spatial-v1/*-plain-v4.png','../../../assets/images/collections/silver-fawn-inn/spatial-v1/dining-*.png','../../../assets/images/collections/silver-fawn-inn/spatial-v3/*.png'],{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const asset=(name:string,v='v1')=>files[`../../../assets/images/collections/silver-fawn-inn/spatial-${v}/${name}.png`];
const cue=(action:Cue['action'],at=0):Cue=>({at,action});
const sound=(value:string,at=0)=>cue({type:'sound',value},at);
const duo=(retain:string)=>({mode:'duo' as const,retain,retainMs:1200});
const performances=(name:string,keys:string[],posture:'sit'|'stand'):Record<string,Performance>=>Object.fromEntries(keys.map((key,frame)=>[key,{atlas:asset(name,'v3'),frame,posture,facing:name==='fiona'?'right':frame<3?'left':'right'}]));
/** Experimental script only. The canonical scenario and the v2 staging are independent. */
export const breakfastV3:SpatialScene={
 title:'銀の小鹿亭 · 三杯目とパンくず',background:asset('dining-stage'),fireplace:true,
 layers:[{id:'door',src:asset('dining-door-open'),clip:'inset(0 0 0 83%)'}],
 props:[{id:'breakfast-table',src:asset('table','v3'),x:41,y:82,height:32,depth:78}],
 actors:[
  {id:'fiona',name:'フィオナ',atlas:asset('fiona-plain-v4'),x:27,y:83,height:40,facing:'right',performances:performances('fiona',['eat','surprise','bashful','laugh','watch','rest'],'sit'),initialPerformance:'eat'},
  {id:'mina',name:'ミーナ',atlas:asset('mina-plain-v4'),x:39,y:86,height:47,facing:'left'},
  {id:'lilia',name:'リリア',atlas:asset('lilia-plain-v4'),x:53,y:82,height:42,layerDepth:77,facing:'left',performances:performances('lilia',['reach','freeze','defend','straight','crumb','exasperated'],'stand'),initialPerformance:'defend'},
  {id:'celia',name:'セリア',atlas:asset('celia-plain-v4'),x:91,y:62,height:43,facing:'left',visible:false,depth:true}
 ],
 beats:[
  {id:'morning',group:1,duration:2400,text:'',actions:[ambientMotion(),cue({type:'camera',x:49,y:50,zoom:1.015,duration:2300}),look('mina','fiona'),look('lilia','fiona'),sound('cup',650)]},
  {id:'fiona',group:2,duration:2900,speaker:'fiona',text:'ふぅ……おいしかったです',lead:700,actions:[cameraFocusTwo('fiona','mina',1.24,800),act('fiona','eat'),sound('cup',100)]},
  {id:'mina',group:2,duration:2900,speaker:'mina',text:'フィオナ、それ三杯目だよ！？',lead:400,dialogue:duo('fiona'),actions:[look('mina','fiona'),lean('mina',1.3,0,350),cue({type:'pose',id:'mina',value:'lean'},350),act('fiona','surprise',750)]},
  {id:'fiona-reaction',group:2,duration:2800,speaker:'fiona',text:'あら……もうそんなに？',lead:650,dialogue:duo('mina'),actions:[look('fiona','mina'),act('fiona','surprise'),act('fiona','bashful',1000),lean('mina',0,700,500)]},
  {id:'bread',group:3,duration:3000,speaker:'mina',text:'……隊長も人のこと言えないね',lead:800,actions:[cue({type:'cameraFocus',ids:['fiona','mina','lilia'],zoom:1.16,duration:800}),cue({type:'pose',id:'mina',value:'stand'}),look('mina','lilia'),act('lilia','reach'),act('lilia','freeze',750),sound('cloth',750),act('fiona','watch')]},
  {id:'lilia',group:3,duration:3100,speaker:'lilia',text:'こ、これは午後の巡察に備えて！',lead:550,dialogue:duo('bread'),actions:[act('lilia','freeze'),look('lilia','mina'),act('lilia','defend',750),act('fiona','laugh',1000),cue({type:'expression',id:'mina',value:'bashful'},900)]},
  {id:'celia-entry',group:4,duration:4400,speaker:'celia',text:'おはよう。',lead:3300,actions:[cameraWide(800),cue({type:'layer',id:'door',visible:true}),sound('door'),characterEnter('celia',{x:91,y:62},{x:86,y:69},900,350),sound('steps',350),cue({type:'move',id:'celia',x:68,y:80,duration:1400},1250),sound('steps',1350),look('mina','celia',800),look('lilia','celia',800),act('lilia','straight',800),act('fiona','watch',800),look('fiona','celia',800),cue({type:'layer',id:'door',visible:false},2800),look('celia','lilia',2900)]},
  {id:'celia-question',group:4,duration:2900,speaker:'celia',text:'みんな、支度は進んでいる？',lead:750,actions:[cameraFocusTwo('lilia','celia',1.23,800),look('celia','lilia')]},
  {id:'lilia-ready',group:4,duration:2800,speaker:'lilia',text:'はいっ！ 準備は万全です！',lead:350,dialogue:duo('celia-question'),actions:[act('lilia','straight'),sound('cloth',100)]},
  {id:'crumb',group:4,duration:3800,speaker:'celia',text:'……その前に、パンくずを取ったほうがいいわね',lead:650,actions:[look('celia','lilia'),cue({type:'expression',id:'celia',value:'smile'}),lean('celia',.4,100,400),act('lilia','crumb',2100),act('fiona','bashful',2100),cue({type:'expression',id:'mina',value:'bashful'},2100)]},
  {id:'lilia-blush',group:4,duration:2700,speaker:'lilia',text:'……もう、セリア！',lead:600,dialogue:duo('crumb'),actions:[act('lilia','crumb'),act('lilia','exasperated',1000),lean('celia',0,0,400)]},
  {id:'celia-smile',group:4,duration:1800,speaker:'celia',text:'ふふっ',lead:200,actions:[look('celia','lilia'),cue({type:'pose',id:'celia',value:'lean'})]},
  {id:'closing',group:5,duration:2600,text:'',actions:[cameraWide(900),act('fiona','laugh'),look('mina','fiona'),cue({type:'pose',id:'mina',value:'lean'}),act('lilia','exasperated'),look('celia','lilia')]}
 ]
};


