import breakfastMusic from '../../../assets/audio/music/inn/breakfast-yue2-full/song.mp3?url';
import spoonAtlas from '../../../assets/video/events/silver-fawn-inn/motion-library/fiona/lower-rigid.webp?url';
import {breakfastV3} from './breakfastV3';
import {innDiningCast,diningFurniture,diningTableState} from './innDining';
import {characterPerform as act,characterLookAt as look} from './presets';
import type {SpatialScene,Cue,Performance} from './types';
const sound=(value:string,at=0):Cue=>({at,action:{type:'sound',value}});
const spoonLower:Performance={atlas:spoonAtlas,frame:0,posture:'sit',facing:'right',sequence:{columns:6,rows:5,frames:26,fps:24}};
const spoonReady:Performance={...spoonLower,sequence:{...spoonLower.sequence!,frames:1}};
const spoonContactMs=Math.round(25*1000/24);
/** Keep the v3 script and rhythm; add dining actions as a separate reusable layer. */
export const breakfastV4:SpatialScene={...breakfastV3,music:breakfastMusic,title:'銀の小鹿亭 · 食卓に流れる朝',...diningFurniture(),actors:innDiningCast(breakfastV3.actors).map(a=>a.id==='fiona'?{...a,performances:{...a.performances,spoonReady,spoonLower}}:a),beats:breakfastV3.beats.map(b=>{
 let actions=b.actions.map(c=>({...c,action:{...c.action}}));
 // Seated characters use native hand/head drawings, never standing poses or body tilts.
 actions=actions.filter(c=>!(['pose','lean'].includes(c.action.type)&&'id' in c.action&&['fiona','mina','lilia'].includes(c.action.id)));
 switch(b.id){
  case 'morning':actions=actions.filter(c=>c.action.type!=='camera');actions.push(diningTableState('meal'),act('fiona','spoonReady',1550),act('mina','rest',1600));break;
  case 'fiona':actions=actions.filter(c=>c.action.type!=='perform'&&c.action.type!=='sound'&&c.action.type!=='cameraFocus');actions.push(act('fiona','spoonLower'),sound('spoon',spoonContactMs),act('mina','inspect',1250));break;
  case 'mina':actions.push(act('mina','inspect'),act('mina','tease',400));break;
  case 'fiona-reaction':actions.push(act('mina','rest',1000));break;
  case 'bread':actions.push(act('mina','turn',150));break;
  case 'lilia':actions.push(act('mina','laugh',900));break;
  case 'celia-entry':actions.push(act('mina','turn',800),sound('cup',750));break;
  case 'celia-question':actions=actions.filter(c=>c.action.type!=='cameraFocus');actions.push({at:0,action:{type:'cameraFocus',ids:['fiona','mina','lilia','celia'],zoom:1.12,duration:800}});break;
  case 'crumb':actions.push(act('mina','laugh',2100));break;
  case 'closing':actions.push(act('fiona','cup',400),act('mina','rest',300),sound('cup',450),diningTableState('finished',700),{at:0,action:{type:'move',id:'celia',x:66.5,y:80,duration:800}},look('celia','lilia',900));break;
 }
 return {...b,actions};
})};
