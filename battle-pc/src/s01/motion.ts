import type {Pos} from './data';
export const STEP_MS=440;
export const walkStepMs=(id:string)=>id==='fiona'?530:STEP_MS;
export const ATTACK_MS=960;
export const HIT_AT=.62;
export type Pose={pos:Pos;frame:number;left:boolean;lift?:number};
export function facing(from:Pos,to:Pos){const dx=(to.x-from.x)-(to.y-from.y),dy=(to.x-from.x)+(to.y-from.y);return {back:dy<0,left:dx<0}}
/** Interpolate each legal path edge, never a straight line through obstacles. */
export function walkPose(path:Pos[],elapsed:number,heavy=false):Pose{
 if(path.length<2)return {pos:path[0],frame:8,left:false};
 const progress=Math.min(Math.max(0,elapsed/STEP_MS),path.length-1),edge=Math.min(Math.floor(progress),path.length-2),t=progress-edge;
 // Ease through each planted step, then carry the shield forward.
 const travel=heavy?t-.18*Math.sin(2*Math.PI*t)/(2*Math.PI):t;
 const a=path[edge],b=path[edge+1],dir=facing(a,b);
 return {pos:{x:a.x+(b.x-a.x)*travel,y:a.y+(b.y-a.y)*travel},frame:(dir.back?4:0)+Math.floor(progress*4)%4,left:dir.left};
}
export function attackFrame(progress:number){return progress<.20?8:progress<.46?9:progress<.73?10:11}
/** Exactly one impact, including when the browser skips across the hit frame. */
export async function timeline(duration:number,speed:()=>number,tick:(p:number)=>void,impact?:()=>void){
 let elapsed=0,last=performance.now(),hit=false;
 tick(0);
 await new Promise<void>(resolve=>{const next=(now:number)=>{
  // A stalled render must not erase an entire anticipation or contact pose.
  // Slow presentation under load; retain the same single logical impact.
  elapsed+=Math.min(80,Math.max(0,now-last))*speed();last=now;const p=Math.min(1,elapsed/duration);
  if(!hit&&p>=HIT_AT){hit=true;impact?.()}
  tick(p);if(p<1)requestAnimationFrame(next);else resolve();
 };requestAnimationFrame(next)});
}
