import type {BattleVoice} from './battleVoice';
import {gameId} from './encounter';
import {faceUrl} from './fieldFaces';
import {battlePose} from './allyFacing';
import {attachIdleClip} from './idleClip';
import {feet} from './combatFx';
import {hues} from './formation';
import cues from './sortieCues.json';
import './answerLink.css';

const quiet=matchMedia('(prefers-reduced-motion: reduce)');
type Pair=readonly [keyof typeof cues,keyof typeof cues];

// The thread always runs from the mover to the partner. The recorded
// conversation has its own speaker order, even if the other ally moved.
export function answerLink(mover:HTMLElement,partner:HTMLElement,thread:HTMLElement,
  voice?:BattleVoice,pair?:Pair){
  const field=thread.closest<HTMLElement>('#field')!;
  const reverse=pair && gameId(pair[0])===partner.dataset.hero;
  const [caller,listener]=reverse?[partner,mover]:[mover,partner];
  const abort=new AbortController();
  const cancelMotion:(()=>void)[]=[];
  let frame=0;
  const caption=document.createElement('div');
  caption.className='link-caption';
  const portrait=new Image();
  portrait.alt='';
  const words=document.createElement('span');
  caption.append(portrait,words);

  function face(from:HTMLElement,to:HTMLElement){
    if(quiet.matches)return;
    const body=from.querySelector<HTMLElement>('.map-figure');
    if(!body)return;
    const pose=battlePose(from.dataset.hero!,feet(from),feet(to));
    if(!pose.url || pose.direction===(body.dataset.facing??'back-right'))return;
    const turn=document.createElement('span');
    turn.className='turned-ally facing-stance link-turn';
    turn.dataset.facing=pose.direction;
    turn.setAttribute('aria-hidden','true');
    from.insertBefore(turn,body);
    // No attack atlas is needed. Retain the live pose if the turn cannot load.
    attachIdleClip(turn,pose.id,pose.direction,0);
    cancelMotion.push(()=>turn.remove());
  }

  function gesture(from:HTMLElement,to:HTMLElement,reply:boolean){
    if(quiet.matches)return;
    const body=from.querySelector<HTMLElement>('.turned-ally,.map-figure');
    const dir=feet(to).x<feet(from).x?-1:1;
    const nod=body?.animate([
      {rotate:'0deg',scale:'1 1'},
      {rotate:dir*(reply?5:2.5)+'deg',scale:reply?'1 .965':'1 1.015',offset:.38},
      {rotate:'0deg',scale:'1 1'},
    ],{duration:560,easing:'ease-in-out'});
    if(nod)cancelMotion.push(()=>nod.cancel());
    const spark=document.createElement('span');
    spark.className='link-spark';
    spark.style.color=hues[from.dataset.hero!];
    thread.append(spark);
    const forward=from===mover;
    const sweep=spark.animate([
      {left:forward?'8%':'92%',opacity:0,scale:.25},
      {opacity:1,scale:1,offset:.3},
      {opacity:1,scale:1.25,offset:.62},
      {left:forward?'92%':'8%',opacity:0,scale:.3},
    ],{duration:530,easing:'ease-in-out'});
    sweep.onfinish=()=>spark.remove();
    cancelMotion.push(()=>{sweep.cancel();spark.remove();});
  }

  function end(){
    if(abort.signal.aborted)return;
    abort.abort();
    clearTimeout(turnTimer);
    clearTimeout(silentEnd);
    clearTimeout(replyTimer);
    cancelAnimationFrame(frame);
    caption.remove();
    cancelMotion.forEach(stop=>stop());
    if(pair)voice?.interruptAside();
  }

  face(caller,listener);
  gesture(caller,listener,false);
  const turnTimer=window.setTimeout(()=>face(listener,caller),145);
  const silentEnd=window.setTimeout(end,1080);
  // Audio can be disabled, busy or still loading. Always give a silent nod
  // unless the optional recording actually starts (its loading limit is 240ms).
  const replyTimer=window.setTimeout(()=>gesture(listener,caller,true),320);
  if(pair && voice){
    const [first,second]=pair;
    voice.aside(first,second,source=>{
      if(abort.signal.aborted)return;
      clearTimeout(replyTimer);
      clearTimeout(silentEnd);
      const start=source.context.currentTime;
      const answerAt=cues[second].start-cues[first].start;
      let answered=false;
      const show=(unit:HTMLElement,text:string)=>{
        const id=unit.dataset.hero!;
        caption.dataset.speaker=id;
        caption.style.setProperty('--speaker',hues[id]);
        portrait.src=faceUrl(id,answered?'trust':'resolve');
        words.textContent=text;
        field.append(caption);
        if(!quiet.matches)caption.animate([{opacity:0,translate:'0 6px'},{opacity:1,translate:'0 0'}],145);
      };
      show(caller,cues[first].text);
      source.addEventListener('ended',end,{once:true});
      // Follow the audio clock and both displayed sprites during camera motion.
      // Never wait for a line to finish before accepting the next command.
      const update=()=>{
        if(!thread.isConnected || document.hidden)return end();
        if(!answered && source.context.currentTime-start>=answerAt){
          answered=true;
          gesture(listener,caller,true);
          show(listener,cues[second].text);
        }
        const a=caller.getBoundingClientRect(), b=listener.getBoundingClientRect();
        const rect=field.getBoundingClientRect(), k=field.offsetWidth/rect.width;
        const speaker=answered?b:a;
        const x=((speaker.left+speaker.right)/2-rect.left)*k;
        const y=(Math.min(a.bottom-a.height*1.44,b.bottom-b.height*1.44)-rect.top)*k-12;
        const half=caption.offsetWidth/2;
        const center=Math.max(half+12,Math.min(field.offsetWidth-half-12,x));
        caption.style.left=center+'px';
        // If the heads are against the top edge, put the subtitle below the HP bars.
        const below=(Math.max(a.bottom,b.bottom)-rect.top)*k+101;
        caption.classList.toggle('below',y<94);
        caption.style.top=Math.min(506,y<94?below:Math.max(117,y))+'px';
        caption.style.visibility=x<0||x>field.offsetWidth?'hidden':'visible';
        frame=requestAnimationFrame(update);
      };
      update();
    });
  }
  for(const event of ['pointerdown','keydown','visibilitychange','pagehide'])
    window.addEventListener(event,end,{capture:true,signal:abort.signal});
  quiet.addEventListener('change',end,{signal:abort.signal});
  return end;
}
