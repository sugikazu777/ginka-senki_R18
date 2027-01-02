import {validMonsterSheet} from './monsterSheet';
import {enemyDuration} from './enemyPace';

// Eight columns, two rows per take. The wolves share a four-take layout.
const pack = ['crouch','pant','flinch','listen'] as const;
const takes:Record<string,readonly string[]> = {
  bandit:pack, soldier:pack, merc:pack, mage:pack,
  garda:['pant'], vera:['pant'], morgana:['pant'], helga:['pant'],
  armor:['stamp'], ingrid:['stamp'], archer:['dive'],
};
const sheets=import.meta.glob<string>('../../assets/images/collections/tactical-battle/beast-reactions/*.webp',
  {eager:true,query:'?url',import:'default'});
const cache=new Map<string,HTMLImageElement>();

// Share the map's preload pass. A missing or late take falls back to the
// original signal or idle clip without holding the battle clock.
export function prepareBeast(id:string) {
  if(cache.has(id) || !takes[id])return;
  const url=sheets['../../assets/images/collections/tactical-battle/beast-reactions/'+id+'.webp'];
  if(!url)return;
  const image=new Image();
  image.src=url;
  cache.set(id,image);
}

function take(id:string,action:string) {
  const image=cache.get(id);
  const index=takes[id]?.indexOf(action)??-1;
  if(!image || index<0)return;
  const rows=takes[id].length*2;
  if(!validMonsterSheet(image, rows))return;
  return {
    url:image.src, rows, size:224/152,
    frames:Array.from({length:16},(_,i)=>({
      backgroundPositionX:i%8*100/7+'%',
      backgroundPositionY:(index*2+Math.floor(i/8))*100/(rows-1)+'%',
      easing:'steps(1,end)',
    })),
  };
}

export function beastCue(id:string,cue:'listen'|'flinch'|'prepare'){
  const action=cue==='prepare' ? (id==='archer'?'dive':'stamp') : cue;
  const clip=take(id,action);
  return clip && {...clip,action};
}

export function watchBeast(clip:HTMLElement,id:string,index:number,base:HTMLImageElement,critical:boolean) {
  const action=critical?'pant':'crouch';
  const image=cache.get(id);
  if(!image || !takes[id].includes(action))return;
  function mount(){
    const pose=take(id,action);
    if(!pose || !clip.isConnected)return;
    clip.dataset.behavior=action;
    clip.style.backgroundImage='url("'+pose.url+'")';
    clip.style.backgroundSize='800% '+pose.rows*100+'%';
    clip.style.animation='none';
    clip.style.width=pose.size*100+'%';
    clip.style.bottom=(base.naturalHeight/base.naturalWidth-pose.size)*50+'%';
    // Keep each animal's breathing phase across selection and undo renders.
    const duration=enemyDuration((critical?490:1350)+index*37%127);
    const delay=-((Number(document.timeline.currentTime)+index*503)%(2*duration));
    clip.animate(pose.frames,{duration,delay,direction:'alternate',iterations:Infinity});
  }
  if(image.complete)mount();
  else image.addEventListener('load',mount,{once:true});
}
