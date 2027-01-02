import {enemyThreats} from './danger';
import type {BattleState, Unit} from '../engine/types';
import type {Pos} from '../engine/battle/api';
import type {campaignEngine} from './encounter';
import {gameId} from './encounter';
import {exchange} from './battlePolish';
import './tactics.css';

type Core=typeof campaignEngine.core;
type Point=(p:Pos)=>Pos;
export const hues:Record<string,string>={lilia:'#e2efff',mina:'#ffcc56',elis:'#76ffbf',fiona:'#ffe59e',rosa:'#ff7780',serena:'#c392ff'};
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
  const threats=enemyThreats(core,state,true);
  const danger=foes.filter(u=>threats.get(u)?.has(core.key(to.x,to.y)));
  const wards=unit.bulwark || unit.coverFor ? state.units.filter(v=>v.alive && v!==unit &&
    v.team===unit.team && core.coverFor(state,{team:'enemy'},v)===unit) : [];
  const reach=actor.weapon.type==='staff'?[]:core.rangeTiles(state,to.x,to.y,unit.weapon);
  const targets=foes.filter(u=>reach.some(p=>p.x===u.x&&p.y===u.y));
  return {guard:guard===unit?undefined:guard,danger,targets,wards};
}

type Projection=ReturnType<typeof projected>;

// World-space threat paths pass below the sprites. The shorter guard thread
// arcs above the HP plates, from the guardian to the protected unit.
function arc(layer:HTMLElement,from:Pos,to:Pos,ward:boolean,uid:string) {
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.classList.add('plan-arc',ward?'cover-arc':'threat-arc');
  svg.dataset.source=uid;
  const dx=to.x-from.x,dy=to.y-from.y,len=Math.hypot(dx,dy);
  if(!len)return;
  const x=dx/len,y=dy/len;
  const bow=Math.min(55,len*.2);
  const mx=(from.x+to.x)/2, my=(from.y+to.y)/2;
  const path=document.createElementNS(ns,'path');
  const gap=Math.min(44,len*.39);
  const cx=mx-y*bow,cy=my+x*bow,tx=to.x-x*gap,ty=to.y-y*gap;
  path.setAttribute('d',ward
    ? `M${from.x+x*10} ${from.y-29} Q${mx} ${my-57} ${to.x-x*10} ${to.y-29}`
    : `M${from.x+x*15} ${from.y+y*15} Q${cx} ${cy} ${tx} ${ty}`);
  path.setAttribute('pathLength','100');
  svg.append(path,path.cloneNode(),path.cloneNode());
  if(!ward){
    const tip=document.createElementNS(ns,'path');
    tip.setAttribute('d','M-9 -5 L2 0 L-9 5 L-6 0 Z');
    tip.setAttribute('transform',`translate(${tx} ${ty}) rotate(${Math.atan2(ty-cy,tx-cx)*180/Math.PI})`);
    svg.append(tip);
  }
  layer.append(svg);
}

export class Formation {
  private routes=new Map<string,Pos[]>();
  private plans=new Map<string,Projection>();
  private last='';
  constructor(private field:HTMLElement,private world:HTMLElement,private core:Core,private at:Point,private allyAt:Point,
    private chime:()=>void) {}
  reset() {
    this.last='';
    this.routes.clear();
    this.plans.clear();
    this.clearGuides();
    this.clearHover();
    this.world.querySelectorAll('.bond-live').forEach(node=>node.remove());
    this.field.querySelectorAll('.paired').forEach(node=>node.classList.remove('paired'));
  }
  paths(routes:Map<string,Pos[]>,s:BattleState,u?:Unit,threats?:Map<Unit,Set<string>>) {
    this.routes=routes;
    this.plans.clear();
    const counts=new Map<string,number>();
    if(u) for(const [key,path] of routes) {
      const to=path.at(-1);
      if(!to)continue;
      const plan=projected(this.core,s,u,to);
      this.plans.set(key,plan);
      counts.set(key,plan.danger.length);
    }
    if(threats) for(const tiles of threats.values()) {
      for(const key of tiles)counts.set(key,(counts.get(key)??0)+1);
    }
    return counts;
  }
  destinationRisk(key:string) {
    return this.plans.get(key)?.danger.length;
  }
  private clearGuides() {
    this.world.querySelectorAll('.plan-links,.target-hint').forEach(n=>n.remove());
    this.world.querySelectorAll('.cell[data-risk]').forEach(n=>n.removeAttribute('data-risk'));
  }
  private guides(plan:Projection,to:Pos,hover:boolean) {
    const layer=mark(this.world,'plan-links'+(hover?' transient':''),{x:0,y:0});
    layer.setAttribute('aria-hidden','true');
    const end=this.at(to);
    for(const foe of plan.danger)arc(layer,this.at(foe),end,false,foe.uid);
    if(plan.guard)arc(layer,this.at(plan.guard),end,true,plan.guard.uid);
    for(const ward of plan.wards)arc(layer,end,this.at(ward),true,ward.uid);
  }
  arrived(s:BattleState,u:Unit,to:Pos) {
    const plan=projected(this.core,s,u,to);
    this.guides(plan,to,false);
    return plan;
  }
  hints(s:BattleState,u:Unit,to:Pos,foes:Unit[],hover=false) {
    for(const foe of foes) {
      if(foe.team!=='enemy')continue;
      const f=this.core.forecast(s,u,foe,to.x,to.y);
      const lethal=exchange(u.hp,foe.hp,f).loss>=foe.hp;
      if(f.d && !lethal)continue;
      const badge=this.world.querySelector<HTMLElement>('[data-unit="'+CSS.escape(foe.uid)+'"] .map-hp');
      if(!badge)continue;
      const hint=document.createElement('span');
      hint.className='target-hint'+(hover?' transient':'');
      if(!f.d) {
        const safe=document.createElement('span');
        safe.className='no-counter';
        safe.textContent='反撃なし';
        hint.append(safe);
      }
      if(lethal) {
        const cut=document.createElement('span');
        cut.className='can-fell';
        cut.textContent='撃破圏';
        hint.append(cut);
      }
      badge.append(hint);
    }
  }
  clearHover() {
    this.world.querySelectorAll('.plan-layer,.plan-links.transient,.target-hint.transient,.cell > .risk-count').forEach(n=>n.remove());
    this.world.querySelectorAll('.in-reach').forEach(n=>n.classList.remove('in-reach'));
    this.world.classList.remove('proposing');
  }
  private link(layer:HTMLElement,a:Pos,b:Pos,id:string,partner:string) {
    const p=this.allyAt(a),q=this.allyAt(b);
    const strand=mark(layer,'thread',p);
    strand.style.width=Math.hypot(q.x-p.x,q.y-p.y)+'px';
    strand.style.transform='rotate('+Math.atan2(q.y-p.y,q.x-p.x)+'rad)';
    strand.style.setProperty('--a',hues[gameId(id)]);
    strand.style.setProperty('--b',hues[gameId(partner)]);
    const crest=mark(layer,'bond-flower',{x:(p.x+q.x)/2,y:(p.y+q.y)/2});
    const motif=[gameId(id),gameId(partner)].sort().join('/');
    strand.dataset.pair=motif;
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
      mark(layer,'linked-foot',this.allyAt(o.partner)).style.color=hues[gameId(o.partner.id)];
    }
    const key=skills.length?[u.uid,to.x,to.y,...ids].join(':'):'';
    if(!key) layer.remove();
    else {
      mark(layer,'linked-foot',this.allyAt(to)).style.color=hues[gameId(u.id)];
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
  private showRisks(halo:HTMLElement,to:Pos,danger:number) {
    const badge=(parent:HTMLElement,count:number)=>{
      const el=document.createElement('span');
      el.className='risk-count';
      el.setAttribute('aria-hidden','true');
      el.toggleAttribute('data-high',count>=6);
      el.textContent=String(count);
      parent.append(el);
    };
    if(danger)badge(halo,danger);
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const key=(to.x+dx)+','+(to.y+dy);
      // The tile's shading level is capped at six. Use the actual projection for the number.
      const count=this.plans.get(key)?.danger.length;
      if(!count)continue;
      const cell=this.world.querySelector<HTMLElement>('.reachable[data-risk][data-cell="'+key+'"]');
      if(cell)badge(cell,count);
    }
  }
  preview(s:BattleState,u:Unit,to:Pos,info:HTMLElement,frame:HTMLCanvasElement,name:(u:Unit)=>string,canto=false) {
    const path=this.routes.get(to.x+','+to.y);
    if(!path || path.length<2) return;
    const layer=mark(this.world,'plan-layer',{x:0,y:0});
    this.world.classList.add('proposing');
    const plan=this.plans.get(to.x+','+to.y)!;
    const {danger,targets,guard}=plan;
    this.guides(plan,to,true);
    if(!canto)this.hints(s,u,to,targets,true);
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
    const end=this.allyAt(to);
    const halo=mark(layer,'destination-halo',end);
    const ghost=document.createElement('canvas');
    ghost.width=frame.width;ghost.height=frame.height;
    ghost.getContext('2d')?.drawImage(frame,0,0);
    const model=this.world.querySelector<HTMLElement>('[data-unit="'+CSS.escape(u.uid)+'"]')!;
    ghost.style.height=model.style.getPropertyValue('--figure-height');
    // 足元を輪の中心に置き、到着時と同じスプライトの余白を使う。
    ghost.style.bottom='calc(50% + '+model.style.getPropertyValue('--foot-offset')+')';
    halo.append(ghost);
    this.showRisks(halo,to,danger.length);
    if(guard && guard.uid!==u.uid) mark(layer,'guard-sign',end);
    if(!canto)for(const enemy of targets) this.world.querySelector('[data-unit="'+CSS.escape(enemy.uid)+'"]')?.classList.add('in-reach');
    const notes=[danger.length?(danger.length>=3?'⚠ ':'')+'敵 '+danger.length+' 体の攻撃範囲内':'現在の配置では攻撃範囲外'];
    if(guard)notes.push(name(guard)+'の護衛');
    if(plan.wards.length)notes.push(plan.wards.map(name).join('・')+'を護衛');
    if(!canto)for(const o of this.core.techOptions(s,u,to.x,to.y)) {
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
