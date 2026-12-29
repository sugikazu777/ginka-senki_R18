import {faceUrl} from './fieldFaces';
import type {Pos} from '../engine/battle/api';
import './guardCue.css';

// All positions are in projected map pixels, before camera pan and zoom.
// A guard already standing in the line of fire only needs a short step.
export function interceptPoint(home:Pos, ward:Pos, attacker:Pos):Pos {
  const x=attacker.x-ward.x, y=attacker.y-ward.y;
  const length=Math.hypot(x,y);
  if (!length) return home;
  const ux=x/length, uy=y/length;
  const dx=home.x-ward.x, dy=home.y-ward.y;
  const along=dx*ux+dy*uy;
  if (along>0 && along<length && Math.abs(dx*uy-dy*ux)<32) {
    const step=Math.min(18,(length-along)*.2);
    return {x:home.x+step*ux,y:home.y+step*uy};
  }
  // Leave a shield and a muzzle's width between the two sets of feet.
  const side=Math.sign(x) || (dx<0 ? 1 : -1);
  const reach=Math.max(-50,Math.min(54,Math.abs(x)-99));
  return {x:ward.x+side*reach,y:ward.y+Math.sign(y)*Math.min(58,Math.abs(y)*.84)};
}

// Link displayed positions, since the underlying battle has already resolved the enemy turn.
export function guardCue(world:HTMLElement, notice:HTMLElement, guard:HTMLElement, ward:HTMLElement,
  attacker:HTMLElement, line:string, block?:Pos) {
  const x=(node:HTMLElement)=>parseFloat(node.style.left);
  const y=(node:HTMLElement)=>parseFloat(node.style.top);
  const dx=x(guard)-x(ward), dy=y(guard)-y(ward);
  const layer=document.createElement('div');
  layer.className='guard-cue';
  layer.setAttribute('aria-hidden','true');
  layer.dataset.guard=guard.dataset.unit;
  layer.dataset.ward=ward.dataset.unit;
  layer.style.left=x(ward)+'px';
  layer.style.top=y(ward)+'px';
  ward.classList.add('guarded-now');
  function part(cls:string,left:number,top:number){
    const el=document.createElement('i');
    el.className=cls;
    el.style.left=left+'px';
    el.style.top=top+'px';
    layer.append(el);
    return el;
  }
  part('guard-halo',0,-9);
  const path=part('guard-thread',0,-20);
  path.style.width=Math.hypot(dx,dy)+'px';
  path.style.rotate=Math.atan2(dy,dx)+'rad';
  const bx=block?block.x-x(ward):dx, by=block?block.y-y(ward):dy;
  const side=x(attacker)>=x(ward)+bx?1:-1;
  const shield=part('guard-crest',bx+side*44,by-68);
  shield.style.setProperty('--side',String(side));
  for(let i=0;i<7;i++){
    const fleck=document.createElement('i');
    const angle=(i-3)*.51;
    fleck.style.setProperty('--dx',side*Math.cos(angle)*(28+i%3*12)+'px');
    fleck.style.setProperty('--dy',Math.sin(angle)*(35+i%2*19)+'px');
    shield.append(fleck);
  }
  world.append(layer);
  // In tight formations the shield would otherwise obscure a neighbouring HP value.
  const bars=Array.from(world.querySelectorAll('.map-hp'))
    .filter(e=>!block || (!ward.contains(e) && !guard.contains(e)))
    .map(e=>e.getBoundingClientRect());
  const origin=layer.getBoundingClientRect();
  const k=guard.getBoundingClientRect().width/guard.offsetWidth;
  const positions=block ? [[45,70],[52,65],[44,82]] : [[44,68],[22,68],[44,96],[44,43],[44,115],[10,70]];
  const offset=positions.find(([w,h])=>{
    const cx=origin.left+(bx+side*w)*k;
    const cy=origin.top+(by-h)*k;
    return !bars.some(b=>b.left<cx+26*k && b.right>cx-26*k && b.top<cy+28*k && b.bottom>cy-28*k);
  });
  if(offset){
    shield.style.left=bx+side*offset[0]+'px';
    shield.style.top=by-offset[1]+'px';
  }
  else shield.remove();
  const ribbon=document.createElement('span');
  ribbon.className='guard-caption';
  const copy=document.createElement('b');
  copy.textContent=line;
  ribbon.append(copy);
  function portrait(node:HTMLElement,mood:string){
    const hero=node.dataset.hero;
    if(!hero)return;
    const image=new Image();
    image.src=faceUrl(hero,mood);
    image.alt='';
    if(node===guard)ribbon.prepend(image);
    else ribbon.append(image);
  }
  portrait(guard,'resolve');
  portrait(ward,'worry');
  notice.replaceChildren(ribbon);
  const giveWay=side*Math.max(0,Math.min(77,72-side*bx));
  if (block) {
    guard.classList.add('intercepting');
    layer.classList.add('guard-step');
    part('guard-shadow',dx,dy);
  }
  const smooth=(p:number)=>{
    const t=Math.max(0,Math.min(1,p));
    return t*t*(3-2*t);
  };
  return {
    intercept:block && {
      // The strike canvas draws its contact effect 82px above the given point.
      impact:{x:block.x+side*45,y:block.y+12},
      pose(windup:number,after:number) {
        const advance=smooth((windup-.06)/.78);
        const retreat=smooth((after-.29)/.71);
        const t=advance-retreat;
        const lift=Math.sin(Math.PI*t)*(after>0?7:15);
        const mx=(bx-dx)*t+'px', my=(by-dy)*t+'px';
        guard.style.setProperty('--step-x',mx);
        guard.style.setProperty('--step-y',my);
        guard.style.setProperty('--step-lift',lift+'px');
        const back=(-giveWay*t)+'px '+(-Math.sign(by)*12*t)+'px';
        ward.style.setProperty('--give-way',back);
        ward.style.setProperty('--guard-label-x',-side*t*46+'px');
        layer.style.setProperty('--give-way',back);
        layer.style.setProperty('--shadow-step',mx+' '+my);
        if (windup>=.72) layer.classList.add('shield-raised');
      },
    },
    contact(hit:boolean,message:string){
      layer.classList.add(hit?'guard-hit':'guard-evade');
      copy.textContent=message;
    },
    finish(){
      if (block) {
        guard.classList.remove('intercepting');
        guard.style.removeProperty('--step-x');
        guard.style.removeProperty('--step-y');
        guard.style.removeProperty('--step-lift');
        ward.style.removeProperty('--give-way');
        ward.style.removeProperty('--guard-label-x');
      }
      ward.classList.remove('guarded-now');
      layer.remove();
      if(ribbon.isConnected)notice.textContent=copy.textContent;
    }
  };
}
