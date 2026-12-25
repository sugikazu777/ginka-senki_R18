import './style.css';
import './returnMenu.css';
import {standingHeightRatio} from '../characterHeight';
import {AdvAudio} from './audio';
import {story,nodes,asset,portrait,fieldPortrait,names,titles,displayText,SAVE_KEY,type StoryNode} from './data';
import {SpatialPlayer} from './spatial/player';
import type {Beat} from './spatial/types';

type Options={entry:string;name:string;arrival?:boolean;onComplete:()=>void};
type Portrait = {src:string; expression:string; field:boolean};
type Frame = {node:StoryNode;cast:Map<string,Portrait>;effect?:string};

/** Compile the original node script into the same beats as episode ADV.
 * Only the chapter-finale script uses a detour through the courtyard. */
function finaleScript(entry:string, name:string) {
  const start = nodes.get(entry)?.scene;
  if(!start) throw new Error('Unknown story entry: '+entry);
  const arrival = start === 'round2' || start === 'round3';
  const order = arrival ? [start] : ['scene1','optional','scene2','scene3'];
  const frames:Frame[] = [], beats:Beat[] = [];
  let courtyard = start === 'optional', startBeat = -1;
  for(const section of order){
    const cast = new Map<string,Portrait>();
    let effect:string|undefined;
    for(const id of story.sections[section as keyof typeof story.sections]){
      const n=nodes.get(id)!;
      if(id===entry)startBeat=beats.length;
      if(n.kind==='speaker' && n.speaker){
        const src=portrait(n.speaker,n.expression,n.scene);
        if(src){
          cast.set(n.speaker,{src,expression:n.expression||'neutral',field:!!fieldPortrait(n.speaker,n.scene)});
          if(cast.size>3)cast.delete(cast.keys().next().value!);
          effect=n.effect??undefined;
        }
      }
      if(n.kind==='direction'&&n.raw.includes('ローザはリリアの返答を待たず'))cast.delete('rosa');
      if(n.kind==='narration'&&n.raw.startsWith('ローザは街道側'))for(const actor of ['rosa','serena','elis'])cast.delete(actor);
      const choice=n.kind==='choice', battle=n.kind==='transition'&&n.next==='battle';
      if(!choice&&!battle&&n.kind!=='dialogue'&&n.kind!=='narration')continue;
      frames.push({node:n,cast:new Map(cast),effect});
      effect=undefined;
      const text=choice?'':displayText(n.text,name);
      beats.push({
        id, location:titles[section], image:asset('bg-'+n.bg+'.webp'), text, actions:[],
        direction:n.stage_direction||undefined,
        speakerName:n.kind==='narration'?'':n.speaker==='player'?name:names[n.speaker||'']||'',
        duration:battle?650:Math.max(2800,text.length*85),timedCut:battle,
        skip:section==='optional'?()=>!courtyard:undefined,
        choiceTitle:choice?n.text:undefined,
        choices:choice?n.choice?.map(c=>({text:c.text,onPick:()=>{courtyard=c.next===story.entries.optional}})):undefined,
      });
    }
  }
  if(startBeat<0||!beats[startBeat])throw new Error('Story entry is not playable: '+entry);
  // Restore portraits from preceding instructions without inserting unread lines into the log.
  return {beats:beats.slice(startBeat),frames:frames.slice(startBeat)};
}

function displayCast(container:HTMLElement,{cast,node,effect}:Frame){
  container.dataset.count=String(cast.size);
  for(const image of Array.from(container.querySelectorAll('img'))){
    if(!cast.has(image.dataset.character!))image.remove();
  }
  let index=0;
  for(const [id,pose] of cast){
    let image=container.querySelector<HTMLImageElement>('[data-character="'+id+'"]');
    if(!image){
      image=new Image();
      image.className='adv-actor';
      image.alt='';
      image.dataset.character=id;
    }
    if(container.children[index]!==image)container.insertBefore(image,container.children[index]??null);
    index++;
    if(image.getAttribute('src')!==pose.src)image.src=pose.src;
    if(pose.field)image.style.setProperty('--standing-height',String(standingHeightRatio(id)));
    else image.style.removeProperty('--standing-height');
    image.dataset.expression=pose.expression;
    image.classList.toggle('adv-dim',!!node.speaker&&node.speaker!==id);
    image.classList.remove('adv-shake','adv-nod');
    if(id===node.speaker&&(effect==='shake'||effect==='nod')){
      void image.offsetWidth;
      image.classList.add('adv-'+effect);
    }
  }
}

export function playFinale(options:Options){
  const {beats,frames}=finaleScript(options.entry,options.name);
  const soundtrack=new AdvAudio();
  const cast=document.createElement('div');
  cast.className='adv-cast';
  cast.setAttribute('aria-hidden','true');
  const title=document.createElement('div');
  title.className='adv-scene-title';
  const flash=document.createElement('div');
  flash.className='adv-flash';
  const complete=()=>{
    if(!options.arrival)try{localStorage.removeItem(SAVE_KEY)}catch{/* Storage may be disabled. */}
    options.onComplete();
  };
  const player=new SpatialPlayer({title:'銀の小鹿亭',background:beats[0].image!,actors:[],beats}, {
    readingLabel:'第一章',soundtrack,onEnd:complete,onClose:complete,onContinue:complete,
    onBeat(i){
      const frame=frames[i],n=frame.node,root=player.root;
      root.dataset.node=n.id;
      if(root.dataset.scene!==n.scene){
        root.dataset.scene=n.scene??'';
        title.textContent=titles[n.scene??''];
        title.classList.remove('adv-title-reveal');
        void title.offsetWidth;
        title.classList.add('adv-title-reveal');
      }
      displayCast(cast,frame);
      soundtrack.music(n.bgm);
      if(n.kind==='transition'){
        soundtrack.se('battle-start');
        flash.classList.add('adv-flashing');
        root.classList.add('adv-leaving');
        return;
      }
      soundtrack.se(n.se);
      if(!options.arrival)try{
        localStorage.setItem(SAVE_KEY,JSON.stringify({hash:story.sha256,id:n.id,name:options.name}));
      }catch{/* Storage may be disabled. */}
    },
  });
  player.root.classList.add('finale');
  player.root.querySelector('.spatial-world')!.append(cast,title);
  player.root.querySelector('.spatial-loading')!.textContent='場面を読み込み中…';
  player.root.append(flash);
  return player;
}

export function playArrival(round:number):Promise<void>{
  if(round!==2&&round!==3)return Promise.resolve();
  return new Promise(resolve=>{
    let name='従者';
    try{name=localStorage.getItem('ginka.playerName')||name}catch{}
    playFinale({entry:story.entries[round===2?'round2':'round3'],name,arrival:true,onComplete:resolve});
  });
}
