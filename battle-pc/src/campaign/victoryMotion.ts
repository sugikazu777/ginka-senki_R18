import {battlePose,faceOpponent} from './allyFacing';
import {feet} from './combatFx';
import './victoryMotion.css';

const sheets=import.meta.glob<string>(
  '../../assets/images/collections/tactical-battle/victory-v1/*.webp',
  {eager:true,query:'?url',import:'default'},
);
const ready=new Map<string,HTMLImageElement>();
// The 8 x 6 sheets are one-shot clips. Their origins match the original
// left and right attack cells (384 x 256); never mirror the shield or sword.
const gestures:Record<string,{left:boolean;start:number;length:number}>={
  lilia: {left:false,start:230,length:2100},
  mina:  {left:true, start:560,length:2320},
  fiona: {left:false,start:350,length:2220},
  elis:  {left:true, start:640,length:2230},
  rosa:  {left:false,start:290,length:2060},
  serena:{left:true, start:520,length:2270},
};

export function prepareVictory(ids:string[]) {
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  for(const id of ids){
    const url=sheets['../../assets/images/collections/tactical-battle/victory-v1/'+id+'.webp'];
    if(!url||ready.has(id))continue;
    const image=new Image();
    image.decoding='async';
    image.src=url;
    ready.set(id,image);
    void image.decode().catch(()=>ready.delete(id));
  }
}

const frames:Keyframe[]=Array.from({length:48},(_,i)=>({
  backgroundPosition:((i%8)*100/7)+'% '+(Math.floor(i/8)*100/5)+'%',
  easing:'steps(1,end)',
}));

// Fit the actual survivors without touching the player's zoom or pan.
function groupShot(world:HTMLElement,heroes:HTMLElement[]) {
  const points=heroes.map(feet);
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const left=Math.min(...xs),right=Math.max(...xs);
  const top=Math.min(...ys)-130,bottom=Math.max(...ys)+12;
  const width=world.parentElement!.clientWidth;
  const scale=Math.min(1.8,(width-100)/(right-left+186),424/(bottom-top));
  const x=width/2-(left+right)/2*scale,y=292-(top+bottom)/2*scale;
  return world.animate([{transform:world.style.transform},
    {transform:`translate(${x}px,${y}px) scale(${scale})`}],
    {duration:740,easing:'cubic-bezier(.25,.05,.23,1)',fill:'forwards'});
}

export function standDown(world:HTMLElement,casualties:number,living:Set<string>){
  const heroes=Array.from(world.querySelectorAll<HTMLElement>('.piece.player[data-hero]:not([hidden])'))
    .filter(node=>living.has(node.dataset.unit!));
  const turns:HTMLElement[]=[];
  const motion:Animation[]=[];
  const timers:number[]=[];
  world.classList.add('stand-down');
  if(heroes.length)motion.push(groupShot(world,heroes));
  for(const hero of heroes){
    const body=hero.querySelector<HTMLElement>('.map-figure');
    if(!body)continue;
    const id=hero.dataset.hero!;
    const clip=gestures[id],image=ready.get(id);
    const turn=document.createElement('span');
    turns.push(turn);
    turn.className='after-battle';
    hero.insertBefore(turn,body);
    // A cheerful wave would be out of place when a companion has fallen.
    if(clip && image?.complete && image.naturalWidth && !(casualties && id==='mina')){
      turn.classList.add('victory-motion');
      const sprite=document.createElement('span');
      // Rosa's sword sweep needs a 352px cell with 58px more room on the left.
      const size=id==='rosa'?352:256;
      sprite.style.left=(id==='rosa'?-10:clip.left?88:48)/384*100+'%';
      sprite.style.width=size/384*100+'%';
      sprite.style.height=size/256*100+'%';
      sprite.style.backgroundImage='url("'+image.src+'")';
      turn.append(sprite);
      // Only the settling hair and fabric continue during the spoken reply.
      motion.push(sprite.animate(frames.slice(0,40),{
        duration:clip.length,delay:clip.start,fill:'backwards',
      }));
      motion.push(sprite.animate(frames.slice(39),{
        delay:clip.start+clip.length,duration:580,direction:'alternate',iterations:Infinity,
      }));
      timers.push(window.setTimeout(()=>turn.classList.add('playing'),clip.start));
    }else{
      const p=feet(hero);
      const distance=(n:HTMLElement)=>Math.hypot(feet(n).x-p.x,feet(n).y-p.y);
      const friend=heroes.filter(n=>n!==hero).sort((a,b)=>distance(a)-distance(b))[0];
      if(friend){
        turn.classList.add('turned-ally');
        faceOpponent(turn,battlePose(id,p,feet(friend)));
        timers.push(window.setTimeout(()=>turn.classList.add('playing'),650));
      }
      motion.push(turn.animate([{translate:'-50% 0'},{translate:'-50% 6px',offset:.55},
        {translate:'-50% 2px'}],{delay:680,duration:730,fill:'forwards'}));
    }
  }
  timers.push(window.setTimeout(()=>world.classList.add('look-back'),215));
  return ()=>{
    timers.forEach(t=>clearTimeout(t));
    world.classList.remove('stand-down','look-back');
    motion.forEach(a=>a.cancel());
    turns.forEach(el=>el.remove());
  };
}
