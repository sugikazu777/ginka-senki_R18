import {placeBubbles, type Subject} from '../bubbleLayout';
import type {SpatialStage} from './stage';
/** Measure the full line once so the box stays still during typing and camera moves. */
export class DialogueBubbles{
 readonly previous=document.createElement('div');private animation?:Animation;
 private fullText='';
 private observer:ResizeObserver;
 private width=0;
 private height=0;
 constructor(private root:HTMLElement,private stage:SpatialStage,readonly current:HTMLElement){
  root.classList.add('story-bubbles');current.classList.add('story-current');this.previous.className='spatial-previous story-prior';this.previous.hidden=true;root.append(this.previous);
  this.observer=new ResizeObserver(()=>{
   if(root.clientWidth!==this.width||root.clientHeight!==this.height)this.placeForLine();
  });
  this.observer.observe(root);
 }
 show(text:string,speaker:string|undefined,prior?:{speaker:string;name:string;text:string}){
  if(this.root.classList.contains('reading-ui')){
   this.current.dataset.speaker=speaker??'';
   return;
  }
  this.fullText=text;
  this.previous.replaceChildren();this.previous.hidden=!prior;
  this.current.dataset.speaker=speaker??'';this.previous.dataset.speaker=prior?.speaker??'';
  if(prior){const name=document.createElement('b'),body=document.createElement('span');name.textContent=`${prior.name} · ひとつ前`;body.textContent=prior.text;this.previous.append(name,body)}
  this.animation?.cancel();
  this.placeForLine();
  if(speaker&&!this.current.hidden)this.reveal();
 }
 private placeForLine(){
  this.width=this.root.clientWidth;this.height=this.root.clientHeight;
  if(!this.fullText)return;
  // Measure with the actual font, name and wrap width before the first visible paint.
  const body=this.current.querySelector('span')!,partial=body.textContent,hidden=this.current.hidden;
  this.current.hidden=false;
  this.current.style.height='auto';
  body.textContent=this.fullText;
  this.fitLongLine(this.current,body);
  const priorBody=this.previous.querySelector('span');
  if(priorBody&&!this.previous.hidden)this.fitLongLine(this.previous,priorBody);
  this.current.style.height=this.current.offsetHeight+'px';
  this.layout();
  body.textContent=partial;
  this.current.hidden=hidden;
 }
 private fitLongLine(box:HTMLElement,body:HTMLElement){
  box.style.removeProperty('width');
  box.style.removeProperty('max-width');
  const text=document.createRange();
  text.selectNodeContents(body);
  const rows=text.getClientRects().length;
  if(rows<4)return;
  const original=box.offsetWidth;
  const active=box===this.current;
  const limit=active
   ?Math.min(original+144,Math.round(original*1.4),this.width-32)
   :Math.min(original+88,Math.round(original*1.28),this.width-32);
  if(limit<=original)return;
  box.style.maxWidth=limit+'px';
  // Give the active line reading room; keep the retained reply compact.
  for(let width=original;width<limit;){
   width=active?limit:Math.min(width+20,limit);
   box.style.width=width+'px';
   if(text.getClientRects().length<rows)return;
  }
  box.style.removeProperty('width');
  box.style.removeProperty('max-width');
 }
 reveal(){
  this.animation?.cancel();
  if(!this.stage.reduced)this.animation=this.current.animate([{opacity:0},{opacity:1}],{duration:180})
 }
 finish(){this.animation?.finish()}
 get animating(){return this.animation?.playState==='running'}
 pause(paused:boolean){if(paused&&this.animation?.playState==='running')this.animation.pause();else if(!paused&&this.animation?.playState==='paused')this.animation.play()}
 expirePrevious(){this.previous.hidden=true;}
 private layout(){
  const subjects:Subject[]=[];
  const protectedAreas:DOMRect[]=[];
  for(const actor of this.stage.actors.values()){
   if(actor.el.hidden)continue;
   const rect=actor.el.getBoundingClientRect();
   subjects.push({id:actor.id,rect});
   if(actor.avoidDialogue){
    const world=this.stage.world.getBoundingClientRect();
    const dx=actor.motion?(actor.motion.x-actor.x)*world.width/100:0;
    const dy=actor.motion?(actor.motion.y-actor.y)*world.height/100:0;
    protectedAreas.push(new DOMRect(rect.x+Math.min(0,dx)-10,rect.y+Math.min(0,dy)-10,rect.width+Math.abs(dx)+20,rect.height+Math.abs(dy)+20));
   }
  }
  placeBubbles(this.root,this.current,this.previous,subjects,protectedAreas);
 }
 destroy(){this.observer.disconnect();this.animation?.cancel();this.previous.remove()}
}
