import first from './eris-01.json';
import route from './eris-route.json';
import {SpatialPlayer} from './spatial/player';
import type {Beat, Cue, SpatialScene} from './spatial/types';

const media = import.meta.glob([
  '../../assets/events/eris-01/*',
  '../../assets/events/eris-route/*',
  // Keep the previous ER2-029 artwork available locally without bundling it.
  '!../../assets/events/eris-route/RER_ER2-029_CG-03_GPT_20261225-01.png',
  '../../assets/events/ep02/EP02_S01-007_SE-LULU-01.wav',
  '../../assets/events/ep02/EP02_S01-017_SE-LULU-02.wav',
  '../../assets/events/ep02/EP02_S05-023_SE-LULU-04.wav',
  '../../assets/events/ep02/EP02_S06-048_SE-LULU-05.wav',
  '../../assets/events/ep02/EP02_S06-009_SE-13.wav',
  '../../assets/events/ep02/EP02_S06-020_SE-14.wav',
  '../../assets/events/ep02/EP02_S06-009_BG-08.webp',
  '../../assets/events/ep02/EP02_S03-020_BGM-04.mp3',
  '../../assets/events/ep01-lilia-light/SE-105_Claude_20261210-1.wav',
  '../../assets/events/ep01-v2-audio/EP01_{LIGHT-002_SE-V2-16,LIGHT-A04_SE-V2-20,PRE-011_SE-V2-02}_*.wav',
], {eager:true,query:'?url',import:'default'}) as Record<string,string>;
const assets: Record<string,{path:string;durationMs?:number}> = {...first.assets,...route.assets};
function url(key: string) {
  const src = media['../../assets/events/' + assets[key]?.path];
  if (!src) throw new Error('Missing Eris media: ' + key);
  return src;
}

type Line = {
  id:string; role:string; text:string; image:string; pose?:string; second?:string;
  voice?:string; music?:string; ambient?:string; effects?:string[]; video?:string;
};
const opening:Line[]=first.beats.map(b=>({
  id:b.id, role:b.role, text:b.text, image:String(b.visual>=19?1:b.visual),
  pose:b.visual>=19?String(b.visual):undefined, voice:b.voice??undefined,
  effects:b.se?[b.se]:undefined, ambient:b.id==='ER1-001'?first.ambience:undefined,
  music:b.id==='ER1-003'?first.music:undefined,
}));
const lines:Line[]=[...opening,...route.beats];
const labels=lines.filter(b=>b.role==='場タイトル').map((b,i)=>({
  title:b.text.slice(1,-1), number:'第'+'一二三四五六七'[i]+'章',
}));
export const erisSlots=['S04','S06','S09','S11','S12','S14'].map((placement,i)=>({
  placement, id:'R-ERI-00'+(i+1), chapters:labels.slice(i,i===5?7:i+1),
  lines:lines.filter(b=>Math.min(Number(b.id[2]),6)===i+1),
}));
export const cover=url('ER3-010');

// Keep the script's references even when no approved sound exists yet.
const pending=new Set(['RMI_MI3-010_SE-01','RMI_MI3-059_SE-03','RLI_LI7-129_SE-04']);
const black=new Set(['ER1-037','ER3-035','ER5-039']);
const pauses:Record<string,number>={'ER4-006':1400,'ER4-023k':3200,'ER4-030a':2500};
const rain='RER_ER6-001_SE-01', morning='RER_ER7-001_SE-01';

export function erisScene(slot:number,name:string):SpatialScene {
  const {lines:rows,chapters}=erisSlots[slot];
  const layers=[...new Set(rows.flatMap(b=>[b.pose,b.second]).filter((k):k is string=>!!k))]
    .map(key=>({id:'pose'+key,src:url(key)}));
  const musicStartBeat=rows.findIndex(b=>b.music);
  const soundFiles:Record<string,string>={};
  let scored=false;
  const beats=rows.map((row,i):Beat=>{
    const {id,voice,video}=row;
    const title=row.role==='場タイトル', last=i===rows.length-1, dawn=id==='ER6-145';
    const chapter=labels[Number(id[2])-1];
    const text=row.text.replaceAll('【プレイヤー名】',()=>name);
    const actions:Cue[]=[];
    const cue=(action:Cue['action'],at=0)=>actions.push({action,at});
    for(const layer of layers){
      const second=layer.id==='pose'+row.second;
      if(i===0||row.pose!==rows[i-1].pose||second||layer.id==='pose'+rows[i-1]?.second)
        cue({type:'layer',id:layer.id,visible:layer.id==='pose'+row.pose});
      if(second)cue({type:'layer',id:layer.id,visible:true},1550);
    }

    if(row.ambient){
      soundFiles[row.ambient]=url(row.ambient);
      if(id!=='ER7-001')cue({type:'ambience',sound:row.ambient,level:id.startsWith('ER5-') ? .45 : 1});
    }
    if(id==='ER5-006')cue({type:'ambience',fadeMs:400});
    if(id==='ER6-116'||id==='ER6-137')
      cue({type:'ambience',sound:rain,level:id==='ER6-116'?.45:1,fadeMs:700});
    if(row.music){scored=true;cue({type:'musicTrack',src:url(row.music)})}
    const stop=id==='ER5-026'||id==='ER6-137'||id==='ER7-001';
    if(stop)scored=false;
    if(scored)cue({type:'bgm',level:id==='ER1-036'||id==='ER1-037'?.44:voice?.67:1,fadeMs:row.music?1600:250});
    else if(stop&&id!=='ER7-001')cue({type:'bgm',level:0,fadeMs:620});
    else cue({type:'silenceMusicNow'});

    const effects=(row.effects??[]).filter(key=>!pending.has(key));
    let soundMs=0;
    for(const key of effects){
      soundFiles[key]=url(key);
      cue({type:'sound',value:key},soundMs);
      soundMs+=assets[key].durationMs!;
    }
    const voiceMs=voice?assets[voice].durationMs!:0;
    const lead=id==='ER2-028'||id==='ER4-007'?500:0;
    const reading=Math.min(10500,1120+Array.from(text).length*119);
    const duration=pauses[id]??(title?(id==='ER7-001'?1800:2600):
      Math.max(2050,reading,voiceMs+650,soundMs+600,id==='ER6-144'?4500:0)+lead+(dawn?3400:last?1100:0));
    if(black.has(id))cue({type:'fade',opacity:1,duration:0});
    if(lead||id==='ER7-001'){
      cue({type:'fade',opacity:1,duration:0});
      cue({type:'fade',opacity:0,duration:lead||1100},lead?180:0);
    }
    if(dawn){
      cue({type:'bgm',level:0,fadeMs:1300},duration-3400);
      cue({type:'fade',opacity:1,duration:1400},duration-3400);
      cue({type:'ambience',sound:morning,fadeMs:2000},duration-2000);
    }else if(last){
      cue({type:'fade',opacity:1,duration:900},duration-900);
      cue({type:'bgm',level:0,fadeMs:950},duration-1000);
      cue({type:'ambience',fadeMs:950},duration-1000);
    }
    return {
      id,text,actions,duration,lead,location:chapter.title,image:url(row.image),
      readingLabel:chapter.number+'　'+chapter.title,
      speakerName:title||row.role==='ト書き'?'':row.role,
      timedCut:title||last||dawn||!text,titleCard:title,replayEffect:effects[0],
      voice:voice?{src:url(voice),durationMs:voiceMs,gain:.9*(
        id==='ER1-037'?.61:id==='ER1-028'?.74:['ER1-030','ER1-032'].includes(id)?.87:1)}:undefined,
      clip:video?{src:url(video),loop:id!=='ER6-144',continueLoop:true,revealStillOnEnd:id==='ER6-144',
        cycleSeconds:video==='ER6-116-movie'?80/24:undefined}:undefined,
    };
  });
  return {
    title:chapters.map(c=>c.title).join('・'), actors:[],background:beats[0].image!,
    beats,layers,soundFiles,music:url(rows[musicStartBeat].music!),musicStartBeat,
    mix:{music:.32,ambience:.45,effects:.78},
  };
}

export function playSlot(slot:number,name:string,options:ConstructorParameters<typeof SpatialPlayer>[1]){
  const scene=erisScene(slot,name);
  const player:SpatialPlayer=new SpatialPlayer(scene,{
    readingLabel:scene.beats[0].readingLabel,...options,
    onBeat(index){
      // A soft backdrop fills the unused area around landscape art on portrait screens.
      player.root.style.setProperty('--backdrop','url("'+scene.beats[index].image+'")');
      options.onBeat?.(index);
    },
  });
  player.root.classList.add('eris-story');
  player.root.querySelector('.spatial-loading')!.textContent='『'+scene.title+'』を準備しています…';
  return player;
}

// Preserve the original preview link and return destination.
export function playEris(done:()=>void){
  playSlot(0,'従者',{onEnd:done,onClose:done,onContinue:done});
}
