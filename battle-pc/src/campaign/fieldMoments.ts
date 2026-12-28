import type {Pos} from '../engine/battle/api';
import {feet} from './combatFx';
import {battlePose,faceOpponent} from './allyFacing';
import cart from '../../assets/images/collections/tactical-battle/field-life/cart.webp?url';
import startled from '../../assets/images/collections/tactical-battle/field-life/cart-alert.webp?url';
import lulu from '../../assets/images/collections/tactical-battle/field-life/lulu.webp?url';
import crouching from '../../assets/images/collections/tactical-battle/field-life/lulu-alert.webp?url';
import './fieldMoments.css';

export {cart};
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const distance=(a:Pos,b:Pos)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const move=(x:number,y:number)=>x+'px '+y+'px';

function prop(parent:HTMLElement,name:string,p:Pos){
  const el=document.createElement('span');
  el.className='field-prop '+name;
  el.setAttribute('aria-hidden','true');
  el.style.left=p.x+'px';
  el.style.top=p.y+'px';
  parent.append(el);
  return el;
}

function flight(node:HTMLElement,frames:Keyframe[],duration:number,delay:number){
  const anim=node.animate(frames,{duration,delay,fill:'both'});
  anim.onfinish=()=>node.remove();
}

// Coordinates are grid cells until the final projection. During enemy playback
// later actions already exist in the engine, so react to the path on screen.
export class FieldMoments {
  private shelters:Pos[]=[];
  private copse:Pos[]=[];
  private wagon?:Pos;
  private last=new Map<string,number>();
  // Preserve the tail of a burst across an ordinary HUD redraw only.
  drifting(){
    return Array.from(this.world.querySelectorAll<HTMLElement>('.pass-leaf,.apiary-bee,.hedge-bird,.battle-dust'));
  }
  clear(){
    this.drifting().forEach(el=>el.remove());
    this.last.clear();
  }
  constructor(private world:HTMLElement,private at:(p:Pos)=>Pos,private stage:number,private den?:Pos) {
    const art=stage===0?[cart,startled]:stage===1?[lulu,crouching]:[];
    for(const src of art){const img=new Image();img.src=src;}
  }
  ground(rows:string[],wagon:Pos|undefined,lastWatch:boolean){
    this.wagon=wagon;
    this.world.classList.toggle('last-watch',this.stage===2 && lastWatch);
    this.shelters=[];
    this.copse=[];
    this.last.clear();
    if(this.stage!==0 && this.stage!==4)return;
    rows.forEach((row,y)=>[...row].forEach((code,x)=>{
      if(this.stage===0 && code==='H')this.shelters.push({x,y});
      if(this.stage===4 && code==='F')this.copse.push({x,y});
    }));
  }
  nest(marker:HTMLElement){
    const guest=new Image();
    guest.className='den-lulu';
    guest.src=lulu;
    guest.alt='ルル';
    marker.append(guest);
  }
  private once(key:string,delay=1800){
    const now=performance.now();
    if(now-(this.last.get(key)??-Infinity)<delay)return false;
    this.last.set(key,now);
    return true;
  }
  approach(id:string,path:Pos[]){
    if(reduced.matches||!path.length)return;
    const p=path[path.length-1];
    if(this.stage===0 && id!=='archer'){
      if(this.wagon && path.some(t=>distance(t,this.wagon!)<=3) && this.once('cart')){
        const img=this.world.querySelector<HTMLImageElement>('.wagon:not([hidden]) > img');
        if(img){
          img.src=startled;
          img.animate([{translate:'0 0'},{translate:'-3px -3px',offset:.1},{translate:'-1px 0',offset:.22},
            {translate:'0 0'}],{duration:1150}).onfinish=()=>{img.src=cart;};
        }
      }
      const home=this.shelters.find(h=>path.some(t=>distance(h,t)<=3));
      if(home && this.once('birds',4200))this.flock(this.at(home));
    }
    if(this.stage===1 && this.den && path.some(t=>distance(t,this.den!)<=4) && this.once('den')){
      const den=this.world.querySelector('.hollow-animal');
      if(!den)return;
      const guest=den.querySelector<HTMLImageElement>('.den-lulu')!;
      guest.src=crouching;
      const huddle=(el:Element,dx:number,dy:number)=>el.animate([
        {translate:'0 0'},{translate:move(dx,dy),offset:.14},{translate:move(dx,dy),offset:.78},
        {translate:'0 0'}],{duration:1600,easing:'ease-in-out'});
      huddle(den.children[0],6,2);
      huddle(den.children[1],-15,-2);
      huddle(guest,7,4).onfinish=()=>{guest.src=lulu;};
    }
    if(this.stage===2){
      const trail=path.filter(t=>t.y>=9 || (t.x===4 && t.y>=7));
      if(trail.length && this.once('trail',680)){
        for(const [i,t] of trail.slice(-4).entries())this.rustle(this.at(t),i);
      }
    }
    if(this.stage===4 && (id==='armor'||id==='ingrid'))this.shake(p);
  }
  impact(id:string,point:Pos){
    if(reduced.matches)return;
    if(this.stage===3 && this.once('bees',1300))this.swarm(point);
    if(this.stage===4 && (id==='armor'||id==='ingrid')){
      const near=this.copse.find(t=>Math.hypot(this.at(t).x-point.x,this.at(t).y-point.y)<310);
      if(near)this.shake(near);
      else if(this.once('leaves'))this.leaves(point);
    }
  }
  private flock(p:Pos){
    for(let i=0;i<7;i++){
      const bird=prop(this.world,'hedge-bird',p);
      bird.style.setProperty('--beat',155+i%4*19+'ms');
      const x=126+i*27,y=-130-(i*53%110);
      flight(bird,[{translate:move(i*6,-20),opacity:0,scale:.5},
        {translate:move(10+i*9,-68-i*3),opacity:.94,offset:.19},
        {translate:move(x*.64,y*.8),opacity:.85,offset:.7},
        {translate:move(x,y),opacity:0,scale:.56}],1650+i*69,i*66);
    }
  }
  private rustle(p:Pos,index:number){
    for(const side of [-1,1]){
      const grass=prop(this.world,'trail-grass',{x:p.x+side*39,y:p.y+14});
      for(let i=0;i<9;i++){
        const blade=document.createElement('i');
        blade.style.cssText='left:'+(i*4)+'px;height:'+(13+i*13%21)+'px;rotate:'+(i-4)*11+'deg';
        grass.append(blade);
      }
      flight(grass,[{rotate:'0deg',opacity:0},{rotate:side*29+'deg',opacity:1,offset:.14},
        {rotate:-side*19+'deg',offset:.32},{rotate:side*10+'deg',offset:.52},
        {rotate:'-4deg',opacity:.78,offset:.75},{rotate:'0deg',opacity:0}],1080,index*72);
    }
  }
  private swarm(p:Pos){
    for(let i=0;i<12;i++){
      const bee=prop(this.world,'apiary-bee',p);
      const dir=i%3===1?-1:1, x=dir*(46+i*37%125), y=-(62+i*47%114);
      const frames=Array.from({length:17},(_,n)=>{
        const t=n/16;
        return {translate:move(x*t+Math.sin(t*14+i)*18,y*Math.sqrt(t)-18+Math.cos(t*21+i)*10),
          rotate:dir*Math.sin(i+t*16)*26+'deg',opacity:Math.min(1,t*7,(1-t)*3)};
      });
      flight(bee,frames,1230+i*44,i*26);
    }
  }
  // Use the same painting and projection as the raised board. A soft edge
  // keeps grass and rocks around the canopy stationary during the brief sway.
  private canopy(p:Pos){
    const ground=this.world.querySelector<HTMLElement>('.farm-ground');
    const art=ground?.querySelector('canvas');
    if(!art || !ground || !art.offsetWidth || !art.offsetHeight)return;
    const crown=document.createElement('canvas');
    crown.className='field-prop pass-oak';
    crown.setAttribute('aria-hidden','true');
    const x=p.x-104,y=p.y-205;
    crown.style.left=x+'px';
    crown.style.top=y+'px';
    const sx=art.width/art.offsetWidth,sy=art.height/art.offsetHeight;
    crown.width=Math.round(208*sx);
    crown.height=Math.round(190*sy);
    crown.getContext('2d')?.drawImage(art,Math.round((x-ground.offsetLeft-art.offsetLeft)*sx),
      Math.round((y-ground.offsetTop-art.offsetTop)*sy),crown.width,crown.height,0,0,crown.width,crown.height);
    this.world.append(crown);
    flight(crown,[0,-4,3,-2,1,-.5,0].map(deg=>({rotate:deg+'deg'})),900,0);
  }
  private shake(p:Pos){
    const near=this.copse.filter(t=>distance(t,p)<=4).sort((a,b)=>distance(a,p)-distance(b,p)).slice(0,2);
    for(const t of near){
      const k=t.x+','+t.y;
      if(!this.once(k))continue;
      const base=this.at(t);
      this.canopy(base);
      this.leaves({x:base.x,y:base.y-38});
    }
    if(!near.length && this.once('leaves'))this.leaves(this.at(p));
  }
  private leaves(p:Pos){
    for(let i=0;i<11;i++){
      const leaf=prop(this.world,'pass-leaf',p);
      const x=i*37%133-66, drift=i*43%142-42;
      flight(leaf,[{translate:move(x,-86),opacity:0},{translate:move(x+22,-104),opacity:1,offset:.15},
        {translate:move(x+drift*.4,-55),rotate:i*113+'deg',offset:.61},
        {translate:move(x+drift,46),opacity:0,rotate:i*155+'deg'}],1440+i*52,i*29);
    }
  }
  // Mirror just the current walk frame, without the nameplate or selection rings.
  crossing(node:HTMLElement,image:HTMLCanvasElement,onBridge:boolean){
    if(this.stage!==3 || reduced.matches)return;
    let pool=node.querySelector<HTMLCanvasElement>('.bridge-mirror');
    if(!onBridge){pool?.parentElement?.remove();return;}
    if(!pool){
      const holder=document.createElement('span');
      holder.className='bridge-pool';
      pool=document.createElement('canvas');
      pool.className='bridge-mirror';
      pool.width=192;pool.height=128;
      holder.append(pool);
      node.append(holder);
    }
    const c=pool.getContext('2d');
    if(!c)return;
    c.clearRect(0,0,192,128);
    c.drawImage(image,0,0,192,128);
  }
}

// Pair nearby survivors from their actual positions. Temporary poses never
// change the directions saved for battle, even if the ribbon is skipped.
export function standDown(world:HTMLElement,casualties:number){
  const heroes=Array.from(world.querySelectorAll<HTMLElement>('.piece.player[data-hero]:not([hidden])'));
  const turns:HTMLElement[]=[];
  const motion:Animation[]=[];
  const remaining=new Set(heroes);
  world.classList.add('stand-down');
  for(const node of heroes){
    const body=node.querySelector<HTMLElement>('.map-figure');
    if(!body)continue;
    motion.push(body.animate([{translate:'0 0'},{translate:'0 5px',rotate:'2deg',offset:.55},
      {translate:'0 2px'}],{delay:560,duration:410,easing:'ease-in-out'}));
    if(!remaining.delete(node))continue;
    const d=(n:HTMLElement)=>Math.round(Math.hypot(feet(n).x-feet(node).x,feet(n).y-feet(node).y));
    const other=[...remaining].sort((a,b)=>d(a)-d(b))[0];
    if(!other)continue;
    remaining.delete(other);
    for(const [hero,friend] of [[node,other],[other,node]]){
      const turn=document.createElement('span');
      turn.className='turned-ally after-battle';
      hero.insertBefore(turn,hero.querySelector('.map-figure'));
      turns.push(turn);
      faceOpponent(turn,battlePose(hero.dataset.hero!,feet(hero),feet(friend)));
      motion.push(turn.animate([{translate:'-50% 0'},{translate:'-50% '+(casualties?6:3)+'px',offset:.58},
        {translate:'-50% '+(casualties?4:0)+'px'}],{delay:960,duration:360,fill:'forwards'}));
    }
  }
  const turnTimer=window.setTimeout(()=>world.classList.add('look-back'),960);
  return ()=>{
    clearTimeout(turnTimer);
    world.classList.remove('stand-down','look-back');
    motion.forEach(a=>a.cancel());
    turns.forEach(el=>el.remove());
  };
}
