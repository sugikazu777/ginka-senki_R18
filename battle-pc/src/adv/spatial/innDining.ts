import type {ActorSpec,Performance,SpatialScene,Cue} from './types';
const files=import.meta.glob('../../../assets/images/collections/inn-dining/breakfast/*.png',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
export const diningAsset=(name:string)=>files[`../../../assets/images/collections/inn-dining/breakfast/${name}.png`];
const seated=(name:string,keys:Record<string,number>):Record<string,Performance>=>Object.fromEntries(Object.entries(keys).map(([key,frame])=>[key,{atlas:diningAsset(`${name}-seated`),frame,posture:'sit',facing:name==='fiona'?'right':name==='mina'?(frame===3||frame===4?'right':'left'):frame>=3?'right':'left'}]));
export const diningPerformances={
 fiona:seated('fiona',{eat:0,lower:1,surprise:2,finished:3,bashful:3,laugh:4,watch:3,cup:5,rest:3}),
 mina:seated('mina',{sip:0,inspect:1,tease:2,turn:3,laugh:4,rest:5}),
 lilia:seated('lilia',{eat:0,reach:1,freeze:2,defend:2,straight:3,crumb:4,exasperated:5})
};
/** A reusable three-seat table. Return fresh specs so a scene never mutates another scene. */
export function innDiningCast(cast:ActorSpec[]):ActorSpec[]{return cast.map(a=>{
 if(a.id==='fiona')return {...a,x:27,y:83,height:40,performances:diningPerformances.fiona,initialPerformance:'eat'};
 if(a.id==='mina')return {...a,x:41,y:74,height:39,layerDepth:77,performances:diningPerformances.mina,initialPerformance:'sip'};
 if(a.id==='lilia')return {...a,x:57,y:82,height:40,layerDepth:79,performances:diningPerformances.lilia,initialPerformance:'eat'};
 return a.id==='celia'?{...a,height:51}:{...a};
})}
export const diningTableState=(state:'meal'|'finished',at=0):Cue=>({at,action:{type:'propState',id:'breakfast-table',state}});
export const diningFurniture=():Pick<SpatialScene,'props'|'steam'|'fireplace'|'roomTone'|'uiSound'>=>({
 props:[{id:'breakfast-table',src:diningAsset('table-meal'),states:{meal:diningAsset('table-meal'),finished:diningAsset('table-finished')},initialState:'meal',x:41,y:82,height:32,depth:78}],
 steam:{x:34,y:48,depth:80},fireplace:true,roomTone:true,uiSound:true
});

