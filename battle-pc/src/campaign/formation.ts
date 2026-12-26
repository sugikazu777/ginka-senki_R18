import type {BattleState, Unit} from '../engine/types';
import type {Pos} from '../engine/battle/api';
import type {campaignEngine} from './encounter';
import {gameId} from './encounter';
import './tactics.css';

type Core=typeof campaignEngine.core;
type Point=(p:Pos)=>Pos;
const hues:Record<string,string>={lilia:'#e2efff',mina:'#ffcc56',elis:'#76ffbf',fiona:'#ffe59e',rosa:'#ff7780',serena:'#c392ff'};
const reduce=matchMedia('(prefers-reduced-motion: reduce)');

function mark(parent:HTMLElement,cls:string,p:Pos) {
  const el=document.createElement('i');
  el.className=cls;
  el.style.left=p.x+'px';
  el.style.top=p.y+'px';
  parent.append(el);
  return el;
}

export function projected(core:Core,s:BattleState,actor:Unit,to:Pos) {
  const unit={...actor,x:to.x,y:to.y};
  const state={...s,units:s.units.map(u=>u===actor?unit:u)};
  const guard=core.coverFor(state,{team:'enemy'},unit);
  const foes=state.units.filter(u=>u.alive && u.team==='enemy');
  const danger=foes.filter(u=>core.threatTiles(state,u).has(to.x+','+to.y));
  const reach=actor.weapon.type==='staff'?[]:core.rangeTiles(state,to.x,to.y,unit.weapon);
  const targets=foes.filter(u=>reach.some(p=>p.x===u.x&&p.y===u.y));
  return {guard:guard===unit?undefined:guard,danger,targets};
}

export class Formation {
  private routes=new Map<string,Pos[]>();
  private last='';
  constructor(private field:HTMLElement,private world:HTMLElement,private core:Core,private at:Point,
    private chime:()=>void) {}
  reset() {
    this.last='';
    this.routes.clear();
    this.clearHover();
    this.world.querySelectorAll('.bond-live').forEach(node=>node.remove());
    this.field.querySelectorAll('.paired').forEach(node=>node.classList.remove('paired'));
  }
  paths(routes:Map<string,Pos[]>) {this.routes=routes;}
  clearHover() {
    this.world.querySelectorAll('.plan-layer').forEach(n=>n.remove());
    this.world.querySelectorAll('.in-reach').forEach(n=>n.classList.remove('in-reach'));
    this.world.classList.remove('proposing');
  }
  private link(layer:HTMLElement,a:Pos,b:Pos,id:string,partner:string) {
    const p=this.at(a),q=this.at(b);
    const strand=mark(layer,'thread',p);
    strand.style.width=Math.hypot(q.x-p.x,q.y-p.y)+'px';
    strand.style.transform='rotate('+Math.atan2(q.y-p.y,q.x-p.x)+'rad)';
    strand.style.setProperty('--a',hues[gameId(id)]);
    strand.style.setProperty('--b',hues[gameId(partner)]);
    const crest=mark(layer,'bond-flower',{x:(p.x+q.x)/2,y:(p.y+q.y)/2});
    const motif=[gameId(id),gameId(partner)].sort().join('/');
    crest.dataset.pair=motif;
    crest.style.setProperty('--tint',hues[gameId(id==='lilia'?partner:id)]);
    for(let i=0;i<6;i++) {
      const petal=document.createElement('b');
      petal.style.rotate=(i*60+15)+'deg';
      crest.append(petal);
    }
    if(motif.includes('serena')) crest.classList.add('star');
    if(motif.includes('fiona')) crest.classList.add('shield');
  }
  ready(s:BattleState,u:Unit,to:Pos,button:HTMLButtonElement) {
    const layer=mark(this.world,'bond-live',{x:0,y:0});
    const ids=[u.uid];
    const skills=[];
    for(const o of this.core.techOptions(s,u,to.x,to.y)) {
      if(!o.partner) continue;
      ids.push(o.partner.uid);
      skills.push(o.def.name);
      this.link(layer,to,o.partner,u.id,o.partner.id);
      mark(layer,'linked-foot',this.at(o.partner)).style.color=hues[gameId(o.partner.id)];
    }
    const key=skills.length?[u.uid,to.x,to.y,...ids].join(':'):'';
    if(!key) layer.remove();
    else {
      mark(layer,'linked-foot',this.at(to)).style.color=hues[gameId(u.id)];
      button.classList.add('paired');
      button.setAttribute('aria-label','奥義');
      button.title+=' ／ 合体可能　'+skills.join('・');
      for(const id of ids) this.field.querySelector('#cards [data-uid="'+CSS.escape(id)+'"]')?.classList.add('paired');
      if(this.last!==key) {
        this.chime();
        if(!reduce.matches) layer.classList.add('resonate');
      }
    }
    this.last=key;
  }
  preview(s:BattleState,u:Unit,to:Pos,info:HTMLElement,frame:HTMLCanvasElement,name:(u:Unit)=>string) {
    const path=this.routes.get(to.x+','+to.y);
    if(!path || path.length<2) return;
    const layer=mark(this.world,'plan-layer',{x:0,y:0});
    this.world.classList.add('proposing');
    const {danger,targets,guard}=projected(this.core,s,u,to);
    const tint=['#d5f4ff','#ffc364','#ff826b','#ff5b5b'][Math.min(danger.length,3)];
    layer.style.color=tint;
    path.slice(1).forEach((p,i)=>{
      const a=this.at(path[i]),b=this.at(p);
      for(let j=0;j<2;j++){
        const t=.28+j*.46;
        const step=mark(layer,'route-step',{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t+(j?3:-3)});
        step.style.rotate=Math.atan2(b.y-a.y,b.x-a.x)+'rad';
        step.style.animationDelay=(i*45+j*22)+'ms';
      }
    });
    const end=this.at(to);
    const halo=mark(layer,'destination-halo',end);
    const ghost=document.createElement('canvas');
    ghost.width=frame.width;ghost.height=frame.height;
    ghost.getContext('2d')?.drawImage(frame,0,0);
    const model=this.world.querySelector<HTMLElement>('[data-unit="'+CSS.escape(u.uid)+'"]')!;
    ghost.style.height=model.style.getPropertyValue('--figure-height');
    ghost.style.bottom=model.style.getPropertyValue('--foot-offset');
    halo.append(ghost);
    if(guard && guard.uid!==u.uid) mark(layer,'guard-sign',end);
    for(const enemy of targets) this.world.querySelector('[data-unit="'+CSS.escape(enemy.uid)+'"]')?.classList.add('in-reach');
    const notes=[danger.length?(danger.length>=3?'⚠ ':'')+'敵 '+danger.length+' 体の攻撃範囲内':'敵の攻撃範囲外'];
    if(guard)notes.push(name(guard)+'の護衛');
    for(const o of this.core.techOptions(s,u,to.x,to.y)) {
      if(!o.partner) continue;
      this.link(layer,to,o.partner,u.id,o.partner.id);
      notes.push(o.def.name);
    }
    const note=document.createElement('p');
    note.className='plan-note';
    note.style.color=tint;
    note.textContent=notes.join(' ｜ ');
    info.append(note);
  }
}
