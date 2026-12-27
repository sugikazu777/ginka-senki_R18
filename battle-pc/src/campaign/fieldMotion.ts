import type {StrikeRole} from '../engine/types';

const reduced=matchMedia('(prefers-reduced-motion: reduce)');

export function prepareReturn(source:HTMLElement,role:StrikeRole,evaded:boolean,side:number) {
  const label=document.createElement('span');
  label.className='reply-mark';
  label.textContent=role==='counter'?(evaded?'斬り返し':'反撃'):role==='link'?'連携':'追撃';
  if(!source.classList.contains('player')) label.classList.add('hostile');
  else if(evaded && role==='counter'){
    // Keep the caption behind the swordswoman, away from the target and impact.
    label.classList.add('riposte');
    if(side>0)label.classList.add('left');
  }
  source.append(label);
  label.animate([{opacity:0,translate:'-9px 3px'},{opacity:1,translate:'0 0',offset:.19},
    {opacity:1,offset:.7},{opacity:0,translate:'5px -6px'}],{duration:590}).onfinish=()=>label.remove();
}

export function dust(node:HTMLElement,sign:number,icy:boolean) {
  for(let i=0;i<7;i++){
    const speck=document.createElement('i');
    speck.className='strike-dust';
    if(icy)speck.style.background='#c9faff';
    node.append(speck);
    const dx=sign*(15+i*4),dy=-(i*13%17+6);
    speck.animate([{opacity:0,translate:'0 0'},{opacity:.85,translate:dx*.6+'px '+dy+'px',offset:.42},
      {opacity:0,translate:dx+'px 0',scale:1.6}],{duration:250+i*22}).onfinish=()=>speck.remove();
  }
}

export function previousPositions(world:HTMLElement) {
  return Array.from(world.querySelectorAll<HTMLElement>('.piece[data-unit]'),p=>({
    uid:p.dataset.unit!,rect:p.getBoundingClientRect(),hp:p.querySelector<HTMLElement>('.map-hp')!.style.getPropertyValue('--hp-fill')
  }));
}

export function reverseTurn(world:HTMLElement,old:ReturnType<typeof previousPositions>,ring:()=>void) {
  if(reduced.matches)return;
  ring();
  const board=world.parentElement!;
  const duration=710;
  board.animate([{filter:'saturate(.22) brightness(1.12)'},{filter:'saturate(.6)',offset:.65},{filter:'none'}],{duration});
  for(const piece of Array.from(world.querySelectorAll<HTMLElement>('.piece[data-unit]'))){
    const then=old.find(u=>u.uid===piece.dataset.unit);
    const rect=piece.getBoundingClientRect();
    if(!then) {piece.animate([{opacity:0},{opacity:1}],{duration});continue;}
    const scale=rect.width/piece.offsetWidth;
    const origin=(then.rect.left-rect.left)/scale+'px '+(then.rect.bottom-rect.bottom)/scale+'px';
    piece.animate([{translate:origin,filter:'drop-shadow(0 0 10px #a3daff) brightness(1.5)'},{translate:'0 0',filter:'none'}],
      {duration,easing:'cubic-bezier(.2,.65,.25,1)'});
    const gauge=piece.querySelector<HTMLElement>('.map-hp')!;
    const target=gauge.style.getPropertyValue('--hp-fill');
    if(then.hp!==target) {
      const delta=parseFloat(target)-parseFloat(then.hp);
      const start=performance.now();
      const frame=(now:number)=>{
        if(!gauge.isConnected)return;
        const t=Math.min(1,Math.max(0,(now-start)/duration));
        gauge.style.setProperty('--hp-fill',t===1?target:parseFloat(then.hp)+delta*t+'%');
        if(t<1)requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }
  }
  for(let i=0;i<24;i++) {
    const petal=document.createElement('i');
    petal.className='rewind-petal';
    petal.style.left=(i*31%100)+'%';
    petal.style.top=(i*29%96+8)+'%';
    board.append(petal);
    petal.animate([{opacity:0},{opacity:.93,offset:.33},{opacity:0,translate:'-52px -185px',rotate:'-190deg'}],
      {duration:duration-i*6,delay:i*6,easing:'ease-in'}).onfinish=()=>petal.remove();
  }
}
