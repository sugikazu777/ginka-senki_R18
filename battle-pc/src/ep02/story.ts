import rows from './story.json';
import type {Progress} from './progress';
import type {Beat, SpatialScene, Cue} from '../adv/spatial/types';
const media = import.meta.glob('../../assets/events/ep02/*', { eager:true, query:'?url', import:'default' }) as Record<string,string>;
export function asset(key:string) {
  const ext = key.includes('_BGM-') ? 'mp3' : /_(VO|SE)-/.test(key) ? 'wav' : 'webp';
  const url=media['../../assets/events/ep02/'+key+'.'+ext];
  if(!url) throw Error('第2話 素材なし '+key);
  return url;
}

export function included(id:string,p:Progress) {
  switch(id){
    case 'S02-041':case 'S02-042':return p.firstChoice==='B';
    case 'S02-043':case 'S02-044':return p.firstChoice==='A';
    case 'S02-045':return !p.firstChoice;
    case 'S04-015':return p.herbSide==='A';
    case 'S04-016':return p.herbSide==='B';
    case 'S05-031':return p.ch2_battle_healed;
    case 'S05-032':return !p.ch2_battle_healed;
    case 'S06-010':return !!p.belowHalf;
    default:return true;
  }
}
export function episodeScene(p:Progress,save:()=>void):SpatialScene {
  const withdrawal=p.mode==='event';
  const chapter=rows.filter(r=>withdrawal ? /^BATTLE-01[567]$/.test(r.id) : r.id.startsWith('S0'+p.scene+'-'));
  const title=withdrawal?'銀爪の迅狼':chapter[0].line;
  const soundFiles:Record<string,string>={};
  const forest='EP02_S01-001_SE-01';
  let image='';
  const beats=chapter.map((r,i):Beat=>{
    if(r.image) image=asset(r.image);
    const actions:Cue[]=[];
    const cue=(action:Cue['action'])=>actions.push({at:0,action});
    if(r.music && i>0) {
      cue({type:'musicTrack',src:asset(r.music)});
      cue({type:'bgm',level:1});
    }
    if(r.id==='S01-015'||r.id==='S06-050') cue({type:'bgm',level:0,fadeMs:r.id==='S01-015'?2000:5000});
    if(r.id==='S04-002'){
      cue({type:'silenceMusicNow'});
      cue({type:'ambience'});
    }
    if(['S02-013','S03-001','S04-001','S05-001'].includes(r.id)){
      soundFiles[forest]=asset(forest);
      cue({type:'ambience',sound:forest});
    }
    if(r.se){
      soundFiles[r.se]=asset(r.se);
      if(/_SE-(01|02|12|13)$/.test(r.se)) cue({type:'ambience',sound:r.se});
      else cue({type:'sound',value:r.se});
    }
    const choice=r.role==='選択肢',head=r.role==='場タイトル';
    const name=r.role==='従者'?localStorage.getItem('ginka.playerName')||'従者':r.role;
    // 口を開くまでの間と、読み終わったあとに絵を見せる間を分ける。
    const lead=r.id==='S03-032'?550:0;
    const holds:Record<string,number>={
      'S01-010':5300,'S03-017':5000,'S03-051':1450,
      'S04-002':3300,'S06-020':4300,'S06-050':5100,'S06-053':4700,
    };
    const duration=holds[r.id]??(head?2200:Math.max(1950,950+r.line.length*78));
    return {id:r.id,location:title,image,actions,group:i+1,lead,
      text:choice?'':r.line,speakerName:head||r.role==='ト書き'||choice?'':name,
      timedCut:head,duration:lead+Math.max(duration,(r.ms??0)+500),
      captionCues:r.captions,
      voice:r.voice?{src:asset(r.voice),durationMs:r.ms!}:undefined,
      skip:()=>!included(r.id,p),
      choices:choice?(['A','B'] as const).map((side,j)=>({
        text:r.line.split(' ／ ')[j],onPick:()=>{p.herbSide=side;save();}
      })):undefined};
  });
  return {title,background:beats[0].image!,music:asset(chapter[0].music??(withdrawal?'EP02_S04-018_BGM-05':'EP02_S03-020_BGM-04')),beats,actors:[],soundFiles};
}
