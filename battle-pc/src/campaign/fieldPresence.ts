import type { Pos } from '../engine/battle/api';
import type { Unit } from '../engine/types';
import { CELL_X, CELL_Y } from '../s01/projection';
import { battlePose, faceOpponent } from './allyFacing';
import { feet } from './combatFx';
import { stir } from './fieldLife';
import './fieldPresence.css';

const quiet = matchMedia('(prefers-reduced-motion: reduce)');
type Project = (p: Pos) => Pos;
type Kind = 'shaft' | 'cut' | 'print' | 'embers' | 'chips' | 'grass';
type Trace = {kind:Kind; x:number; y:number; side:number; turn:number; born:number};
type Ground = {code:string; id:string};

function detail(parent:HTMLElement, name:string, point?:Pos) {
  const node=document.createElement('i');
  node.className=name;
  node.setAttribute('aria-hidden','true');
  if(point) {
    node.style.left=point.x+'px';
    node.style.top=point.y+'px';
  }
  parent.append(node);
  return node;
}

export function fieldDistance(a:Pos,b:Pos) {
  const dx=(b.x-a.x)/CELL_X, dy=(b.y-a.y)/CELL_Y;
  return Math.round(Math.max(Math.abs(dx),Math.abs(dy))); // Manhattan distance on the diamond grid
}

// Keep presentation state separate from the campaign save and the battle RNG.
// During playback the engine has already resolved later moves and casualties.
export class FieldPresence {
  private traces:Trace[]=[];
  private turn=1;
  private layer=document.createElement('div');
  private shadows=document.createElement('div');
  private terrain=new Map<string,Ground>();
  private clock=0;
  constructor(private world:HTMLElement,private at:Project,stage:number){
    this.layer.className='field-traces';
    this.shadows.className='field-light';
    this.layer.setAttribute('aria-hidden','true');
    this.shadows.setAttribute('aria-hidden','true');
    // The eastern road has its own passing cloud in scenery.ts.
    if(stage!==0) detail(this.shadows,'drifting-cloud');
  }

  snapshot(){return this.traces.slice();}
  reset(traces:Trace[]=[]){this.traces=traces.slice();}

  ground(w:number,h:number,turn:number){
    // The board DOM is rebuilt on selection. Keep lighting on one timeline.
    this.clock=Number(document.timeline.currentTime);
    this.shadows.style.setProperty('--cloud-offset',-((this.clock+18000)%43000)+'ms');
    const p=this.at({x:0,y:0});
    const size=(w+h);
    const a=100*w/size,b=100*h/size;
    Object.assign(this.shadows.style,{
      left:p.x-CELL_X+'px',top:p.y-w*CELL_Y+'px',
      width:size*CELL_X+'px',height:size*CELL_Y+'px',
      clipPath:'polygon(0 '+a+'%,'+a+'% 0,100% '+b+'%,'+b+'% 100%)'
    });
    this.world.append(this.shadows,this.layer);
    this.advance(turn);
  }

  advance(turn:number){
    this.turn=turn;
    this.traces=this.traces.filter(t=>turn-t.turn<2 && (t.kind!=='grass'||performance.now()-t.born<6000));
    this.layer.replaceChildren();
    for(const t of this.traces)this.draw(t);
  }

  tile(cell:HTMLElement,p:Pos,code:string,id:string){
    this.terrain.set(this.key(p),{code,id});
    if(id==='forest'){
      const glint=detail(cell,'leaf-light');
      glint.style.animationDelay=-((this.clock+(p.x*7+p.y*13)%23*1000)%10600)+'ms';
    }
  }

  private key(p:Pos){return Math.round(p.x)+','+Math.round(p.y);}
  private draw(t:Trace){
    const mark=detail(this.layer,'trace trace-'+t.kind,t);
    mark.style.setProperty('--side',String(t.side));
    if(t.kind==='grass')mark.style.animationDelay=(t.born-performance.now())+'ms';
    mark.classList.toggle('faded',t.turn<this.turn);
  }
  private leave(kind:Kind,p:Pos,side:number){
    const prior=this.traces.findIndex(t=>t.kind===kind&&t.x===p.x&&t.y===p.y);
    if(prior>=0)this.traces.splice(prior,1);
    const trace={kind,x:p.x,y:p.y,side,turn:this.turn,born:performance.now()};
    this.traces.push(trace);
    if(this.traces.length>48)this.traces.shift();
    if(prior>=0 || this.layer.childElementCount>=48)this.advance(this.turn);
    else this.draw(trace);
  }
  // Only confirmed traversals leave tracks. A preview may be cancelled.
  trail(path:Pos[],id:string){
    if(quiet.matches||id==='archer')return;
    for(const [i,cell] of path.entries()){
      const p=this.at(cell),tile=this.terrain.get(this.key(p));
      if(tile?.code==='.'||tile?.id==='forest')this.leave('grass',p,i%2?1:-1);
    }
  }

  private nearby(p:Pos,team:string,radius:number){
    return Array.from(this.world.querySelectorAll<HTMLElement>('.piece.'+team+':not([hidden])'))
      .map(node=>({node,d:fieldDistance(p,feet(node))})).filter(v=>v.d<=radius)
      .sort((a,b)=>a.d-b.d);
  }

  // Use the actual weapon-ready cell on the directional sheet without
  // advancing the attack animation, displacing the unit or its HP badge.
  private brace(hero:HTMLElement,p:Pos,delay=0){
    const body=hero.querySelector<HTMLElement>('.map-figure');
    if(!body||!hero.dataset.hero)return;
    const pose=battlePose(hero.dataset.hero,feet(hero),p);
    faceOpponent(body,pose);
    const side=p.x<feet(hero).x?-1:1;
    body.animate([
      {rotate:'0deg',translate:'0 0'},
      {rotate:-side*3+'deg',translate:'0 4px',offset:.23},
      {rotate:side*2+'deg',translate:side*3+'px -2px',offset:.49},
      {rotate:'0deg',translate:'0 0'}
    ],{duration:435,delay,easing:'ease-out'});
    body.animate([{backgroundPosition:'0% 100%'},{backgroundPosition:'33.33333% 100%'}],
      {duration:390,delay,easing:'steps(1,start)'});
  }
  defend(){
    if(quiet.matches)return;
    this.world.querySelectorAll<HTMLElement>('.piece.player:not([hidden])').forEach((hero,i)=>{
      const closest=this.nearby(feet(hero),'enemy',Infinity)[0];
      if(closest)this.brace(hero,feet(closest.node),i*44);
    });
  }
  approach(mover:HTMLElement,to:Pos){
    if(quiet.matches)return;
    const near=this.nearby(to,'player',3)[0];
    if(!near)return;
    mover.classList.toggle('watch-right',feet(near.node).x>to.x);
    this.brace(near.node,to);
  }

  // Re-evaluate at every rest pose; never store a temporary look in stances.
  watch(node:HTMLElement,p:Pos,opponents:Pos[],focused?:Pos){
    let other=focused, best=4;
    if(!focused)for(const foe of opponents){
      const d=fieldDistance(p,foe);
      if(d<best){best=d;other=foe;}
    }
    if(!other)return;
    node.classList.add('watchful');
    if(!node.dataset.hero)node.classList.toggle('watch-right',other.x>p.x);
    return other;
  }
  shade(node:HTMLElement,p:Pos,texture:string){
    const shadow=detail(node,'sun-cast');
    shadow.style.setProperty('--silhouette','url("'+texture+'")');
    const nearRiver=[-1,1].some(dx=>[-1,1].some(dy=>
      this.terrain.get(this.key({x:p.x+dx*CELL_X,y:p.y+dy*CELL_Y}))?.id==='water'));
    if(nearRiver){
      node.classList.add('by-water');
      node.style.setProperty('--water-delay',-((this.clock+Math.abs(p.x)*10)%3400)+'ms');
    }
  }
  light(p:Pos,color:string){
    if(quiet.matches)return;
    const pool=detail(this.world,'spell-reflection',p);
    pool.style.color=color;
    pool.animate([{opacity:0,scale:.45},{opacity:.87,scale:1,offset:.2},{opacity:0,scale:1.18}],
      {duration:580,easing:'ease-out'}).onfinish=()=>pool.remove();
    for(const team of ['player','enemy']) for(const {node,d} of this.nearby(p,team,2)){
      const skin=node.querySelector<HTMLElement>('.map-figure, img');
      if(!skin)continue;
      skin.animate([{filter:'none'},{filter:'brightness('+ (1.32-d*.09)+') drop-shadow(0 0 7px '+color+')',offset:.22},
        {filter:'none'}],{duration:415});
    }
  }
  land(p:Pos){
    if(quiet.matches)return;
    const tile=this.terrain.get(this.key(p));
    if(tile?.code==='B')stir(this.world,p,'bridge');
    else if(tile?.id!=='water')this.leave('print',p,1);
  }
  // Kick up soil at the actual feet, underneath sprites and HP plates. The
  // bridge and stream keep their own surface responses instead of dirt.
  private dust(p:Pos,side:number) {
    for(let i=0;i<3;i++) {
      const puff=detail(this.world,'battle-dust',p);
      const d=(i===1 ? -side : side)*(69+22*i);
      puff.animate([
        {opacity:0,translate:'-50% -50%',scale:.25},
        {opacity:.89,translate:(d*.55-40)+'px -35px',scale:1.26,offset:.24},
        {opacity:0,translate:(d-22)+'px '+(-45-i*11)+'px',scale:1.76}
      ],{delay:i*60,duration:980+i*190,fill:'both',easing:'ease-out'}).onfinish=()=>puff.remove();
    }
  }
  hit(unit:Unit,source:HTMLElement,target:HTMLElement,art:boolean,p=feet(target)){
    if(quiet.matches)return;
    const side=p.x>=feet(source).x?1:-1;
    const tile=this.terrain.get(this.key(feet(target)));
    const bow=unit.weapon.type==='bow',magic=['magic','staff'].includes(unit.weapon.type);
    if(art||magic)this.light(p,bow?'#ffcf69':magic?'#bc97ff':'#b4eaff');
    if(tile?.id==='water')return;
    if(tile?.code==='B'){
      stir(this.world,p,'bridge');
      this.leave('chips',p,side);
    }else if(!art && this.world.parentElement?.dataset.air==='melee'){
      this.dust(p,side);
    }
    if(magic)this.leave('embers',p,side);
    else if(bow&&unit.team==='player')this.leave('shaft',p,side);
    else if(unit.id==='armor'||unit.id==='ingrid')this.land(feet(source));
    else if(unit.team==='player')this.leave('cut',p,side);
  }
}
