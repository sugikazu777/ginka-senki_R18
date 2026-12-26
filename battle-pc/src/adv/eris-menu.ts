import './eris-menu.css';
import {cover,erisSlots,playSlot} from './eris';

const menu=document.querySelector<HTMLElement>('#garden')!;
const name=document.querySelector<HTMLInputElement>('#name')!;
const status=document.querySelector<HTMLElement>('#status')!;
const resume=document.querySelector<HTMLButtonElement>('#resume')!;
const all=document.querySelector<HTMLButtonElement>('#all')!;
const entries=document.querySelector<HTMLElement>('#entries')!;
const key='ginka.eris.reading.v1';
type Bookmark={id:string;through:boolean};
let saved:Bookmark|undefined;
const finished=new Set<string>();
try{
  const data=JSON.parse(localStorage.getItem(key)??'{}');
  name.value=data.name??localStorage.getItem('ginka.playerName')??'';
  saved=data.saved;
  for(const id of data.finished??[])finished.add(id);
}catch{}
function save(){
  try{
    localStorage.setItem(key,JSON.stringify({name:name.value,saved,finished:[...finished]}));
  }catch{status.textContent='この環境では中断位置を保存できません'}
}

menu.style.setProperty('--garden','url("'+cover+'")');
const params=new URLSearchParams(location.search);
const requested=params.get('slot');
const previewId=import.meta.env.DEV ? params.get('preview') : null;
const previewSlot=erisSlots.findIndex(s=>s.lines.some(row=>row.id===previewId));
const preview=previewSlot>=0;
const buttons=erisSlots.map(({placement,chapters},slot)=>{
  const button=document.createElement('button');
  button.dataset.slot=placement;
  const number=document.createElement('small'),title=document.createElement('span'),mark=document.createElement('i');
  number.textContent=chapters.length===1?chapters[0].number:'第六・七章';
  title.textContent=chapters.map(c=>c.title).join(' ／ ');
  button.append(number,title,mark);
  button.onclick=()=>start(slot,false);
  entries.append(button);
  return button;
});
function show(){
  if(preview){
    entries.hidden=resume.hidden=true;
    const chapter=erisSlots[previewSlot].chapters[Number(previewId![2])-previewSlot-1];
    all.textContent=chapter.number+'　'+previewId+' から試遊';
    status.textContent='試遊中は中断位置と読了記録を保存しません';
    menu.hidden=false;
    all.focus();
    return;
  }
  for(const [i,button] of buttons.entries()){
    button.querySelector('i')!.textContent=finished.has(erisSlots[i].id)?'読了':'';
  }
  const slot=erisSlots.findIndex(s=>s.lines.some(row=>row.id===saved?.id));
  resume.hidden=slot<0;
  if(saved&&slot>=0){
    const {id,through}=saved;
    resume.textContent='続きから　'+erisSlots[slot].chapters[Number(id[2])-slot-1].number;
    resume.onclick=()=>start(slot,through,erisSlots[slot].lines.findIndex(row=>row.id===id));
    resume.title=id;
  }
  menu.hidden=false;
}
let muted=false;
function start(slot:number,through:boolean,startBeat=0,autoStart=false,skip=false){
  menu.hidden=true;
  status.textContent='';
  const current=erisSlots[slot];
  const pressed=(id:string)=>player.root.querySelector('[data-spatial='+id+']')?.getAttribute('aria-pressed')==='true';
  const pause=()=>{
    muted=pressed('sound');
    player.destroy();
    show();
    if(!resume.hidden)resume.focus();
  };
  const player=playSlot(slot,name.value.trim()||'従者',{
    startBeat,autoStart,
    onBeat(index){
      if(preview)return;
      saved={id:current.lines[index].id,through};
      save();
    },
    onClose:pause,onContinue:pause,
    onEnd(){
      muted=pressed('sound');
      if(preview){show();return}
      finished.add(current.id);
      if(through&&slot+1<erisSlots.length){
        saved={id:erisSlots[slot+1].lines[0].id,through};
        save();
        start(slot+1,true,0,pressed('auto'),pressed('skip'));
        return;
      }
      saved=undefined;
      save();
      show();
      status.textContent=through?'エリスとの恋愛編　完':current.chapters.at(-1)!.number+'　読了';
      buttons[Math.min(slot+1,buttons.length-1)].focus();
    },
  });
  const bar=player.root.querySelector('.spatial-toolbar')!;
  const exit=document.createElement('button');
  exit.type='button';
  exit.textContent='中断';
  exit.dataset.spatial='pause';
  exit.onclick=pause;
  bar.append(exit);
  if(muted)bar.querySelector<HTMLButtonElement>('[data-spatial=sound]')!.click();
  if(skip)bar.querySelector<HTMLButtonElement>('[data-spatial=skip]')!.click();
}
all.onclick=()=>preview
  ? start(previewSlot,false,erisSlots[previewSlot].lines.findIndex(row=>row.id===previewId))
  : start(0,true);
show();
buttons.find(b=>b.dataset.slot===requested)?.focus();
