import type {SpatialStage} from './stage';
type Rect={x:number;y:number;width:number;height:number};
const overlap=(a:Rect,b:Rect)=>Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));
/** Screen-space layout: camera motion never scales dialogue. Face rectangles and the other bubble are hard avoidance priorities. */
export class DialogueBubbles{
 readonly previous=document.createElement('div');private speaker?:string;private previousSpeaker?:string;private animation?:Animation;
 private fullText='';
 private stable=false;
 private observer:ResizeObserver;
 private width=0;
 private height=0;
 constructor(private root:HTMLElement,private stage:SpatialStage,readonly current:HTMLElement){
  this.previous.className='spatial-previous';this.previous.hidden=true;root.append(this.previous);
  this.observer=new ResizeObserver(()=>{
   if(this.stable&&(root.clientWidth!==this.width||root.clientHeight!==this.height))this.placeForLine();
  });
  this.observer.observe(root);
 }
 show(text:string,speaker:string|undefined,prior?:{speaker:string;name:string;text:string}){
  this.fullText=text;this.stable=this.root.matches('.episode-one,.episode-two');
  this.speaker=speaker;this.previousSpeaker=prior?.speaker;this.previous.replaceChildren();this.previous.hidden=!prior;
  this.current.dataset.speaker=speaker??'';this.previous.dataset.speaker=prior?.speaker??'';
  if(prior){const name=document.createElement('b'),body=document.createElement('span');name.textContent=`${prior.name} · ひとつ前`;body.textContent=prior.text;this.previous.append(name,body)}
  this.animation?.cancel();
  if(this.stable)this.placeForLine();else this.layout();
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
 followCamera(){if(!this.stable)this.layout()}
 reveal(){
  this.animation?.cancel();
  if(!this.stage.reduced)this.animation=this.current.animate(this.stable?[{opacity:0},{opacity:1}]:[{opacity:0,translate:'0 5px'},{opacity:1,translate:'0 0'}],{duration:180})
 }
 finish(){this.animation?.finish()}
 get animating(){return this.animation?.playState==='running'}
 pause(paused:boolean){if(paused&&this.animation?.playState==='running')this.animation.pause();else if(!paused&&this.animation?.playState==='paused')this.animation.play()}
 expirePrevious(){this.previous.hidden=true;this.previousSpeaker=undefined}
 private layoutInn(bodies:{id:string;r:Rect}[]){
  const width=this.root.clientWidth,height=this.root.clientHeight;
  const header=this.root.querySelector('.spatial-header')!.getBoundingClientRect();
  const toolbar=this.root.querySelector('.spatial-toolbar')!.getBoundingClientRect();
  const top=Math.ceil(header.bottom)+8,bottom=Math.floor(toolbar.top)-8;
  // Art-directed space beside Lilia in the two wagon reaction shots.
  if(this.root.dataset.beat==='inn-02-02'||this.root.dataset.beat==='inn-02-03'){
   const lowerY=Math.max(top,bottom-this.current.offsetHeight);
   for(const el of [this.current,this.previous]){
    if(el.hidden)continue;
    const current=el===this.current;
    const x=Math.max(8,Math.min(width*.095,width-el.offsetWidth-8));
    el.style.left=x+'px';el.style.top=(current?lowerY:top)+'px';
    el.dataset.tail=current?'up':'down';el.style.setProperty('--tail-x','50%');
    if(!current&&top+el.offsetHeight+16>lowerY)el.hidden=true;
   }
   return;
  }
  const occupied:Rect[]=[];
  // A full-frame illustration has different subject positions from its underlying sprites.
  const portrait=(id:string,x:number,w:number):{id:string;r:Rect}=>({id,r:{x:x*width,y:0,width:w*width,height}});
  if(this.root.querySelector(':is([data-layer=before-cloth],[data-layer=cloth-reaction]):not([hidden])'))bodies=[portrait('lilia',.13,.74)];
  if(this.root.querySelector('[data-layer=dessert]:not([hidden])'))bodies=[portrait('lilia',0,.4),portrait('mina',.6,.4)];
  for(const [el,id] of [[this.current,this.speaker],[this.previous,this.previousSpeaker]] as const){
   if(el.hidden||!id)continue;
   const subject=bodies.find(body=>body.id===id)?.r;
   const cx=subject?subject.x+subject.width/2:width*(id==='celia'?.5:.28);
   const w=el.offsetWidth,h=el.offsetHeight,x=Math.max(8,Math.min(width-w-8,cx-w/2));
   const above=(subject?.y??top)-h-10,below=subject?subject.y+subject.height+10:bottom-h;
   const candidates=[{ideal:above,tail:'down'},{ideal:below,tail:'up'}].map(({ideal,tail})=>{
    const rect={x,y:Math.max(top,Math.min(bottom-h,ideal)),width:w,height:h};
    let faces=0,bodyArea=0;
    for(const {r} of bodies){
     // Sprite cells are square with transparent margins on either side of the figure.
     const body={x:r.x+r.width*.24,y:r.y,width:r.width*.52,height:r.height};
     faces+=overlap(rect,{...body,height:r.height*.26});bodyArea+=overlap(rect,body);
    }
    return {rect,tail,faces,bodyArea,collision:occupied.some(box=>overlap(rect,box)>0),shift:Math.abs(rect.y-ideal)};
   });
   candidates.sort((a,b)=>Number(a.collision)-Number(b.collision)||a.faces-b.faces||a.bodyArea-b.bodyArea||a.shift-b.shift);
   const best=candidates[0];
   if(el===this.previous&&best.collision){el.hidden=true;continue}
   el.style.left=x+'px';el.style.top=best.rect.y+'px';el.dataset.tail=best.tail;
   el.style.setProperty('--tail-x',Math.max(14,Math.min(w-14,cx-x))+'px');
   occupied.push(best.rect);
  }
 }
 private layout(){
  const width=this.root.clientWidth,height=this.root.clientHeight,pad=16,top=Math.max(76,height*.105),bottom=height-70;
  const bodies=[...this.stage.actors.values()].filter(a=>!a.el.hidden).map(a=>{const r=a.el.getBoundingClientRect();return {id:a.id,r,face:{x:r.x+r.width*.36,y:r.y+r.height*.025,width:r.width*.28,height:r.height*.25}}});
  if(this.root.classList.contains('inn-return')){this.layoutInn(bodies);return}
  const speakerFace=bodies.find(a=>a.id===this.speaker)?.face;
  const protectedActors:Rect[]=[];
  for(const a of this.stage.actors.values()){
   if(!a.avoidDialogue||a.el.hidden)continue;
   const r=a.el.getBoundingClientRect(),world=this.stage.world.getBoundingClientRect();
   // Reserve the moving animal's path once so the text can stay still.
   const dx=a.motion?(a.motion.x-a.x)*world.width/100:0;
   const dy=a.motion?(a.motion.y-a.y)*world.height/100:0;
   protectedActors.push({x:r.x+Math.min(0,dx)-10,y:r.y+Math.min(0,dy)-10,
    width:r.width+Math.abs(dx)+20,height:r.height+Math.abs(dy)+20});
  }
  this.current.removeAttribute('data-face-placement');
  const centered=this.root.classList.contains('episode-one');
  const occupied:Rect[]=[];
  for(const [el,id] of [[this.current,this.speaker],[this.previous,this.previousSpeaker]] as const){if(!id||el.hidden)continue;const actor=bodies.find(a=>a.id===id);if(!actor)continue;
   const r=actor.r;
   const w=el.offsetWidth,h=el.offsetHeight,cx=r.x+r.width*.5,fy=r.y+r.height*.17;
   if(centered&&el===this.current&&speakerFace){
    const bounds=el.getBoundingClientRect();
    if(!overlap(bounds,speakerFace)){occupied.push(bounds);continue}
    el.dataset.facePlacement='true';
   }
   const candidates=[
    {x:cx-w/2,y:r.y-h-16},
    {x:cx+r.width*.24,y:fy},
    {x:cx-r.width*.24-w,y:fy},
    {x:cx-w/2,y:r.y+r.height*.57},
    ...(speakerFace?[
     {x:cx-w/2,y:speakerFace.y+speakerFace.height+14},
     {x:cx-w/2,y:speakerFace.y-h-14},
     {x:speakerFace.x-w-14,y:fy},
     {x:speakerFace.x+speakerFace.width+14,y:fy}
    ]:[]),
    ...occupied.flatMap(o=>[{x:o.x-w-14,y:r.y+r.height*.57},{x:o.x+o.width+14,y:r.y+r.height*.57},{x:cx-w/2,y:o.y+o.height+14}]),
    {x:pad,y:bottom-h},{x:width-pad-w,y:bottom-h},
    ...protectedActors.flatMap(a=>[
     {x:cx-w/2,y:a.y-h},{x:cx-w/2,y:a.y+a.height},
     {x:a.x-w,y:fy},{x:a.x+a.width,y:fy},
     {x:pad,y:top},{x:width-pad-w,y:top}
    ])
   ].map(p=>({x:Math.min(width-pad-w,Math.max(pad,p.x)),y:Math.min(bottom-h,Math.max(top,p.y)),width:w,height:h}));
   if(protectedActors.length){
    // On low screens the top corners can be the only space above the animals.
    for(const x of [pad,width-pad-w])candidates.push({x,y:pad,width:w,height:h});
   }
   const score=(c:Rect)=>occupied.reduce((n,b)=>n+overlap(c,b)*10000,0)+Math.hypot(c.x+w/2-cx,c.y+h/2-fy);
   const faceOverlap=(c:Rect)=>speakerFace?overlap(c,speakerFace):0;
   const animalOverlap=(c:Rect)=>protectedActors.reduce((n,a)=>n+overlap(c,a),0);
   candidates.sort((a,b)=>faceOverlap(a)-faceOverlap(b)||animalOverlap(a)-animalOverlap(b)||score(a)-score(b));const best=candidates[0];
   if(el===this.previous&&(faceOverlap(best)||animalOverlap(best))){el.hidden=true;continue}
   el.style.left=`${best.x}px`;el.style.top=`${best.y}px`;el.dataset.tail=best.y>fy?'up':'down';el.style.setProperty('--tail-x',`${Math.max(20,Math.min(w-20,cx-best.x))}px`);occupied.push(best);
  }
 }
 destroy(){this.observer.disconnect();this.animation?.cancel();this.previous.remove()}
}
