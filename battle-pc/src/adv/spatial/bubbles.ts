import type {SpatialStage} from './stage';
type Rect={x:number;y:number;width:number;height:number};
const overlap=(a:Rect,b:Rect)=>Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));
/** Screen-space layout: camera motion never scales dialogue. Face rectangles and the other bubble are hard avoidance priorities. */
export class DialogueBubbles{
 readonly previous=document.createElement('div');private speaker?:string;private previousSpeaker?:string;private animation?:Animation;
 constructor(private root:HTMLElement,private stage:SpatialStage,readonly current:HTMLElement){this.previous.className='spatial-previous';this.previous.hidden=true;root.append(this.previous)}
 show(speaker:string|undefined,prior?:{speaker:string;name:string;text:string}){this.speaker=speaker;this.previousSpeaker=prior?.speaker;this.previous.replaceChildren();this.previous.hidden=!prior; if(prior){const name=document.createElement('b'),text=document.createElement('span');name.textContent=`${prior.name} · ひとつ前`;text.textContent=prior.text;this.previous.append(name,text)}this.animation?.cancel();if(speaker&&!this.current.hidden)this.reveal();this.layout()}
 reveal(){this.animation?.cancel();if(!this.stage.reduced)this.animation=this.current.animate([{opacity:0,translate:'0 5px'},{opacity:1,translate:'0 0'}],{duration:180})}
 finish(){this.animation?.finish()}
 get animating(){return this.animation?.playState==='running'}
 pause(paused:boolean){if(paused&&this.animation?.playState==='running')this.animation.pause();else if(!paused&&this.animation?.playState==='paused')this.animation.play()}
 expirePrevious(){this.previous.hidden=true;this.previousSpeaker=undefined}
 layout(){
  const width=this.root.clientWidth,height=this.root.clientHeight,pad=16,top=Math.max(76,height*.105),bottom=height-70;
  const bodies=[...this.stage.actors.values()].filter(a=>!a.el.hidden).map(a=>{const r=a.el.getBoundingClientRect();return {id:a.id,r,face:{x:r.x+r.width*.36,y:r.y+r.height*.025,width:r.width*.28,height:r.height*.25}}});
  const occupied:Rect[]=[];
  for(const [el,id] of [[this.current,this.speaker],[this.previous,this.previousSpeaker]] as const){if(!id||el.hidden)continue;const actor=bodies.find(a=>a.id===id);if(!actor)continue;const r=actor.r,w=el.offsetWidth,h=el.offsetHeight,cx=r.x+r.width*.5,fy=r.y+r.height*.17;
   const candidates=[
    {x:cx-w/2,y:r.y-h-16},
    {x:cx+r.width*.24,y:fy},
    {x:cx-r.width*.24-w,y:fy},
    {x:cx-w/2,y:r.y+r.height*.57},
    ...occupied.flatMap(o=>[{x:o.x-w-14,y:r.y+r.height*.57},{x:o.x+o.width+14,y:r.y+r.height*.57},{x:cx-w/2,y:o.y+o.height+14}]),
    {x:pad,y:bottom-h},{x:width-pad-w,y:bottom-h}
   ].map(p=>({x:Math.min(width-pad-w,Math.max(pad,p.x)),y:Math.min(bottom-h,Math.max(top,p.y)),width:w,height:h}));
   const score=(c:Rect)=>bodies.reduce((n,b)=>n+overlap(c,b.face)*10000,0)+occupied.reduce((n,b)=>n+overlap(c,b)*10000,0)+Math.hypot(c.x+w/2-cx,c.y+h/2-fy);
   candidates.sort((a,b)=>score(a)-score(b));const best=candidates[0];el.style.left=`${best.x}px`;el.style.top=`${best.y}px`;el.dataset.tail=best.y>fy?'up':'down';el.style.setProperty('--tail-x',`${Math.max(20,Math.min(w-20,cx-best.x))}px`);occupied.push(best);
  }
 }
 destroy(){this.animation?.cancel();this.previous.remove()}
}
