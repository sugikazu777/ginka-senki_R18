import type {Unit} from '../engine/types';
import type {Pos} from '../engine/battle/api';
import './fieldLife.css';
import {battlePose, faceOpponent} from './allyFacing';
import {enemyDuration} from './enemyPace';

const beasts=import.meta.glob('../../assets/images/collections/tactical-battle/enemy-rest/*.webp',
  {eager:true,query:'?url',import:'default'}) as Record<string,string>;
const cache=new Map<string,Promise<boolean>>();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');

export function beastIdle(node:HTMLElement,id:string,index:number){
  const url=beasts['../../assets/images/collections/tactical-battle/enemy-rest/'+id+'.webp'];
  if(!url||reduced.matches)return;
  const bird=id==='archer';
  node.dataset.beast=id;
  if(!cache.has(id)){
    const img=new Image();
    img.src=url;
    cache.set(id,img.decode().then(()=>img.naturalWidth===1792 && img.naturalHeight===1792,()=>false));
  }
  void cache.get(id)!.then(ok=>{
    if(!ok||!node.isConnected)return;
    const base=node.querySelector('img');
    if(!base)return;
    function mount(){
      if(!node.isConnected||!base?.naturalWidth)return;
      const clip=document.createElement('span');
      clip.className='beast-clip';
      // Match the standing sprite's width, aspect and baseline inside the keying matte.
      const size=1024/(bird?672:816);
      clip.style.width=size*100+'%';
      clip.style.bottom=(base.naturalHeight/base.naturalWidth-size)*50+'%';
      clip.style.backgroundImage='url("'+url+'")';
      const cycle=enemyDuration(bird?3800:5500+index*131%920);
      if(bird)node.style.setProperty('--wing-cycle',cycle+'ms');
      clip.style.setProperty('--period',cycle+'ms');
      clip.style.setProperty('--delay',-((Number(document.timeline.currentTime)+index*1429)%cycle)+'ms');
      node.insertBefore(clip,node.querySelector('.map-hp'));
    }
    if(base.complete)mount();
    else base.addEventListener('load',mount,{once:true});
  });
}

export function condition(hp:number,max:number){
  return hp<=0?'down':hp*4<=max?'critical':hp*2<=max?'hurt':'well';
}

export function acknowledge(node:HTMLElement|null,other:HTMLElement|null,kind:'glance'|'bow'|'alarm'|'cheer'){
  if(reduced.matches||!node||node.hidden)return;
  const body=node.querySelector<HTMLElement>('.map-figure');
  if(!body)return;
  const dir=other && parseFloat(other.style.left)<parseFloat(node.style.left)?-1:1;
  if(kind==='glance' && other && node.dataset.hero){
    const at=(n:HTMLElement)=>({x:parseFloat(n.style.left),y:parseFloat(n.style.top)});
    const pose=battlePose(node.dataset.hero,at(node),at(other));
    if(pose.direction!==(body.dataset.facing??'back-right')){
      const turn=document.createElement('span');
      turn.className='turned-ally';
      node.insertBefore(turn,body);
      faceOpponent(turn,pose);
      const tilt=turn.animate([{rotate:'0deg'},{rotate:dir*2.3+'deg',offset:.32},{rotate:'0deg'}],{duration:670});
      tilt.onfinish=()=>turn.remove();
    }
  }
  const dy=kind==='bow'?5:kind==='alarm'?-4:kind==='cheer'?-3:1;
  const lean=kind==='glance'?3.2:kind==='bow'?2:1.6;
  body.animate([{rotate:'0deg',translate:'0 0'},
    {rotate:dir*lean+'deg',translate:'0 '+dy+'px',offset:.32},
    {rotate:dir*lean*.8+'deg',translate:'0 '+dy*.75+'px',offset:.55},
    {rotate:'0deg',translate:'0 0'}],{duration:kind==='glance'?740:510,easing:'ease-in-out'});
}

// Use displayed positions. During enemy playback the engine is already several actions ahead.
export function witness(world:HTMLElement,subject:HTMLElement,kind:'alarm'|'cheer',radius:number){
  const distance=(n:HTMLElement)=>Math.hypot(parseFloat(n.style.left)-parseFloat(subject.style.left),
    (parseFloat(n.style.top)-parseFloat(subject.style.top))*Math.SQRT2);
  Array.from(world.querySelectorAll<HTMLElement>('.piece.player:not([hidden])'))
    .filter(n=>n!==subject&&distance(n)<radius).sort((a,b)=>distance(a)-distance(b))
    .slice(0,2).forEach(n=>acknowledge(n,subject,kind));
}

export function stir(world:HTMLElement,point:Pos,kind:'grass'|'bridge'|'stone'|'gust'){
  if(reduced.matches)return;
  const stone=kind==='stone',bridge=kind==='bridge';
  for(let i=0;i<(kind==='gust'?10:bridge?2:4);i++){
    const bit=document.createElement('i');
    bit.className='ground-stir '+kind;
    const d=i%2?1:-1;
    bit.style.left=point.x+((i*13)%31-15)+'px';
    bit.style.top=point.y-3+'px';
    if(!bridge&&!stone)bit.style.background=['#e5c463','#98ba54','#cada78'][i%3];
    world.append(bit);
    const x=d*(16+i*4),height=(kind==='gust'?38:10)+i*8%17;
    bit.animate([{opacity:0,translate:'0 0'},{opacity:.94,translate:x*.47+'px -'+height+'px',rotate:d*80+'deg',offset:.34},
      {opacity:0,translate:x+'px 4px',rotate:d*188+'deg'}],{duration:stone?370:480+35*i,easing:'ease-out'}).onfinish=()=>bit.remove();
  }
}

export function terrainLife(cell:HTMLElement,stage:number,kind:string,code:string,x:number,y:number,byBridge:boolean){
  if(reduced.matches)return;
  const seed=(x*73+y*113)%37;
  const add=(name:string)=>{
    const item=document.createElement('i');
    item.className='local-life '+name;
    item.style.animationDelay=-seed*.39+'s';
    item.setAttribute('aria-hidden','true');
    cell.append(item);
  };
  if(kind==='water'){
    if(stage===2 || stage===3){
      add('current');
      if(byBridge)add('foam');
      if(seed%4===0)add('floating-leaf');
    }
  }else if(stage===0&&kind==='house'){
    add('hearth');
  }else if(kind==='forest'||code==='.'){
    if(seed%4===0)add('blades');
    if(stage===1&&seed%7===0)add('dew');
    if(stage>=3&&seed%3===1)add('wildflowers');
  }
}

export function posture(node:HTMLElement,u:Unit,hp:number){
  node.dataset.condition=condition(hp,u.maxhp);
  node.style.setProperty('--lean',(u.id==='fiona'?2:u.id==='lilia'?4:3)+'deg');
}
