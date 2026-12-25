import './cinema.css';
import {portrait,names} from './data';
import {breakfastShots} from './cinemaShots';
import {SpatialPlayer} from './spatial/player';
import type {Beat} from './spatial/types';
const room=new URL('../../assets/images/backgrounds/silver-fawn-inn/cinema/room.png',import.meta.url).href;
const table=new URL('../../assets/images/backgrounds/silver-fawn-inn/cinema/table.png',import.meta.url).href;
const door=new URL('../../assets/images/backgrounds/silver-fawn-inn/entrance/inn-morning-entrance.png',import.meta.url).href;
type Options={onClose:()=>void;onContinue:()=>void};
/** This adapter owns the moving scenery only. SpatialPlayer owns the entire conversation. */
export function playBreakfast(options:Options){
 const stage=new BreakfastStage();
 const beats=breakfastShots.map((s):Beat=>({
  id:s.id, text:s.text, speakerName:s.speaker?names[s.speaker]:'',duration:s.duration,
  actions:[{at:0,action:{type:'bgm',level:s.musicLevel??1}},
    ...(s.sfx?[{at:0,action:{type:'sound' as const,value:s.sfx}}]:[])],
 }));
 const player=new SpatialPlayer({
  title:'朝の食卓',background:room,actors:[],beats,
  preload:[table,door,...new Set(breakfastShots.flatMap(s=>s.cast.map(a=>portrait(a.id,a.expression,'scene1'))))],
 },{...options,readingLabel:'第一章　朝の食卓',
  onBeat:index=>stage.cut(index,player.root.querySelector('[data-spatial=skip]')?.getAttribute('aria-pressed')==='true'),
  onFrame:(index,elapsed)=>stage.camera(index,elapsed),
 });
 player.root.querySelector('.spatial-world')!.replaceChildren(stage.root);
 const close=document.createElement('button');
 close.dataset.spatial='close';
 close.textContent='タイトルへ';
 close.onclick=()=>{player.destroy();options.onClose()};
 player.root.querySelector('nav')!.append(close);
 return player;
}

class BreakfastStage {
 readonly root=document.createElement('div');
 private world?:HTMLElement;
 private retired=new Set<HTMLElement>();
 private reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 constructor(){
  this.root.className='cinema-root';
  this.root.innerHTML='<div class="cinema-stage"></div><div class="cinema-vignette"></div>';
 }
 cut(index:number,skip:boolean){
  const s=breakfastShots[index];
  this.root.dataset.shot=s.id;
  this.root.dataset.mood=s.mood;
  this.root.dataset.kind=s.kind;
  const next=document.createElement('div');next.className=`cinema-world cinema-shot-${s.kind}`;next.dataset.transition=s.transition;next.style.setProperty('--focus-x',`${s.camera.focusX??50}%`);next.style.setProperty('--focus-y',`${s.camera.focusY??50}%`);next.innerHTML=`<img class="cinema-room cinema-layer" data-depth=".3" src="${s.background==='entrance'?door:room}" alt="${s.background==='entrance'?'銀の小鹿亭の扉':'朝の銀の小鹿亭'}"><div class="cinema-light cinema-layer" data-depth=".65"></div><div class="cinema-cast cinema-layer" data-depth=".8"></div><img class="cinema-table cinema-layer" data-depth="1.2" src="${table}" alt="パンと野菜スープの食卓"><div class="cinema-steam cinema-layer" data-depth="1.4"><i></i><i></i><i></i></div><div class="cinema-dust cinema-layer" data-depth=".5">${Array.from({length:16},(_,i)=>`<i style="left:${(i*37)%100}%;top:${(i*19)%70}%;animation-delay:-${i*.7}s"></i>`).join('')}</div>`;
  for(const a of s.cast){const wrap=document.createElement('div');wrap.className=`cinema-person ${!s.focus||s.focus===a.id?'is-speaking':'is-listening'}`;wrap.dataset.character=a.id;wrap.dataset.expression=a.expression;wrap.style.left=`${a.x}%`;wrap.style.top=`${a.top??7}vh`;wrap.style.setProperty('--actor-height',`${(a.scale??1)*92}vh`);const img=new Image();img.src=portrait(a.id,a.expression,'scene1');img.alt=names[a.id];wrap.append(img);next.querySelector('.cinema-cast')!.append(wrap);if(!this.reduced&&!skip){if(a.pose==='enter')wrap.animate([{left:`${a.fromX??a.x+20}%`,opacity:0,scale:.94},{left:`${a.x}%`,opacity:1,scale:1}],{duration:1000,easing:'ease-out'});if(a.pose==='lean')wrap.animate([{translate:'0 4px',rotate:'0deg'},{translate:'-5px 0',rotate:'-1deg'}],{duration:500,fill:'forwards',easing:'ease-out'});if(a.pose==='react')wrap.animate([{translate:'0 0'},{translate:'0 -5px',offset:.4},{translate:'0 0'}],{duration:340})}}
  const stage=this.root.querySelector<HTMLElement>('.cinema-stage')!;for(const retired of this.retired){for(const animation of retired.getAnimations({subtree:true}))animation.cancel();retired.remove()}this.retired.clear();const old=this.world;stage.append(next);this.world=next;
  if(old){this.retired.add(old);const anim=old.animate([{opacity:1},{opacity:0}],{duration:this.reduced||skip||s.transition==='cut'?0:450,fill:'forwards'});void anim.finished.then(()=>{old.remove();this.retired.delete(old)}).catch(()=>{});}
  if(!this.reduced&&!skip){const frames=s.transition==='wipe'?[{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}]:s.transition==='dark'?[{opacity:0,filter:'brightness(0)'},{opacity:1,filter:'brightness(1)'}]:[{opacity:s.transition==='cut'?1:0},{opacity:1}];next.animate(frames,{duration:s.transition==='dark'?850:450,easing:'ease-out'});if(s.shake)stage.animate([{translate:'0 0'},{translate:'-3px 1px'},{translate:'3px 0'},{translate:'0 0'}],{duration:240});}
  this.root.dispatchEvent(new CustomEvent('ginka:cinema-line',{bubbles:true,detail:{shot:s.id,speaker:s.speaker,text:s.text,duration:s.duration}}));
 }
 camera(index:number,elapsed:number){
   const s=breakfastShots[index],t=Math.min(1,elapsed/s.duration),x=s.camera.fromX+(s.camera.toX-s.camera.fromX)*t,z=s.camera.fromZoom+(s.camera.toZoom-s.camera.fromZoom)*t;
   if(this.world&&!this.reduced)for(const layer of Array.from(this.world.querySelectorAll<HTMLElement>('.cinema-layer'))){const d=Number(layer.dataset.depth);layer.style.translate=`${x*d}px ${-t*d*3}px`;layer.style.scale=String(1+(z-1)*d)}
 }
}
