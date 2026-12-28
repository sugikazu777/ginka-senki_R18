import {motionAtlases} from '../s01/detailTextures';
import {gameId} from './encounter';
import type {BattleVoice} from './battleVoice';
import type {Unit} from '../engine/types';
import cues from './sortieCues.json';
import {acknowledge} from './fieldLife';
import {answerLink} from './answerLink';

const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const pairs=[['mina','lilia'],['fiona','eris'],['rosa','serena']] as const;
export function linkGesture(world:HTMLElement,u:Unit,partners:Unit[],voice?:BattleVoice,force=false){
  const get=(unit:Unit)=>world.querySelector<HTMLElement>('[data-unit="'+CSS.escape(unit.uid)+'"]');
  const id=gameId(u.id);
  const pair=pairs.find(p=>p.some(k=>gameId(k)===id));
  const match=partners.find(v=>pair?.some(k=>gameId(k)===gameId(v.id)));
  const partner=match??partners[0];
  const a=get(u),b=get(partner);
  if(!a||!b)return;
  const key=[gameId(u.id),gameId(partner.id)].sort().join('/');
  const thread=world.querySelector<HTMLElement>('.bond-live .thread[data-pair="'+key+'"]');
  if(thread){
    const spoken=match && (force||Math.random()<.24) ? pair : undefined;
    return answerLink(a,b,thread,voice,spoken);
  }
  acknowledge(a,b,'glance');
  acknowledge(b,a,'glance');
}

// An interruptible overlay on the initial board. No battle moves, input locks or save flags.
export function deploy(field:HTMLElement,world:HTMLElement,stage:number,party:Unit[],voices?:BattleVoice){
  if(reduced.matches)return;
  const abort=new AbortController();
  const animations:Animation[]=[];
  const timers:number[]=[];
  const end=(skip:boolean)=>{
    if(abort.signal.aborted)return;
    abort.abort();
    timers.forEach(clearTimeout);
    for(const anim of animations)anim.cancel();
    world.querySelectorAll('.entering').forEach(el=>el.remove());
    caption.remove();
    if(skip)voices?.interruptAside();
  };
  const caption=document.createElement('div');
  caption.className='sortie-caption';
  const later=(ms:number,f:()=>void)=>timers.push(window.setTimeout(f,ms));
  const skip=()=>end(true);
  for(const event of ['pointerdown','keydown','wheel','pagehide','visibilitychange'])
    window.addEventListener(event,skip,{capture:true,signal:abort.signal});
  reduced.addEventListener('change',skip,{signal:abort.signal});
  const animate=(el:HTMLElement,frames:Keyframe[],ms:number,delay=0)=>{
    animations.push(el.animate(frames,{duration:ms,delay,fill:'backwards',easing:'ease-in-out'}));
  };
  const wolf=world.querySelector<HTMLElement>('.piece.enemy .beast-clip, .piece.enemy img');
  if(wolf)animate(wolf,[{scale:'1'},{scale:'1.035 .91'},{scale:'1'}],730,80);
  party.forEach((unit,i)=>{
    const piece=world.querySelector<HTMLElement>('[data-unit="'+CSS.escape(unit.uid)+'"]');
    if(!piece||!unit.alive)return;
    const id=gameId(unit.id);
    const atlas=motionAtlases[(id+'.webp') as keyof typeof motionAtlases];
    const at=320+i*105;
    const base=piece.querySelector<HTMLElement>('.map-figure');
    if(!base||!atlas)return;
    const walker=document.createElement('span');
    walker.className='entering';
    walker.style.backgroundImage='url("'+atlas+'")';
    const asset=new Image();
    asset.src=atlas;
    animate(base,[{opacity:0},{opacity:1}],170,at+500);
    animate(piece,[{translate:'-46px 32px',opacity:0},{opacity:1,offset:.25},{translate:'0 0',opacity:1}],660,at);
    later(at,()=>{
      if(!piece.isConnected)return;
      if(!asset.naturalWidth){base.getAnimations().filter(a=>animations.includes(a)).forEach(a=>a.cancel());return}
      piece.append(walker);
      animate(walker,[{opacity:1},{opacity:1,offset:.8},{opacity:0}],660);
      later(660,()=>walker.remove());
    });
    if(id==='lilia')later(1250,()=>acknowledge(piece,null,'alarm'));
  });
  const bridge=stage===2;
  const key=bridge?'bridge':'depart';
  later(1370,()=>{
    if(!party.some(u=>u.id==='lilia'&&u.alive)||field.querySelector('#battle-talk > :not([data-trigger="bridgeStart"])'))return;
    caption.textContent='リリア　「'+cues[key].text+'」';
    field.append(caption);
    animate(caption,[{opacity:0,translate:'0 6px'},{opacity:1,translate:'0 0',offset:.1},{opacity:1,offset:.86},{opacity:0}],cues[key].duration*1000+140);
    voices?.aside(key);
  });
  later(1540+cues[key].duration*1000,()=>{
    caption.classList.add('sortie-ready');
    caption.textContent='味方フェーズ';
    field.append(caption);
    animate(caption,[{opacity:0,scale:'.95'},{opacity:1,scale:'1',offset:.23},{opacity:1,offset:.66},{opacity:0}],720);
  });
  later(2300+cues[key].duration*1000,()=>end(false));
  return skip;
}
