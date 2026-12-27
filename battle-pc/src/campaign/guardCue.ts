import {faceUrl} from './fieldFaces';
import './guardCue.css';

// Link displayed positions, since the underlying battle has already resolved the enemy turn.
export function guardCue(world:HTMLElement, notice:HTMLElement, guard:HTMLElement, ward:HTMLElement,
  attacker:HTMLElement, line:string) {
  const x=(node:HTMLElement)=>parseFloat(node.style.left);
  const y=(node:HTMLElement)=>parseFloat(node.style.top);
  const dx=x(guard)-x(ward), dy=y(guard)-y(ward);
  const layer=document.createElement('div');
  layer.className='guard-cue';
  layer.setAttribute('aria-hidden','true');
  layer.dataset.guard=guard.dataset.unit;
  layer.dataset.ward=ward.dataset.unit;
  layer.style.left=x(ward)+'px';
  layer.style.top=y(ward)+'px';
  ward.classList.add('guarded-now');
  function part(cls:string,left:number,top:number){
    const el=document.createElement('i');
    el.className=cls;
    el.style.left=left+'px';
    el.style.top=top+'px';
    layer.append(el);
    return el;
  }
  part('guard-halo',0,-9);
  const path=part('guard-thread',0,-20);
  path.style.width=Math.hypot(dx,dy)+'px';
  path.style.rotate=Math.atan2(dy,dx)+'rad';
  const side=x(attacker)>=x(guard)?1:-1;
  const shield=part('guard-crest',dx+side*44,dy-68);
  shield.style.setProperty('--side',String(side));
  for(let i=0;i<7;i++){
    const fleck=document.createElement('i');
    const angle=(i-3)*.51;
    fleck.style.setProperty('--dx',side*Math.cos(angle)*(28+i%3*12)+'px');
    fleck.style.setProperty('--dy',Math.sin(angle)*(35+i%2*19)+'px');
    shield.append(fleck);
  }
  world.append(layer);
  // In tight formations the shield would otherwise obscure a neighbouring HP value.
  const bars=Array.from(world.querySelectorAll('.map-hp'),e=>e.getBoundingClientRect());
  const origin=layer.getBoundingClientRect();
  const k=guard.getBoundingClientRect().width/guard.offsetWidth;
  const offset=[[44,68],[22,68],[44,96],[44,43],[44,115],[10,70]].find(([w,h])=>{
    const cx=origin.left+(dx+side*w)*k;
    const cy=origin.top+(dy-h)*k;
    return !bars.some(b=>b.left<cx+26*k && b.right>cx-26*k && b.top<cy+28*k && b.bottom>cy-28*k);
  });
  if(offset){
    shield.style.left=dx+side*offset[0]+'px';
    shield.style.top=dy-offset[1]+'px';
  }
  else shield.remove();
  const ribbon=document.createElement('span');
  ribbon.className='guard-caption';
  const copy=document.createElement('b');
  copy.textContent=line;
  ribbon.append(copy);
  function portrait(node:HTMLElement,mood:string){
    const hero=node.dataset.hero;
    if(!hero)return;
    const image=new Image();
    image.src=faceUrl(hero,mood);
    image.alt='';
    if(node===guard)ribbon.prepend(image);
    else ribbon.append(image);
  }
  portrait(guard,'resolve');
  portrait(ward,'worry');
  notice.replaceChildren(ribbon);
  return {
    contact(hit:boolean,message:string){
      layer.classList.add(hit?'guard-hit':'guard-evade');
      copy.textContent=message;
    },
    finish(){
      ward.classList.remove('guarded-now');
      layer.remove();
      if(ribbon.isConnected)notice.textContent=copy.textContent;
    }
  };
}
