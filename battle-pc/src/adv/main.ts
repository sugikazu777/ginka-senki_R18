import './style.css';
import {playFinale} from './player';
import {asset,story,savedProgress} from './data';
const root=document.querySelector<HTMLElement>('#chapter-title')!;
root.style.backgroundImage=`linear-gradient(90deg,rgba(11,23,39,.92),rgba(11,23,39,.05)),url("${asset('bg-street.webp')}")`;
const saved=savedProgress();const name=document.querySelector<HTMLInputElement>('#player-name')!;
try{name.value=localStorage.getItem('ginka.playerName')||''}catch{}
function start(resume=false){const playerName=(resume?saved?.name:name.value)?.trim().slice(0,20)||'従者';try{localStorage.setItem('ginka.playerName',playerName)}catch{}root.hidden=true;playFinale({entry:resume&&saved?saved.id:story.entries.scene1,name:playerName,onComplete:()=>{location.href=`./stage01.html?story=ch01${new URLSearchParams(location.search).has('debug')?'&debug=1':''}`}})}
document.querySelector<HTMLButtonElement>('#begin')!.onclick=()=>start();const cont=document.querySelector<HTMLButtonElement>('#continue')!;cont.disabled=!saved;cont.onclick=()=>start(true);
if(new URLSearchParams(location.search).get('entry')==='inn')start();

const cinemaButton=document.querySelector<HTMLButtonElement>('#cinema-begin')!;
cinemaButton.onclick=async()=>{cinemaButton.disabled=true;try{const {playBreakfast}=await import('./cinema');root.hidden=true;playBreakfast({onClose:()=>{root.hidden=false},onContinue:()=>{playFinale({entry:'ch01-choice',name:name.value.trim()||'従者',onComplete:()=>{location.href='./stage01.html?story=ch01'}})}})}finally{cinemaButton.disabled=false}};

const spatialButton=document.querySelector<HTMLButtonElement>('#spatial-begin')!;
spatialButton.onclick=async()=>{spatialButton.disabled=true;try{const [{SpatialPlayer},{breakfastSpatial}]=await Promise.all([import('./spatial/player'),import('./spatial/breakfast')]);root.hidden=true;new SpatialPlayer(breakfastSpatial,{readingLabel:'第一章　朝の食卓',onClose:()=>{root.hidden=false;spatialButton.focus()},onContinue:()=>{playFinale({entry:'ch01-choice',name:name.value.trim()||'従者',onComplete:()=>{location.href='./stage01.html?story=ch01'}})}})}finally{spatialButton.disabled=false}};
const spatialV3Button=document.querySelector<HTMLButtonElement>('#spatial-v3-begin')!;
spatialV3Button.onclick=async()=>{spatialV3Button.disabled=true;try{const [{SpatialPlayer},{breakfastV3}]=await Promise.all([import('./spatial/player'),import('./spatial/breakfastV3')]);root.hidden=true;new SpatialPlayer(breakfastV3,{readingLabel:'第一章　朝の食卓',onClose:()=>{root.hidden=false;spatialV3Button.focus()},onContinue:()=>{playFinale({entry:'ch01-choice',name:name.value.trim()||'従者',onComplete:()=>{location.href='./stage01.html?story=ch01'}})}})}finally{spatialV3Button.disabled=false}};

const spatialV4Button=document.querySelector<HTMLButtonElement>('#spatial-v4-begin')!;
spatialV4Button.onclick=async()=>{spatialV4Button.disabled=true;try{const [{SpatialPlayer},{breakfastV4}]=await Promise.all([import('./spatial/player'),import('./spatial/breakfastV4')]);root.hidden=true;new SpatialPlayer(breakfastV4,{readingLabel:'第一章　朝の食卓',onClose:()=>{root.hidden=false;spatialV4Button.focus()},onContinue:()=>{playFinale({entry:'ch01-choice',name:name.value.trim()||'従者',onComplete:()=>{location.href='./stage01.html?story=ch01'}})}})}finally{spatialV4Button.disabled=false}};

const dinnerButton=document.querySelector<HTMLButtonElement>('#dinner-begin')!;
dinnerButton.onclick=async()=>{dinnerButton.disabled=true;try{const [{SpatialPlayer},{dinnerScene}]=await Promise.all([import('./spatial/player'),new URLSearchParams(location.search).get('dinner')==='v1'?import('./spatial/dinnerV1'):new URLSearchParams(location.search).get('dinner')==='v2'?import('./spatial/dinnerV2'):import('./spatial/dinner')]);root.hidden=true;const done=()=>{root.hidden=false;dinnerButton.focus()};new SpatialPlayer({...dinnerScene,ending:{...dinnerScene.ending!,continueLabel:'行き先を選ぶ',closeLabel:'タイトルへ'}},{onClose:done,onContinue:async()=>{try{const {afterDinnerMenu}=await import('./postBattle');await afterDinnerMenu()}finally{done()}}})}finally{dinnerButton.disabled=false}};

import {load as episodeProgress,otherReplayInProgress,endOtherReplay} from '../ep01/progress';
const letterVoice=document.querySelector<HTMLInputElement>('#inn-letter-voice')!;
letterVoice.checked=localStorage.getItem('ginka.ep01.letterVoice')!=='off';
letterVoice.onchange=()=>localStorage.setItem('ginka.ep01.letterVoice',letterVoice.checked?'on':'off');
async function openEpisode(resume:boolean, fromBattle=false){
 // 再プレイは同時に1つ。別の話の再プレイが途中なら、了承を得た時だけ、それを終えて始める
 if(!resume){const other=otherReplayInProgress();if(other){if(!window.confirm(other+'の再プレイが途中です。\nその再プレイを終了して、第1話をはじめから遊びますか？\n(クリアの記録と成長はそのまま残ります)'))return;endOtherReplay()}}
 localStorage.setItem('ginka.playerName',name.value.trim().slice(0,20)||'従者');
 const {startEpisode}=await import('../ep01/story');startEpisode(resume,undefined,0,undefined,undefined,undefined,fromBattle);
}
document.querySelector<HTMLButtonElement>('#episode-begin')!.onclick=()=>void openEpisode(false);
document.querySelector<HTMLButtonElement>('#episode-battle')!.onclick=()=>{
 if(episodeProgress()&&!confirm('第1話の戦闘の最初から試遊しますか？'))return;
 void openEpisode(false,true);
};
const episodeResume=document.querySelector<HTMLButtonElement>('#episode-resume')!;
episodeResume.hidden=!episodeProgress()||!!episodeProgress()?.episode01Completed;
episodeResume.onclick=()=>void openEpisode(true);
if(episodeProgress()?.episode01Completed)document.querySelector('#episode-clear')!.removeAttribute('hidden');
if(new URLSearchParams(location.search).get('resume')==='ep01'&&episodeProgress())void openEpisode(true);

const preview=new URLSearchParams(location.search).get('preview');
if(preview==='lilia-light'||preview==='lilia-private'){
 const night=preview==='lilia-private';
 const launch=document.querySelector<HTMLButtonElement>('#episode-begin')!;
 root.querySelector('h2')!.textContent=night?'第1話　リリアの私室':'第1話　リリアライト';
 root.querySelector('p')!.textContent=night?'銀の小鹿亭、二階。雨上がりの夜。':'銀の小鹿亭、一階の装備手入れ室。';
 for(const el of Array.from(root.querySelectorAll<HTMLElement>('button,a,#episode-clear,label:has(#inn-letter-voice),.adv-title-copy > small:last-child'))){
  if(el!==launch)el.hidden=true;
 }
 launch.textContent=night?'リリアの私室へ　→':'装備手入れ室へ　→';
 launch.onclick=async()=>{
  launch.disabled=true;
  try{
   const play=night?(await import('../ep01/lilia-private')).playLiliaPrivate:(await import('../ep01/lilia-light')).playLiliaLight;
   localStorage.setItem('ginka.playerName',name.value.trim().slice(0,20)||'従者');
   root.hidden=true;await play();
  }finally{root.hidden=false;launch.disabled=false;launch.focus()}
 };
}
if(preview==='eris-01'){
 const launch=document.querySelector<HTMLButtonElement>('#episode-begin')!;
 root.querySelector('h2')!.textContent='エリス 第一章「ご挨拶」';
 root.querySelector('p')!.textContent='夕暮れのベルナ、銀の小鹿亭。';
 for(const el of Array.from(root.querySelectorAll<HTMLElement>('button,a,label,input,#episode-clear,.adv-title-copy > small:last-child'))){
  if(el!==launch)el.hidden=true;
 }
 launch.textContent='物語を始める　→';
 launch.onclick=async()=>{
  launch.disabled=true;
  try{
   const {playEris}=await import('./eris');
   playEris(()=>{root.hidden=false;launch.focus()});
   root.hidden=true;
  }finally{launch.disabled=false}
 };
}
if(preview==='inn-return'){
 const launch=document.querySelector<HTMLButtonElement>('#episode-begin')!;
 launch.textContent='戦闘後の帰宿から試す　→';
 launch.onclick=async()=>{
  const {startEpisode}=await import('../ep01/story');
  localStorage.setItem('ginka.playerName',name.value.trim().slice(0,20)||'従者');
  startEpisode(false,8);
 };
}
const previewEntries={
 'pre-road':[1,0,'第1話　戦闘前・街道','朝の食堂から、街道でミーナと出会い、戦闘へ向かうまでを再生します。','戦闘前の冒頭から再生'],
 'post-road':[5,1000,'第1話　戦闘後・帰宿','戦闘直後から、宿での夕食、夜の玄関、夜の帳簿までを再生します。','帰宿の冒頭から再生'],
 'post-dinner':[5,1033,'第二場　焦げた付け合わせ','《銀の小鹿亭》の夕食から夜の帳簿までを再生します。','第二場から再生'],
 'post-wagon':[5,1002,'序場　夕暮れの街道','切れた革紐と、背を向けた青年の場面を再生します。','街道の場面から再生'],
 'berna-return':[12,21,'ベルナの夜','ミーナを見送ったあと、小鹿亭で行き先を選べます。','別れの場面から試す'],
 'inn-dinner':[11,0,'二人の夕食','シチューが届く場面から、リリアとミーナの会話を再生します。','夕食の最初から再生'],
 'dinner-bashful':[11,19,'二人の夕食','リリアの返事と、それを聞いたミーナの仕草を再生します。','リリアの返事から再生'],
 'inn-honey':[12,0,'蜂蜜菓子と夜の玄関','リリアとミーナが焼き菓子を分ける場面から再生します。','場面の最初から再生'],
 'mina-farewell':[12,21,'蜂蜜菓子と夜の玄関','リリアに呼ばれたミーナが、別れ際に小さく手を振ります。','「またね」の直前から再生'],
 return:[5,12,'第五場から帰り道へ','リリアの「えっ？」から、二人が夕暮れの街道を歩き去るまで。','High・音声調整版で再生'],
 'reply-quality':[5,9,'第五場　な、なに急に！','リリアの感謝を聞いたミーナの反応を見比べます。','High・口元調整版で再生'],
 seeds:[3,0,'第三場　ミーナの初登場','ミーナの着地と、呼びかけに合わせた口元を確認できます。','High・口元調整版で再生'],
 high:[3,0,'第三場　ミーナの初登場','採用テイクと、Quality Highで生成した同じ演技の原寸・4K版を比較できます。','Quality High・4Kで再生'],
 landing:[3,0,'第三場　ミーナの初登場','柵の上の呼びかけから着地まで。再生する飛び降り映像を選んでください。','21:9・今回のテイクで再生'],
 s02:[2,0,'第二場　農地の異変','ハンナの依頼から、森の入口でのミーナとの出会いへ。','S02から再生'],
 s03:[3,0,'第三場　緑の弓使い','森の入口。頭上の柵から、明るい声がする。','S03を再生'],
 tracks:[2,7,'第二場　リリアが足跡を調べる','リリアが足跡をたどると、頭上の柵から声がする。','足跡を調べる場面から再生'],
 praise:[5,6,'第五場　な、なに急に！','戦闘を終えたリリアが、ミーナに向き直る。','リリアがミーナを褒めるところから再生']
} as const;
if(preview && Object.prototype.hasOwnProperty.call(previewEntries,preview)){
 const [scene,line,heading,description,label]=previewEntries[preview as keyof typeof previewEntries];
 const launch=document.querySelector<HTMLButtonElement>('#episode-begin')!;
 root.querySelector('h2')!.textContent=heading;
 root.querySelector('p')!.textContent=description;
 for(const item of Array.from(root.querySelectorAll<HTMLElement>('button, a, label, input, #episode-clear, .adv-title-copy > small:last-child'))){
  if(item!==launch)item.style.display='none';
 }
 launch.textContent=label+'　→';
 const play=async(method?:import('../ep01/story').LandingReview)=>{const {startEpisode}=await import('../ep01/story');startEpisode(false,scene,line,method)};
 launch.onclick=()=>void play(preview==='seeds'?'search-synced':preview==='high'?'high-4k':preview==='landing'?'clearing':undefined);
 if(preview==='return'){
  const review=async(variant:import('../ep01/story').ReturnReview)=>{const {startEpisode}=await import('../ep01/story');startEpisode(false,scene,line,undefined,undefined,variant)};
  launch.onclick=()=>void review('high');
  let previous=launch;
  for(const [variant,caption] of [['standard','選定したStandard'],['previous','前回のHigh＋終幕短縮案'],['original','採用前の本編']] as const){
   const button=document.createElement('button');button.className=launch.className;button.textContent=caption+'で再生　→';
   button.onclick=()=>void review(variant);previous.after(button);previous=button;
  }
 }
 if(preview==='reply-quality'){
  const reply=async(variant:import('../ep01/story').ReplyReview)=>{const {startEpisode}=await import('../ep01/story');startEpisode(false,scene,line,undefined,variant)};
  launch.onclick=()=>void reply('synced');
  let previous=launch;
  for(const [variant,caption] of [['standard','選定したStandard'],['original','現在の本編']] as const){
   const button=document.createElement('button');button.className=launch.className;button.textContent=caption+'で再生　→';
   button.onclick=()=>void reply(variant);previous.after(button);previous=button;
  }
 }
 if(preview==='landing'||preview==='high'||preview==='seeds'){
  let previous=launch;
  const alternatives=preview==='seeds'?([['search-high-4k','調整前のHigh・4Kで再生'],['search-standard-native','選定したStandardで再生'],['search-high-native','High・拡大前で再生']] as const):preview==='high'?([['high-native','Quality High・生成原寸で再生'],['previous','旧本編テイクで再生']] as const):([['wide','21:9・前回のテイクで再生'],['latent','16:9・生成時2倍で再生'],['vsr','16:9・後処理2倍で再生']] as const);
  for(const [method,label] of alternatives){
   const button=document.createElement('button');button.className=launch.className;button.textContent=label+'　→';
   button.onclick=()=>void play(method);previous.after(button);previous=button;
  }
 }
}

if(preview==='standing-review') void import('./standingReview').then(m=>m.openStandingReview());
