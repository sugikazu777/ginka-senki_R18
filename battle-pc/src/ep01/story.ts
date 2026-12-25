import {usesLab} from '../campaign/encounter';
import {SpatialPlayer} from '../adv/spatial/player';
import type {ActorSpec,Beat,Cue,Performance,SpatialScene} from '../adv/spatial/types';
import {asset,liliaArmoredStanding,minaArmoredStanding} from '../adv/data';
import dialogue from './dialogue.json';
import returnReview from './return-review.json';
import durations from '../../assets/audio/dialogue/ep01/duration.json';
import morning from '../../assets/audio/music/inn/breakfast-yue2-full/song.mp3?url';
import evening from '../../assets/audio/music/inn/dinner-yue2-full/song.mp3?url';
import resident from '../../assets/images/collections/inn-dining/dinner/landlady.png?url';
import fence from '../../assets/images/collections/tactical-battle/v2/prop-fence.webp?url';
import basket from '../../assets/images/collections/inn-dining/dinner/turnips.png?url';
import {firstChapterStartRules,initial,load,store,type Progress} from './progress';
import tracksClip from '../../assets/video/events/ep01/s02/lilia-inspects-tracks.mp4?url';
import landingClip from '../../assets/video/events/ep01/s03/mina-fence-landing.mp4?url';
import blushReplyClip from '../../assets/video/events/ep01/s05/mina-blush-reply.mp4?url';
import './style.css';
import {innScene,returnVisitScene} from './inn';
import {chooseDestination,playLiliaLight,playLiliaPrivate} from '../adv/postBattle';
const images:Record<string,string>={
  'forest-acting.webp': new URL('../../assets/images/collections/forest/ep01-forest-acting.webp', import.meta.url).href,
  'hanna.webp': new URL('../../assets/images/characters/hanna/standing/ep01-hanna.webp', import.meta.url).href,
  'lilia-conversation.webp': new URL('../../assets/images/characters/lilia/standing/ep01-lilia-conversation-revised.webp', import.meta.url).href,
  'lilia-emotion.webp': new URL('../../assets/images/characters/lilia/actions/ep01-lilia-emotion.webp', import.meta.url).href,
  'lilia-field.webp': new URL('../../assets/images/characters/lilia/actions/ep01-lilia-field.webp', import.meta.url).href,
  'lilia-journey-hem.webp': new URL('../../assets/images/characters/lilia/actions/ep01-lilia-journey-hem.webp', import.meta.url).href,
  'lilia-journey.webp': new URL('../../assets/images/characters/lilia/actions/ep01-lilia-journey.webp', import.meta.url).href,
  'lilia-standing.webp': liliaArmoredStanding,
  'mina-conversation.webp': new URL('../../assets/images/characters/mina/standing/ep01-mina-conversation-revised.webp', import.meta.url).href,
  'mina-emotion.webp': new URL('../../assets/images/characters/mina/actions/ep01-mina-emotion.webp', import.meta.url).href,
  'mina-fence.webp': new URL('../../assets/images/characters/mina/actions/ep01-mina-fence.webp', import.meta.url).href,
  'mina-field.webp': new URL('../../assets/images/characters/mina/actions/ep01-mina-field.webp', import.meta.url).href,
  'mina-journey-hem.webp': new URL('../../assets/images/characters/mina/actions/ep01-mina-journey-hem.webp', import.meta.url).href,
  'mina-journey.webp': new URL('../../assets/images/characters/mina/actions/ep01-mina-journey.webp', import.meta.url).href,
  'mina-road-right.webp': new URL('../../assets/images/characters/mina/actions/ep01-mina-road-right.webp', import.meta.url).href,
  'mina-standing.webp': minaArmoredStanding,
  'east-farm-day.webp': new URL('../../assets/images/backgrounds/berna/east-farm-day.webp', import.meta.url).href,
  'east-farm-evening.webp': new URL('../../assets/images/backgrounds/berna/east-farm-evening.webp', import.meta.url).href,
  'sunlit-conversation.png': new URL('../../assets/images/event-cg/ep01/s05/lilia-mina-sunlit-conversation.png', import.meta.url).href,
  'tracks.webp': new URL('../../assets/images/props/field/ep01-tracks.webp', import.meta.url).href,
};
const audio=import.meta.glob('../../assets/audio/dialogue/ep01/*.wav',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const image=(name:string)=>images[name];
const shot=(name:string)=>new URL(`../../assets/video/events/ep01/cinematics/${name}.mp4`,import.meta.url).href;
const titles=['まだ一人の朝','農地の異変','緑の弓使い','初めての共闘','な、なに急に！','ベルナへの帰り道'];
const names:Record<string,string>={lilia:'リリア',mina:'ミーナ',hanna:'ハンナ',resident:'街の住民'};
const cue=(action:Cue['action'],at=0):Cue=>({at,action});
const step=(id:string,x:number,y:number,duration=850)=>cue({type:'move',id,x,y,duration});
const sound=(value:string,at=0)=>cue({type:'sound',value},at);
const act=(id:string,key:string,at=0)=>cue({type:'perform',id,key},at);
const focus=(ids:string[],zoom=1.14)=>cue({type:'cameraFocus',ids,zoom,duration:850});
const look=(id:string,target:string)=>cue({type:'lookAt',id,target});
const leave=(id:string)=>cue({type:'exit',id,x:110,y:78,duration:1200});
const camera=(x:number,y:number,zoom:number,duration:number)=>cue({type:'camera',x,y,zoom,duration});
const arrive=(id:string,x:number,y:number,at:number)=>cue({type:'enter',id,from:{x,y},x,y,duration:0},at);
const focusAt=(ids:string[],zoom:number,at:number)=>cue({type:'cameraFocus',ids,zoom,duration:720},at);
const poses=['neutral','smile','blush','surprise','serious','worried'];
export function actor(id:string,x:number,y:number,close=false):ActorSpec{
 const npc=id==='hanna'||id==='resident';
 const atlas=id==='hanna'?image('hanna.webp'):npc?resident:image(id+(close?'-emotion.webp':'-journey-hem.webp'));
 const performances:Record<string,Performance>={};
 if(close)poses.forEach((key,frame)=>performances[key]={atlas,frame});
 if(!npc&&!close)performances.ready={atlas,frame:id==='lilia'?2:5};
 return {id,name:names[id],walkFrames:!npc&&!close?{left:[3,4],right:[0,1]}:undefined,standingImage:!npc&&!close?image(id+'-standing.webp'):undefined,x,y,height:close?80:npc?45:52,atlas,facing:id==='lilia'?'right':'left',performances,initialPerformance:close?'neutral':undefined};
}
const actions:Record<string,Cue[]>={
 's01-01':[sound('birds'),camera(46,52,1.045,1500),
  cue({type:'enter',id:'lilia',from:{x:23,y:84},x:37,y:82,duration:1150},1100),
  cue({type:'enter',id:'resident',from:{x:81,y:78},x:64,y:75,duration:980},1100),sound('steps',1200)],
 's01-02':[look('lilia','resident'),step('lilia',54,78),sound('cloth',420)],
 's01-03':[leave('resident'),step('lilia',62,79,1200)],
 's02-01':[sound('birds'),camera(58,49,1.06,1900),arrive('lilia',35,80,1800),arrive('hanna',69,76,1800),focusAt(['lilia','hanna'],1.13,1950)],
 's02-02':[look('lilia','hanna'),focus(['lilia','hanna'],1.17)],
 's02-04':[camera(54,65,1.22,700)],'s02-05':[focus(['lilia'],1.22)],
 's02-07':[leave('hanna')],'s02-08':[step('lilia',43,79,650),act('lilia','inspect',680),camera(49,65,1.28,920)],
 's03-01':[act('lilia','inspect'),camera(42,72,1.32,0),arrive('mina',64,78,550),act('mina','perched',550),
  cue({type:'perform',id:'lilia',key:null},570),cue({type:'camera',x:59,y:46,zoom:1.20,duration:1150},550)],
 's03-05':[cue({type:'perform',id:'mina',key:null}),camera(55,54,1.17,380),sound('landing',1830),
  cue({type:'move',id:'lilia',x:39,y:79,duration:290},1850)],
 's03-06':[look('lilia','mina'),cue({type:'react',id:'lilia',duration:220})],
 's03-09':[look('lilia','mina')],'s03-10':[look('mina','lilia'),focus(['mina'],1.24)],
 's03-11':[focus(['lilia','mina'],1.22)],'s03-12':[cue({type:'lean',id:'mina',amount:2,duration:280})],
 's03-14':[cue({type:'lean',id:'mina',amount:0,duration:260}),step('mina',58,79,620)],
 's04-01':[sound('wind'),act('mina','scout'),camera(64,49,1.20,760),sound('growl',450),cue({type:'bgm',level:.35})],
 's04-02':[look('lilia','mina'),focus(['lilia','mina'],1.22)],
 's04-03':[act('mina','scout'),camera(62,47,1.27,640)],
 's04-04':[step('lilia',47,81,650),act('lilia','ready',670),sound('blade',670),focus(['lilia'],1.26)],
 's04-05':[cue({type:'perform',id:'mina',key:null}),focus(['mina'],1.25)],
 's04-06':[focus(['lilia','mina'],1.22)],
 's04-08':[act('mina','ready'),sound('cloth'),focus(['mina'],1.26)],
 's04-09':[focus(['lilia','mina'],1.23)],
 's04-10':[act('mina','watch',330),sound('bow',420),camera(63,48,1.25,790)],
 's05-01':[sound('birds',300),cue({type:'bgm',level:.22}),focus(['lilia','mina'],1.05)],
 's05-02':[look('lilia','mina'),cue({type:'lean',id:'lilia',amount:1.3,duration:430})],
 's05-03':[look('mina','lilia'),cue({type:'lean',id:'mina',amount:1.7,duration:300})],
 's05-04':[cue({type:'lean',id:'lilia',amount:0,duration:350})],
 's05-05':[cue({type:'lean',id:'mina',amount:0,duration:330})],
 's05-07':[camera(45,51,1.12,900),cue({type:'bgm',level:.32})],
 's05-09':[camera(52,51,1.14,920)],
 's05-11':[act('mina','surprise',220),camera(59,51,1.16,780)],
 's05-12':[act('mina','blush'),cue({type:'layer',id:'sunlit',visible:true},180)],
 's05-13':[cue({type:'layer',id:'sunlit',visible:false}),act('lilia','surprise',180),camera(50,52,1.06,800)],
 's05-14':[cue({type:'perform',id:'lilia',key:null}),cue({type:'lean',id:'mina',amount:-2,duration:450}),cue({type:'bgm',level:.75})],
 's06-01':[sound('wind'),step('lilia',46,82,1800),step('mina',55,80,1800),sound('steps')],
 's06-03':[step('mina',59,79,900),step('lilia',50,81,1000)],
 's06-05':[look('mina','lilia'),focus(['lilia','mina'],1.12)],
 's06-06':[cue({type:'lean',id:'lilia',amount:1.1,duration:350})],
 's06-07':[cue({type:'lean',id:'lilia',amount:0,duration:350})],
 's06-09':[step('mina',65,75,1700),step('lilia',57,77,1800),sound('steps',200)]

};
export type LandingReview='latent'|'vsr'|'wide'|'clearing'|'high-4k'|'high-native'|'previous'|'search-standard-native'|'search-high-native'|'search-high-4k'|'search-synced';
export type ReplyReview='synced'|'standard'|'original';
export type ReturnReview='standard'|'high'|'original'|'previous';
export function episodeOneScene(n:number, landingReview?:LandingReview, replyReview?:ReplyReview, returnVersion:ReturnReview='high'):SpatialScene{
 const actors=n===1?[actor('lilia',23,84),actor('resident',81,78)]:n===2?[actor('lilia',38,82),actor('hanna',83,78)]:[actor('lilia',n===5?27:40,n===5?98:83,n===5),actor('mina',n===5?74:68,n===5?98:81,n===5)];
 const forest=image('forest-acting.webp');
 if(n===2||n===3)actors[0].performances!.inspect={atlas:forest,frame:0};
 if(n===1||n===2)for(const a of actors)a.visible=false;
 if(n===3){actors[0].x=41;actors[0].y=78}
 if(n===5){
  for(const a of actors){a.standingImage=image(a.id+'-conversation.webp');a.initialPerformance=undefined;a.height=96;a.y=a.id==='lilia'?103:101;a.x=a.id==='lilia'?34:65}
 }
 if(n===6){actors[1].x=50;actors[1].facing='right';actors[1].rightStandingImage=image('mina-road-right.webp');for(const a of actors)a.depth=true}
 if(n===4){
  actors[1].x=62;actors[1].y=77;
  actors[1].performances!.scout={atlas:actors[1].atlas,frame:0,facing:'right'};
  actors[1].performances!.watch={atlas:forest,frame:2,facing:'right'};
 }
 if(n===3){actors[1].visible=false;actors[1].performances!.perched={atlas:image('mina-fence.webp'),frame:0}}
 const lines=dialogue[n-1].filter(line=>n!==3||!['s03-02','s03-03','s03-04','s03-08'].includes(line.id));
 const beats:Beat[]=lines.map(line=>{
  const durationMs=(durations as Record<string,number>)[line.id];
  const lead=line.id==='s01-01'?1550:line.id==='s02-01'?2100:line.id==='s04-01'?850:line.id==='s05-01'?980:line.id==='s05-11'?480:line.id==='s05-12'?470:300;
  return {id:line.id,speaker:line.actor,text:line.text,lead,duration:lead+durationMs+750,voice:{src:audio['../../assets/audio/dialogue/ep01/'+line.id+'.wav'],durationMs},actions:actions[line.id]??[]};
 });
 // The approved continuous shot carries across the scene boundary at Mina's call.
 const callAt=4750;
 if(n===2){
  const tracks=beats.find(beat=>beat.id==='s02-08')!;
  Object.assign(tracks,{clip:{src:tracksClip},timedCut:true,duration:callAt});
 }
 if(n===3){
  const previous=landingReview==='previous';
  const landing=previous?shot('mina-fence-to-landing'):landingReview && landingReview!=='search-synced'?shot('landing-'+landingReview+'-review'):landingClip;
  const start=previous?4.25:0;
  Object.assign(beats[0],{clip:{src:tracksClip,startAt:callAt/1000},lead:0,timedCut:true,duration:4250});
  Object.assign(beats[1],{clip:{src:landing,startAt:start},lead:1050,timedCut:true,duration:4850});
  beats[2].lead=0;beats[2].clip={src:landing,startAt:start+4.85};
 }
 if(n===5){
  // Boundaries fall in pauses in the approved mix, keeping one video across all three subtitles.
  const reply=replyReview && replyReview!=='original' ? shot('reply-review-'+replyReview) : blushReplyClip;
  for(const [id,start,end,lead,voiceMs] of [
   ['10',0,3550,100,3450],['11',3550,6250,0,2700],['12',6250,11333,0,3050]
  ] as const){
   const beat=beats.find(b=>b.id==='s05-'+id)!;
   beat.clip={src:reply,startAt:start/1000};beat.lead=lead;beat.timedCut=true;beat.duration=end-start;
   beat.voice={src:new URL(`../../assets/audio/dialogue/ep01/s05/s05-${id}-voice.wav`,import.meta.url).href,durationMs:voiceMs};
  }
 }
 const conversationShots:Record<string,[string,number]>={'s05-13':['conversation',1350],'s06-05':['look-back',950]};
 for(const beat of beats){
  const entry=conversationShots[beat.id];if(!entry)continue;
  beat.clip={src:shot(entry[0])};beat.lead=entry[1];beat.duration=Math.max(6000,beat.lead+(beat.voice?.durationMs??0)+350);
 }
 if(returnVersion!=='original'){
  for(const [name,lines] of Object.entries(returnReview)){
   for(const line of lines){
    const beat=beats.find(b=>b.id===line.id);
    if(!beat)continue;
    const version=returnVersion==='previous'?'high':returnVersion;
    const clip=name==='answer' && returnVersion!=='previous'?'answer-field':name;
    beat.clip={src:shot('return-'+clip+'-'+version),startAt:line.start/24};
    beat.lead=line.lead;
    beat.duration=line.frames*1000/24;
    beat.timedCut=true;
   }
  }
 }
 if(n===4)beats.push({id:'forest-threshold',text:'',duration:1300,timedCut:true,actions:[
  act('lilia','ready'),act('mina','watch'),sound('growl'),cue({type:'bgm',level:.2}),
  cue({type:'fade',opacity:1,duration:520},720)
 ]});
 if(n===6){
  // The adopted ending opens with both travelers already walking home.
  const newEnding=returnVersion==='high'||returnVersion==='standard';
  const src=newEnding?shot('return-home-'+returnVersion):shot('homeward');
  const startAt=returnVersion==='previous'?4.75:0;
  const duration=newEnding?13500:15000-startAt*1000;
  beats.push({id:'walk-home',text:'',clip:{src,startAt},timedCut:true,duration,actions:[camera(57,48,1,1900),step('lilia',67,59,2900),step('mina',73,57,2900),sound('steps'),cue({type:'fade',opacity:1,duration:930},duration-930)]});
 }
 return {soundFiles:import.meta.glob('../../assets/audio/sfx/ep01/*.wav',{eager:true,query:'?url',import:'default'}) as Record<string,string>,title:'第'+['一','二','三','四','五','六'][n-1]+'場　'+titles[n-1],background:n===1?asset('bg-street.webp'):n===6?image('east-farm-evening.webp'):image('east-farm-day.webp'),music:n>=5?evening:n<=2?morning:undefined,musicMood:n===4?'tense':'warm',actors,beats,uiSound:true,
 props:n===2||n===3?[{id:'tracks',src:image('tracks.webp'),x:48,y:78,height:10,depth:40},{id:'fence',src:fence,x:69,y:83,height:29,depth:57}]:undefined,
 layers:n===5?[{id:'sunlit',src:image('sunlit-conversation.png')}]:undefined};
}
import {postRoadScene} from './post-road';
import {flagOverride,normalizeRouteFlags} from './routeFlags';
import {preRoadScene} from './pre-road';

export function startEpisode(resume:boolean, previewStart?:1|2|3|5|8|11|12, previewLine=0, landingReview?:LandingReview, replyReview?:ReplyReview, returnVersion?:ReturnReview, fromBattle=false){
 const s:Progress=previewStart?{...initial(),scene:previewStart,line:previewLine}:resume?(load()??initial()):initial();
 if(fromBattle)Object.assign(s,{scene:7,line:0,minaMet:true,minaTemporaryAlly:true});
 if(!previewStart && !resume && !new URLSearchParams(location.search).has('battle')){s.rules=firstChapterStartRules();s.preRoadVersion=1}
 if(previewStart===1)s.preRoadVersion=1;
 // v1 の台本の途中データは、その場面の冒頭から v2 で始め直す(行番号が v1 と v2 で違うため)
 if(s.scriptVersion!==2){if(s.scene===1&&s.preRoadVersion===1)s.line=0;if(s.scene===5&&s.line>=1000)s.line=1000;s.scriptVersion=2}
 // リリアルートのフラグ。?flags= があれば、保存データの代わりにその値で表示する(確認用。保存データは書き換えない)
 const override=flagOverride(location.search);
 const flags=override??(s.routeFlags=normalizeRouteFlags(s.routeFlags));
 const saveChoice=()=>{if(override)s.routeFlags={...normalizeRouteFlags(s.routeFlags),choice:flags.choice};if(!previewStart)store(s)};
 const privateRoom=new URLSearchParams(location.search).get('private')==='1';
 if(!previewStart)store(s);
 const title=document.querySelector<HTMLElement>('#chapter-title')!;title.hidden=true;
 function run(){
  if(s.episode01Completed){title.hidden=false;document.querySelector('#episode-clear')!.removeAttribute('hidden');return}
  if(s.townVisits){void visitTown();return}
  if(s.scene===7){location.href=(usesLab(s.rules)?'./campaign-battle.html':'./stage01.html')+'?story=ep01'+(new URLSearchParams(location.search).get('battle')==='old'?'&battle=old':'');return}
  const n=s.scene;
  const road=n===1 && s.preRoadVersion===1;
  // Reserve a separate line range so older saves keep their original scene indexes.
  const post=n===5 && (s.line>=1000 || (!previewStart && s.line===0));
  const staged=post?postRoadScene(flags):road?preRoadScene(flags):n>=8?innScene(n-7,actor):episodeOneScene(n,landingReview,replyReview,returnVersion);
  // Stored lines refer to the original script even when its opening is condensed into two shots.
  const originalIndex=(i:number)=>post?1000+i:n===3?dialogue[2].findIndex(line=>line.id===staged.beats[i].id):i;
  const startBeat=post?staged.beats.findIndex((_,i)=>originalIndex(i)===s.line):n===3?staged.beats.findIndex((_,i)=>originalIndex(i)>=s.line):s.line;
  const previousNumber=n===8?6:n-1;
  const hasPrevious=n!==1&&n!==5&&n!==previewStart;
  const player=new SpatialPlayer(staged,{readingLabel:road?'第一話　戦闘前':post?'第一話　戦闘後':'第一話',previousScene:hasPrevious?()=>{
   if(n===10 && !previewStart){s.scene=5;s.line=999+postRoadScene(flags).beats.length;run();return}
   const previous=previousNumber>=8?innScene(previousNumber-7,actor):episodeOneScene(previousNumber,landingReview,replyReview,returnVersion);
   const last=previous.beats.map(beat=>!!beat.text).lastIndexOf(true);
   s.scene=previousNumber;s.line=previousNumber===3?dialogue[2].findIndex(line=>line.id===previous.beats[last].id):Math.max(0,last);
   run();
  }:undefined,startBeat:Math.max(0,startBeat),onBeat:i=>{s.line=originalIndex(i);if(road && i>=21)s.minaMet=true;if(n===3&&s.line>=9)s.minaMet=true;if(n===5&&i>=(post?32:9))s.minaTrustEstablished=true;if(!previewStart)store(s)},onClose:()=>location.assign(returnVersion?'./chapter01.html?preview=return':replyReview?'./chapter01.html?preview=reply-quality':landingReview?'./chapter01.html?preview='+(landingReview.startsWith('search-')?'seeds':(landingReview.startsWith('high-')||landingReview==='previous')?'high':'landing'):'./chapter01.html'),onContinue:next,onEnd:next});
  if(n===5 && !post){
   const cg=player.root.querySelector<HTMLElement>('[data-layer=sunlit]')!;
   player.root.querySelector('.spatial-world')!.after(cg);
  }
  player.root.classList.toggle('pre-road',road||post);
  player.root.classList.add('episode-one','ep-scene-'+n);player.root.classList.toggle('inn-return',n>=8);player.root.style.setProperty('--basket','url("'+basket+'")');
  player.root.querySelector('.spatial-log h2')!.textContent=staged.title;player.root.querySelector('.spatial-loading')!.textContent='場面を読み込み中…';
 }
 async function visitTown(){
  const play=(place:'dining'|'entrance')=>new Promise<boolean>(resolve=>{
   const player=new SpatialPlayer(returnVisitScene(place),{readingLabel:'第一話　帰宿',onClose:()=>resolve(false),onEnd:()=>resolve(true),onContinue:()=>resolve(true)});
   player.root.classList.add('episode-one','inn-return',place==='dining'?'ep-scene-11':'ep-scene-12');
  });
  await chooseDestination([
   {id:'lilia-light',place:'装備手入れ室（翌朝）',play:()=>playLiliaLight({flags,save:saveChoice})},
   // 私室は台本 v2 の導線に無いので、?private=1 の時だけ行き先に出す
   ...(privateRoom?[{id:'lilia-night-02',place:'リリアの私室',play:playLiliaPrivate}]:[]),
   {id:'honey-parcel',place:'食堂',play:()=>play('dining')},
   {id:'night-door',place:'玄関先',requires:'honey-parcel',play:()=>play('entrance')}
  ],s.townVisits,()=>{if(!previewStart)store(s)});
  if(previewStart){title.hidden=false;return}
  delete s.townVisits;s.line=0;s.episode01Completed=true;s.minaTemporaryAlly=false;s.collaborators=['mina'];
  document.querySelector('#episode-resume')!.setAttribute('hidden','');store(s);run();
 }
 function next(){
  if(s.scene===12&&(!previewStart||new URLSearchParams(location.search).get('preview')==='berna-return')){
   s.townVisits=[];if(!previewStart)store(s);void visitTown();return;
  }
  const previewEnd=previewStart===1?1:previewStart===11?11:previewStart===8||previewStart===12?12:returnVersion?6:previewStart===5?5:3;
  if(previewStart && s.scene===previewEnd){title.hidden=false;return}
  if(s.scene===5 && s.line>=1000){s.townVisits=[];store(s);void visitTown();return}
  if(s.scene===1 && s.preRoadVersion===1)s.scene=4;
  s.line=0;if(s.scene===6){s.scene=8}else if(s.scene===4){s.minaTemporaryAlly=true;s.scene=7}else s.scene++;if(!previewStart)store(s);run()}
 run();
}
