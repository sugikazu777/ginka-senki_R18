import type {Pos} from '../engine/battle/api';
import {attackSheet} from './combatFx';
import {attackSprite, enemyMotion} from './enemyMotions';

// Contact-free poses from the existing 4x4 sheets. Omit claw flashes,
// projectile frames and the hawk's dive. Duration is one visual stride.
type Gait = {cells:number[]; period:number; lift:number};
const gaits:Record<string,Gait> = {
  soldier: {cells:[0,1,2,3,4,6,7,8],period:335,lift:8},
  bandit:  {cells:[0,2,3,4,5,6,9],period:310,lift:10},
  merc:    {cells:[0,1,2,3,4,5,7],period:255,lift:11},
  mage:    {cells:[0,6,7,8,9,14],period:530,lift:14},
  archer:  {cells:[0,1,2,3,2,1],period:365,lift:14},
  armor:   {cells:[0,1,2,3,4,3,2,1],period:435,lift:4},
  garda:   {cells:[0,1,2,3,4,7,9],period:350,lift:10},
  vera:    {cells:[0,1,2,3,4,5,6],period:270,lift:12},
  morgana: {cells:[0,1,7,8,9,14],period:560,lift:15},
  ingrid:  {cells:[0,1,2,3,2,1],period:475,lift:4},
  helga:   {cells:[0,1,2,3,4,5],period:350,lift:9},
};

export const travelEase='cubic-bezier(.28,.12,.72,.88)';

export function beastStride(node:HTMLElement, route:Pos[], duration:number) {
  const id=node.dataset.beast;
  if(!id || route.length<2 || !duration)return;
  const gait=gaits[id], motion=enemyMotion(id);
  if(!gait || !motion || !attackSheet(motion.url).naturalWidth)return;
  const sprite=attackSprite(motion,id);
  sprite.className='beast-stride';
  const cycles=Math.max(1,Math.round(duration/gait.period));
  const timing={duration:duration/cycles,iterations:cycles,fill:'both'} as const;
  // A planted frame at either end. Only the artwork rises, not the gauge.
  sprite.animate([...gait.cells,gait.cells[0]].map(i=>({
    backgroundPosition:(i%4*100/3)+'% '+(Math.floor(i/4)*100/3)+'%',
    easing:'steps(1,end)',
  })),timing);
  sprite.animate([
    {translate:'0 0'}, {translate:'0 -'+gait.lift+'px'}, {translate:'0 0'},
  ],{...timing,easing:'ease-in-out'});
  // Use the exact path easing of the parent. At a bend the next leg may
  // face away from the final target; don't aim at it until arrival.
  sprite.animate(route.map((point,i)=>{
    const next=route[i+1];
    const dx=next?next.x-point.x:point.x-route[i-1].x;
    return {scale:dx>0?'-1 1':'1 1',easing:'steps(1,end)'};
  }),{duration,easing:travelEase,fill:'both'});
  node.insertBefore(sprite,node.querySelector('.map-hp'));
  return sprite;
}
