import {battlePose} from './allyFacing';
import {feet} from './combatFx';
import {faceUrl} from './fieldFaces';
import {acknowledge} from './fieldLife';
import {allyPose} from './reactions';

const quiet=matchMedia('(prefers-reduced-motion: reduce)');
type Response='concern'|'guarded'|'thanks'|'cheer'|'loss';
const duration={concern:810,guarded:1110,thanks:585,cheer:660,loss:1120};
const mood={concern:'worry',guarded:'trust',thanks:'relief',cheer:'joy',loss:'worry'};

// Frame numbers stop before the actual strike. A short step is purely visual.
const roles:Record<string,{frame:number;step:number;enemy:boolean;partner:string}>={
  lilia: {frame:3,step:5,enemy:true,partner:'mina'},
  mina:  {frame:1,step:4,enemy:false,partner:'lilia'},
  elis:  {frame:5,step:14,enemy:false,partner:'fiona'},
  fiona: {frame:6,step:7,enemy:true,partner:'elis'},
  rosa:  {frame:4,step:10,enemy:true,partner:'serena'},
  serena:{frame:5,step:2,enemy:false,partner:'rosa'},
};

// Scoped to one playback. A unit can witness only one incidental reaction
// during a long enemy phase. A direct interaction always has priority.
export class AllyReactions {
  private active=new Map<HTMLElement,()=>void>();
  private seen=new Set<HTMLElement>();
  constructor(private world:HTMLElement,private cards:HTMLElement){}

  stop(node:HTMLElement|null){
    if(node)this.active.get(node)?.();
  }
  clear(){
    for(const end of this.active.values())end();
  }

  // The engine has already resolved later hits and casualties. Use the
  // positions and condition visible at this exact point of the replay.
  nearby(subject:HTMLElement,kind:'concern'|'cheer',enemy?:HTMLElement|null,ward?:HTMLElement){
    if(quiet.matches || !subject.dataset.hero)return;
    const p=feet(subject);
    const candidates=Array.from(this.world.querySelectorAll<HTMLElement>('.piece.player[data-hero]:not([hidden])'))
      .filter(n=>n!==subject && n!==ward && !this.active.has(n) && !this.seen.has(n) &&
        n.dataset.condition!=='down' && n.dataset.condition!=='critical')
      .map(node=>{
        const t=feet(node),role=roles[node.dataset.hero!];
        const distance=Math.hypot(t.x-p.x,(t.y-p.y)*Math.SQRT2);
        return {node,role,distance,score:distance-(role?.partner===subject.dataset.hero?80:0)};
      })
      .filter(c=>c.role && c.distance<(kind==='cheer'?235:305))
      .sort((a,b)=>a.score-b.score);
    candidates.slice(0,kind==='cheer'?1:2).forEach(({node,role},i)=>{
      this.seen.add(node);
      this.respond(node,kind==='concern' && enemy && role.enemy?enemy:subject,kind,60+i*115);
    });
  }

  respond(node:HTMLElement|null,other:HTMLElement|null,kind:Response,delay=0){
    if(quiet.matches || !node || !other || node.hidden || node===other)return;
    const id=node.dataset.hero,body=node.querySelector<HTMLElement>('.map-figure');
    if(!id || !roles[id] || !body || node.dataset.condition==='down')return;
    this.stop(node);
    const from=feet(node),to=feet(other);
    const pose=battlePose(id,from,to);
    const sheet=allyPose(id,pose.direction);
    if(!sheet){
      acknowledge(node,other,kind==='thanks'?'bow':'glance');
      return;
    }
    const layer=document.createElement('span');
    layer.className='ally-response';
    layer.dataset.response=kind;
    layer.dataset.facing=pose.direction;
    layer.setAttribute('aria-hidden','true');
    layer.append(sheet);
    const sign=to.x<from.x?-1:1;
    const role=roles[id];
    const step=kind==='concern'?role.step:kind==='loss'?4:0;
    const lean=kind==='thanks'?7:kind==='guarded'?3:kind==='loss'?4:2;
    const dy=kind==='cheer'?-7:kind==='thanks'?6:kind==='loss'?-3:Math.sign(to.y-from.y)*step*.34;
    const peak=kind==='concern'?role.frame:kind==='cheer' && role.enemy?2:0;
    const ms=duration[kind];
    const card=this.cards.querySelector<HTMLImageElement>('.card:not(:disabled)[data-uid="'+CSS.escape(node.dataset.unit!)+'"] img.portrait');
    const expression=faceUrl(id,mood[kind]);
    let original:string|undefined;
    const end=()=>{
      if(this.active.get(node)!==end)return;
      clearTimeout(timer);
      layer.remove();
      if(card && original && card.getAttribute('src')===expression)card.src=original;
      this.active.delete(node);
    };
    const timer=window.setTimeout(()=>{
      if(!body.isConnected || node.hidden || quiet.matches)return end();
      node.insertBefore(layer,body);
      if(card && kind!=='thanks'){
        original=card.src;
        card.src=expression;
      }
      if(peak)sheet.animate([
        {backgroundPositionX:'0%',easing:'steps('+peak+',end)'},
        {backgroundPositionX:peak*100/7+'%',offset:.31},
        {backgroundPositionX:peak*100/7+'%',offset:.62,easing:'steps('+peak+',end)'},
        {backgroundPositionX:'0%'},
      ],ms);
      const rest={transform:'translate(0,0) rotate(0deg)'};
      const action={transform:'translate('+sign*step+'px,'+dy+'px) rotate('+sign*lean+'deg)'};
      const motion=layer.animate([rest,{...action,offset:kind==='guarded'?.67:.3},
        {...action,offset:kind==='loss'?.81:kind==='guarded'?.79:.52},rest],
        {duration:ms,easing:'ease-in-out'});
      motion.onfinish=motion.oncancel=end;
    },delay);
    this.active.set(node,end);
  }
}
