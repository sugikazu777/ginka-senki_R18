import type {BattleEvent, Pos} from '../engine/battle/api';

// Don't leave an exchange for another actor during a counter, level-up or turn change.
export function nextEnemy(events:BattleEvent[], start:number) {
  for(let i=start;i<events.length;i++){
    const e=events[i];
    if(e.type==='moved')return e.unit;
    if(e.type==='strike')return e.role==='active'?e.attacker:undefined;
    if(e.type!=='expGained' && e.type!=='intercepted')break;
  }
}

// The engine has resolved the entire enemy phase. Read positions from the
// displayed pieces, and only look ahead within this mover's own action.
export function nextTargets(events:BattleEvent[], start:number, mover:string, position:(id:string)=>Pos|undefined) {
  const points:Pos[]=[];
  for(let i=start;i<events.length;i++){
    const e=events[i];
    if(e.type==='moved'||e.type==='phaseStarted')break;
    if(e.type==='intercepted' && e.attacker===mover){
      const ward=position(e.target);
      if(ward)points.push(ward);
    }
    if(e.type==='strike'){
      if(e.attacker===mover && e.role==='active'){
        const target=position(e.target);
        if(target)points.unshift(target);
      }
      break;
    }
  }
  return points;
}

// Points are projected feet in map coordinates, ordered by priority. Reserve
// space above for the sprites and below for gauges, dialogue and commands.
export function enemyFrame(pan:Pos, width:number, scale:number, points:Pos[], route?:Pos[]) {
  const screen=(p:Pos)=>({x:pan.x+p.x*scale,y:pan.y+p.y*scale});
  const focus=points.map(screen);
  const from=route && route.length>=4?screen(route[0]):undefined;
  const to=focus.at(-1)!;
  const follow=from && Math.hypot(from.x-to.x,from.y-to.y)>155;
  const side=Math.max(100,scale*88);
  const top=Math.min(305,64+scale*150);
  const bottom=points.length>2?412:468;
  function shift(axis:'x'|'y',low:number,high:number) {
    const values=focus.map(p=>p[axis]);
    let min=low-values[0],max=high-values[0];
    // If the whole shot cannot fit at the player's zoom, keep the impact
    // visible and show as much of the attacker and flight path as possible.
    for(const value of values.slice(1)){
      if(low-value>max)return max;
      if(high-value<min)return min;
      min=Math.max(min,low-value);
      max=Math.min(max,high-value);
    }
    let drift=0;
    if(follow){
      const center=(low+high)/2;
      const delta=center-to[axis];
      const travel=to[axis]-from[axis];
      // Track a fraction of a long run. Leave a quiet zone near the centre.
      if(Math.abs(delta)>(high-low)*.09 && delta*travel<0)
        drift=Math.sign(delta)*Math.min(Math.abs(delta)*.48,Math.abs(travel)*.38);
      // At high zoom a runner may enter from outside the screen. Use the
      // available margin to pick it up sooner without losing the target.
      if(from[axis]<low && to[axis]<center)drift=Math.min(center-to[axis],low-from[axis]);
      if(from[axis]>high && to[axis]>center)drift=Math.max(center-to[axis],high-from[axis]);
    }
    if(min>0 || max<0){
      const inset=Math.min((max-min)/2,axis==='x'?90:45);
      return min>0?Math.max(min+inset,Math.min(drift,max)):Math.min(max-inset,Math.max(drift,min));
    }
    return Math.min(max,Math.max(min,drift));
  }
  return {x:pan.x+shift('x',side,width-side),y:pan.y+shift('y',top,bottom)};
}

// Use the recovery for a small lead-in, keeping the previous hit readable.
export function leadFrame(pan:Pos,width:number,scale:number,hit:Pos,next:Pos){
  const x=next.x*scale+pan.x, y=next.y*scale+pan.y;
  if(x>=64 && x<=width-64 && y>=40+100*scale && y<=490)return pan;
  const desired=enemyFrame(pan,width,scale,[next]);
  const limit=(v:number,d:number,low:number,high:number)=>
    Math.max(Math.min(0,low-v),Math.min(Math.max(0,high-v),d));
  return {
    x:pan.x+limit(hit.x*scale+pan.x,desired.x-pan.x,90,width-90),
    y:pan.y+limit(hit.y*scale+pan.y,desired.y-pan.y,130,482),
  };
}
