import type {SpatialScene,Action,Cue} from './types';
import {cameraWide,cameraFocusOne,cameraFocusTwo,characterLookAt,characterLean,characterReact,characterEnter,dialogueBubble,dialogueDuo,ambientMotion} from './presets';
const files=import.meta.glob(['../../../assets/images/collections/silver-fawn-inn/spatial-v1/*-plain-v4.png','../../../assets/images/collections/silver-fawn-inn/spatial-v1/dining-*.png','../../../assets/images/collections/silver-fawn-inn/spatial-v2/*.png'],{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const asset=(name:string,version='v1')=>files[`../../../assets/images/collections/silver-fawn-inn/spatial-${version}/${name}.png`];
const cue=(action:Action,at=0):Cue=>({at,action});
const expr=(id:string,value:'smile'|'surprise'|'bashful'|'calm',at=0)=>cue({type:'expression',id,value},at);
export const breakfastSpatial:SpatialScene={
 title:'銀の小鹿亭 · 朝の食卓',background:asset('dining-stage'),layers:[{id:'door',src:asset('dining-door-open'),clip:'inset(0 0 0 83%)'}],
 actors:[
  {id:'fiona',name:'フィオナ',atlas:asset('fiona-plain-v4'),actingAtlas:asset('fiona-breakfast','v2'),x:29,y:82,height:49,facing:'right'},
  {id:'mina',name:'ミーナ',atlas:asset('mina-plain-v4'),x:48,y:84,height:47,facing:'left'},
  {id:'lilia',name:'リリア',atlas:asset('lilia-plain-v4'),x:65,y:80,height:48,facing:'left'},
  {id:'celia',name:'セリア',atlas:asset('celia-plain-v4'),x:91,y:62,height:49,facing:'left',visible:false,depth:true}
 ],
 beats:[
  {id:'morning',group:1,duration:2300,text:'',actions:[cameraWide(),ambientMotion(),characterLookAt('mina','fiona'),characterLookAt('lilia','mina'),cue({type:'sound',value:'cup'})]},
  {id:'fiona',group:2,duration:3300,speaker:'fiona',text:'みんなで食べると、おいしくて……つい',lead:650,dialogue:dialogueBubble(),actions:[cameraFocusTwo('fiona','mina'),expr('fiona','smile'),characterLookAt('fiona','mina')]},
  {id:'mina',group:2,duration:3400,speaker:'mina',text:'フィオナ、それ三杯目じゃない？',lead:500,dialogue:dialogueDuo('fiona'),actions:[characterLookAt('mina','fiona'),cue({type:'move',id:'mina',x:44,y:84,duration:650}),characterLean('mina',2.2,650),expr('fiona','surprise',850),cue({type:'sound',value:'cloth'},650)]},
  {id:'fiona-reaction',group:2,duration:2900,speaker:'fiona',text:'あら……そうでしたか？',lead:550,dialogue:dialogueDuo('mina'),actions:[characterLookAt('fiona','mina'),expr('fiona','surprise'),expr('fiona','bashful',650),characterLean('mina',0,800),characterReact('fiona',100,350)]},
  {id:'lilia',group:3,duration:2900,speaker:'lilia',text:'ふふ、朝から元気ね',lead:500,dialogue:dialogueBubble(),actions:[cameraFocusOne('lilia',1.3),characterLookAt('lilia','fiona'),expr('lilia','smile'),expr('fiona','smile'),characterLean('lilia',.8,450),characterLean('lilia',0,1400)]},
  {id:'celia-entry',group:4,duration:5100,speaker:'celia',text:'みんな、出発の支度はできている？',lead:3150,dialogue:dialogueBubble(),actions:[cameraFocusOne('celia',1.25,1400),cue({type:'layer',id:'door',visible:true}),cue({type:'sound',value:'door'}),characterEnter('celia',{x:91,y:62},{x:87,y:69},950,350),cue({type:'move',id:'celia',x:78,y:82,duration:1250},1350),cue({type:'sound',value:'steps'},350),cue({type:'sound',value:'steps'},1350),characterLookAt('lilia','celia',700),characterLookAt('mina','celia',950),characterLookAt('fiona','celia',1200),cue({type:'layer',id:'door',visible:false},2850),cue({type:'facing',id:'celia',value:'front'},2650),characterLookAt('celia','lilia',3100),expr('celia','smile',3100)]},
  {id:'lilia-reaction',group:4,duration:3100,speaker:'lilia',text:'はい！ ……あっ、まだパンが',lead:400,dialogue:dialogueBubble(),actions:[cameraFocusTwo('lilia','celia',1.4),characterLookAt('lilia','celia'),expr('lilia','surprise'),characterReact('lilia',300,500),characterLookAt('lilia','fiona',1300),cue({type:'sound',value:'cloth'},300)]},
  {id:'celia-smile',group:4,duration:2500,speaker:'celia',text:'ふふ。慌てなくていいわ。',lead:350,dialogue:dialogueDuo('lilia-reaction'),actions:[characterLookAt('celia','lilia'),expr('celia','smile'),characterLean('celia',1,350),characterLookAt('lilia','celia'),expr('lilia','smile')]},
  {id:'celia-tea',group:4,duration:2300,speaker:'celia',text:'まずはお茶を飲んで。',lead:250,dialogue:dialogueBubble(),actions:[characterLean('celia',0,500),cue({type:'sound',value:'cup'},450)]},
  {id:'closing',group:5,duration:3000,text:'',actions:[cameraWide(1800),expr('fiona','smile'),expr('mina','smile'),expr('lilia','smile'),expr('celia','smile'),characterLookAt('fiona','mina'),characterLookAt('mina','fiona'),characterLookAt('lilia','celia'),characterLookAt('celia','lilia')]}
 ]
};

