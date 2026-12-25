import chapter from './eris-01.json';
import {SpatialPlayer} from './spatial/player';
import type {Beat, Cue, SpatialScene} from './spatial/types';

const media = import.meta.glob([
  '../../assets/events/eris-01/*',
  '../../assets/events/ep02/EP02_S01-007_SE-LULU-01.wav',
  '../../assets/events/ep02/EP02_S01-017_SE-LULU-02.wav',
  '../../assets/events/ep02/EP02_S05-023_SE-LULU-04.wav',
], {eager:true,query:'?url',import:'default'}) as Record<string,string>;
const assets: Record<string,{path:string;durationMs?:number}> = chapter.assets;
function url(key: string | number) {
  const src = media['../../assets/events/' + assets[key].path];
  if (!src) throw new Error('Missing ER1 media: ' + key);
  return src;
}

// A preview of R-ERI-001. The campaign owns event selection and save state.
export function playEris(done: () => void) {
  const layers = [19,22,24,26,28].map(key=>({id:'pose'+key,src:url(key)}));
  const soundFiles: Record<string,string> = {[chapter.ambience]:url(chapter.ambience)};
  const beats = chapter.beats.map((row,i): Beat => {
    const n=i+1, last=n===chapter.beats.length;
    const actions: Cue[] = layers.map(layer=>({
      at:0,action:{type:'layer',id:layer.id,visible:layer.id==='pose'+row.visual},
    }));
    if (n===1) actions.push({at:0,action:{type:'ambience',sound:chapter.ambience}});
    if (n<=2) actions.push({at:0,action:{type:'silenceMusicNow'}});
    else actions.push({at:0,action:{type:'bgm',level:n>=36?.44:row.voice?.67:1,fadeMs:n===3?1600:250}});
    if (row.se) {
      soundFiles[row.se]=url(row.se);
      actions.push({at:0,action:{type:'sound',value:row.se}});
    }
    const audio=row.voice||row.se;
    const durationMs=audio ? assets[audio].durationMs! : 0;
    const duration=n===1?2600:Math.max(2050,Math.min(9700,1120+Array.from(row.text).length*119),durationMs+(last?1180:650));
    if(last) actions.push({at:duration-720,action:{type:'fade',opacity:1,duration:720}});
    return {
      id:row.id,text:row.text,actions,duration,location:chapter.title,
      image:url(row.visual>=19?1:row.visual),
      speakerName:n===1||row.role==='ト書き'?'':row.role,
      timedCut:n===1||last,titleCard:n===1,replayEffect:row.se??undefined,
      voice:row.voice ? {src:url(row.voice),durationMs,gain:.9*(last?.61:n===28?.74:n===30||n===32?.87:1)} : undefined,
    };
  });
  const scene:SpatialScene={
    title:chapter.title,actors:[],background:url(1),beats,layers,soundFiles,
    music:url(chapter.music),musicStartBeat:2,mix:{music:.32,ambience:.45,effects:.78},
  };
  const player=new SpatialPlayer(scene,{
    readingLabel:chapter.chapter+'　'+chapter.title,onEnd:done,onClose:done,onContinue:done,
  });
  player.root.classList.add('eris-story');
}
