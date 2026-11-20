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
 private layout(){
  const width=this.root.clientWidth,height=this.root.clientHeight,pad=16,top=Math.max(76,height*.105),bottom=height-70;
  const bodies=[...this.stage.actors.values()].filter(a=>!a.el.hidden).map(a=>{const r=a.el.getBoundingClientRect();return {id:a.id,r,face:{x:r.x+r.width*.36,y:r.y+r.height*.025,width:r.width*.28,height:r.height*.25}}});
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
  for(const [el,id] of [[this.current,this.speaker],[this.previous,this.previousSpeaker]] as const){if(!id||el.hidden)continue;const actor=bodies.find(a=>a.id===id);if(!actor)continue;const r=actor.r,w=el.offsetWidth,h=el.offsetHeight,cx=r.x+r.width*.5,fy=r.y+r.height*.17;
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
