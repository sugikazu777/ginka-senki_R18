import type {SpatialScene,Performance,Cue,ActorSpec} from './types';
import {breakfastV4} from './breakfastV4';
import {cameraWide,cameraFocusTwo,characterPerform as act,characterEnter,characterExit,characterLookAt as look} from './presets';
const files=import.meta.glob('../../../assets/images/collections/inn-dining/dinner/*.png',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const asset=(name:string)=>files[`../../../assets/images/collections/inn-dining/dinner/${name}.png`];
const cue=(action:Cue['action'],at=0):Cue=>({at,action});
const sound=(value:string,at=0)=>cue({type:'sound',value},at);
const seated=(id:string,keys:string[]):Record<string,Performance>=>Object.fromEntries(keys.map((key,frame)=>[key,{atlas:asset(id),frame,posture:'sit',facing:'left'}]));
const base=(id:string)=>breakfastV4.actors.find(a=>a.id===id)!;
const newSeat=(id:string,name:string,x:number,y:number,height:number,keys:string[],layerDepth:number):ActorSpec=>({id,name,x,y,height,atlas:asset(id),facing:'left',layerDepth,performances:seated(id,keys),initialPerformance:keys[0]});
/** User supplied 第一章・第5場「いつもの食卓」. Dialogue is verbatim. */
export const dinnerScene:SpatialScene={
 title:'第五場 · いつもの食卓',background:asset('evening'),evening:true,fireplace:true,roomTone:true,uiSound:true,steam:{x:42,y:49,depth:80},
 ending:{title:'いつもの食卓、いつもの笑い声。',continueLabel:'夕食を終えて戦闘結果へ',closeLabel:'戦闘結果へ戻る'},
 props:[{id:'dinner-table',src:asset('table'),x:50,y:85,height:34,depth:78},{id:'turnips',src:asset('turnips'),x:70,y:63,height:12,depth:79}],
 actors:[
  {...base('fiona'),x:22,y:87,height:36,initialPerformance:'cup'},
  {...base('mina'),x:33,y:75,height:35,layerDepth:77,initialPerformance:'rest'},
  newSeat('serena','セレナ',47,74,35,['eat','lower','serious','speak','cup','smile'],77),
  newSeat('celia','セリア',65,75,35,['eat','smile','listen','tease','laugh','cup'],77),
  {...base('lilia'),x:60,y:88,height:36,layerDepth:89,initialPerformance:'exasperated'},
  newSeat('elis','エリス',81,86,36,['cup','lulu-reach','lulu-lift','lulu-calm','listen','eat'],87),
  {id:'landlady',name:'女将',atlas:asset('landlady'),x:95,y:69,height:46,facing:'left',visible:false,depth:true}
 ],
 beats:[
  {id:'homecoming',group:1,duration:2600,text:'',actions:[cameraWide(0),characterEnter('landlady',{x:96,y:68},{x:88,y:72},1600,200),sound('steps',250),sound('cup',1700)]},
  {id:'gift',group:1,duration:3300,speaker:'landlady',text:'ハンスさんから、今日のお礼ですって',lead:450,actions:[look('landlady','fiona'),act('fiona','surprise',1000)]},
  {id:'fiona-delight',group:1,duration:2300,speaker:'fiona',text:'まあ……！',lead:250,actions:[act('fiona','bashful'),sound('cup',400)]},
  {id:'mina-tease',group:2,duration:3400,speaker:'mina',text:'フィオナ、もうおかわりのこと考えてる？',lead:700,actions:[cameraFocusTwo('fiona','mina',1.24,800),act('mina','inspect'),act('mina','tease',650),act('fiona','lower'),characterExit('landlady',{x:98,y:70},1600),sound('spoon',400)]},
  {id:'fiona-shy',group:2,duration:2300,speaker:'fiona',text:'……わかりますか？',lead:350,actions:[act('fiona','bashful'),act('mina','rest')]},
  {id:'mina-laugh',group:2,duration:2200,speaker:'mina',text:'わかるよ！',lead:250,actions:[act('mina','laugh'),act('fiona','laugh',700)]},
  {id:'elis-lulu',group:3,duration:3500,speaker:'elis',text:'こら、ルル。熱いですよ',lead:1000,actions:[cue({type:'cameraFocus',ids:['serena','lilia','celia','elis'],zoom:1.12,duration:850}),act('elis','lulu-reach'),act('elis','lulu-lift',650),sound('cloth',650)]},
  {id:'serena-concern',group:3,duration:4200,speaker:'serena',text:'……でも、森の魔力は気になりますね',lead:650,actions:[act('serena','serious'),act('elis','listen',350),act('mina','turn',400),act('fiona','finished',450),act('celia','listen',450),act('lilia','straight',450),cue({type:'bgm',level:.18},900)]},
  {id:'lilia-tomorrow',group:3,duration:3200,speaker:'lilia',text:'ええ。明日、もう一度調べましょう',lead:500,actions:[act('lilia','straight'),act('serena','lower')]},
  {id:'celia-before',group:3,duration:2800,speaker:'celia',text:'そうしましょう。……でも、その前に',lead:350,actions:[act('celia','tease'),cue({type:'bgm',level:.65},350)]},
  {id:'celia-soup',group:3,duration:2900,speaker:'celia',text:'隊長、スープが冷めてしまうわ',lead:450,actions:[act('celia','tease'),act('lilia','crumb',1200)]},
  {id:'lilia-smile',group:3,duration:2700,speaker:'lilia',text:'……そうね。いただきましょう！',lead:450,actions:[act('lilia','exasperated',250),act('celia','smile'),act('elis','lulu-calm'),cue({type:'bgm',level:1})]},
  {id:'home',group:4,duration:4800,text:'',actions:[cameraWide(1800),act('fiona','eat',200),act('mina','rest',400),act('serena','eat',450),act('celia','eat',600),act('elis','eat',750),act('lilia','eat',700),sound('spoon',800),act('mina','tease',1300),act('fiona','laugh',1800),act('elis','lulu-calm',1900),act('lilia','exasperated',2200),act('celia','smile',2200),sound('cup',2300),cue({type:'fade',opacity:1,duration:1800},2900),cue({type:'bgm',level:.15},3100)]}
 ]
};
