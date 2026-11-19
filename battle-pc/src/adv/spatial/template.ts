import type {SpatialScene} from './types';
/** Copy this factory for another room/courtyard/training conversation. All positions are floor percentages. */
export function conversationTemplate(background:string,firstAtlas:string,secondAtlas:string):SpatialScene{
 return {title:'二人の会話',background,actors:[
  {id:'first',name:'人物A',atlas:firstAtlas,x:40,y:81,height:48,facing:'right'},
  {id:'second',name:'人物B',atlas:secondAtlas,x:70,y:81,height:48,facing:'left',visible:false}
 ],beats:[
  {id:'arrival',text:'',duration:2800,actions:[{at:0,action:{type:'enter',id:'second',from:{x:90,y:77},x:63,y:81,duration:2200}},{at:0,action:{type:'sound',value:'steps'}}]},
  {id:'greeting',speaker:'first',text:'おはよう。',lead:400,duration:3000,actions:[{at:0,action:{type:'camera',x:51,y:50,zoom:1.04,duration:1200}},{at:0,action:{type:'expression',id:'first',value:'smile'}}]},
  {id:'answer',speaker:'second',text:'いい朝ね。',duration:3000,actions:[{at:0,action:{type:'facing',id:'second',value:'left'}}]},
  {id:'departure',text:'',duration:3000,actions:[{at:0,action:{type:'exit',id:'second',x:95,y:77,duration:2200}}]}
 ]};
}
