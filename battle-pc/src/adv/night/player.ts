import '../style.css';
import './dialogue.css';
import cupUrl from '../../../assets/audio/sfx/inn/lilia-night-02/tea-cup-single-tap.wav?url';
import musicUrl from '../../../assets/audio/music/inn/lilia-night-02/lamp-after-rain-hushed.mp3?url';
import previewUrl from './spatial-preview.html?url';
import liliaStanding from '../../../assets/images/characters/lilia/standing/lilia-private-room-standing.webp?url';
import {displayText} from '../data';
import cuts from './lilia-night-02.json';

const files = import.meta.glob('../../../assets/{audio/dialogue,images/events,video/events}/lilia-night-02/*', {eager:true, query:'?url', import:'default'}) as Record<string,string>;
const urls = new Map(Object.entries(files).map(([path,url])=>[path.split('/').pop()!,url]));

function installToolbarToggle(dialogue: HTMLButtonElement | null) {
 if (!dialogue) return;
 const toolbar = dialogue.parentElement!;
 const button = dialogue.ownerDocument.createElement('button');
 button.type = 'button';
 button.dataset.toolbarToggle = '';
 button.textContent = 'ボタン：入';
 button.setAttribute('aria-pressed','true');
 dialogue.after(button);
 button.onclick = event => {
  event.stopPropagation();
  const hidden = toolbar.toggleAttribute('data-buttons-hidden');
  button.textContent = hidden ? 'ボタン：切' : 'ボタン：入';
  button.setAttribute('aria-pressed',String(!hidden));
 };
 button.onkeydown = event => {
  if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
 };
}

export function playNightScene(fromTown=false):Promise<boolean>{
 if(!new URLSearchParams(location.search).has('textOnly')){
  return new Promise(resolve=>{
   const frame=document.createElement('iframe');
   frame.title='銀の肩書きを脱ぐ夜';
   frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;z-index:10000';
   frame.allow='autoplay';
   const url=new URL(previewUrl,location.href);
   url.searchParams.set('movie',new URL(urls.get('lilia-night-movie01.mp4')!,location.href).href);
   url.searchParams.set('loopMovie',new URL(urls.get('lilia-night-movie01-loop.mp4')!,location.href).href);
   url.searchParams.set('music',new URL(musicUrl,location.href).href);
   url.searchParams.set('cup',new URL(cupUrl,location.href).href);
   frame.src=url.href;
   frame.onload=()=>{
    if(fromTown){
     const doc=frame.contentDocument;
     const end=doc?.querySelector<HTMLElement>('.spatial-end');
     const back=end?.querySelector('button[data-spatial=continue]');
     if(back)back.textContent='行き先選択へ戻る';
     const close=end?.querySelector<HTMLButtonElement>('button[data-spatial=end-close]');
     if(close)close.hidden=true;
     const log=doc?.querySelector('.spatial-log');
     if(doc&&log){
      const leave=doc.createElement('button');
      leave.textContent='イベントを中断して戻る';
      leave.onclick=()=>{frame.remove();resolve(false)};
      log.append(leave);
     }
    }
    frame.contentWindow?.addEventListener('night-preview-end',event=>{
     frame.remove();
     resolve((event as CustomEvent<boolean>).detail);
    },{once:true});
    frame.contentWindow?.focus();
   };
   document.body.append(frame);
  });
 }
 return new Promise(resolve=>{
  const root=document.createElement('section');
  root.className='adv-root night-scene'; root.tabIndex=-1;
  root.setAttribute('aria-label','銀の肩書きを脱ぐ夜');
  root.innerHTML=`<div class="adv-frame"><img class="adv-background" alt=""><img class="night-portrait" alt="私服姿のリリアのポートレート" hidden style="position:absolute;left:55%;top:4%;height:285%;width:auto;max-width:none;object-fit:contain;transform:translateX(-50%);pointer-events:none;z-index:-2"><video playsinline hidden style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:black"></video><section id="night-dialogue" class="adv-dialogue"><div class="adv-speaker"></div><button class="adv-next"><span class="adv-text"></span><span class="adv-chevron">◆</span></button></section><nav class="adv-toolbar"><button data-dialogue aria-controls="night-dialogue" aria-pressed="true">セリフ表示：入</button><button data-auto>オート：切</button><button data-log>履歴</button><button data-sound>音：入</button><button data-return>選択へ戻る</button></nav><section class="adv-log" role="dialog" aria-label="バックログ" hidden><header><h2>旅の記録</h2><button>閉じる</button></header><div class="adv-log-entries"></div></section></div>`;
  installToolbarToggle(root.querySelector<HTMLButtonElement>('.adv-toolbar [data-dialogue]'));
  document.body.append(root); root.focus();
  const get=<T extends HTMLElement>(s:string)=>root.querySelector<T>(s)!;
  const picture=get<HTMLImageElement>('img'), movie=get<HTMLVideoElement>('video'), voice=new Audio(), box=get('.adv-dialogue'), log=get('.adv-log'), text=get('.adv-text');
  const portrait=get<HTMLImageElement>('.night-portrait');
  portrait.src=liliaStanding;
  let name='従者';try{name=localStorage.getItem('ginka.playerName')?.trim()||name}catch{}
  let index=0,elapsed=0,last=performance.now(),raf=0,auto=false,muted=false,spoken=false,playingMovie=false,closed=false,finishing=false;
  let dialogueVisible=true;
  const cup=new Audio(cupUrl);
  cup.volume=0.65;
  const music=new Audio(musicUrl);
  music.loop=true;
  music.volume=0.16;
  const resumeMusic=()=>{
   if(!closed&&!paused()&&music.paused)void music.play().catch(()=>{});
  };
  root.addEventListener('click',resumeMusic);
  const history:string[]=[];
  const trail:{index:number;beforeLine:number}[]=[];
  const previous=document.createElement('button');
  if(document.body.hasAttribute('data-night-test')){
   previous.textContent='前のセリフ';
   get('.adv-toolbar').prepend(previous);
  }
  let beforeLine=0;
  function advance(to:number){
   if(previous.isConnected)trail.push({index,beforeLine});
   index=to;
   show();
  }
  previous.onclick=()=>{
   if(finishing||paused())return;
   const lastCut=trail.pop();
   if(!lastCut)return;
   auto=false;
   get('[data-auto]').textContent='オート：切';
   history.length=lastCut.beforeLine;
   index=lastCut.index;
   show();
   root.focus();
  };
  const paused=()=>!log.hidden||document.hidden;
  function close(done:boolean){
   if(closed)return;closed=true;cancelAnimationFrame(raf);cup.pause();voice.pause();movie.pause();music.pause();music.removeAttribute('src');music.load();
   document.removeEventListener('visibilitychange',syncPause);root.remove();resolve(done);
  }
  function show(){
   cup.pause();
   voice.pause();voice.removeAttribute('src');voice.load();movie.onended=null;movie.onerror=null;movie.pause();movie.hidden=true;movie.controls=false;playingMovie=false;
   if(index>=cuts.length){finishing=true;root.style.transition='opacity .35s';root.style.opacity='0';window.setTimeout(()=>close(true),350);return}
   const cut=cuts[index];
   previous.disabled=trail.length===0;
   beforeLine=history.length;
   let artIndex=index;
   while(artIndex>0&&!cuts[artIndex].image)artIndex--;
   const art=cuts[artIndex].image!;
   root.dataset.art=art;
   portrait.hidden=Number(cuts[artIndex].id)>=110 || art!=='lilia-room-night.webp';
   root.dataset.cut=cut.id;elapsed=0;last=performance.now();spoken=false;box.hidden=true;
   if(cut.id==='200'&&!muted){cup.currentTime=0;void cup.play().catch(()=>{})}
   function still(){
    if(cut.image||picture.getAttribute('src')!==urls.get(art)){picture.src=urls.get(art)!;picture.style.filter=Number(cut.id)>=1120?'brightness(.52)':'';picture.animate([{opacity:0},{opacity:1}],{duration:350})}
    if(cut.voice)voice.src=urls.get(cut.voice)!;
   }
   if(cut.movie && movie.canPlayType('video/mp4') && !new URLSearchParams(location.search).has('textOnly')){
    playingMovie=true;movie.hidden=false;movie.src=urls.get(cut.movie)!;movie.muted=muted;
    movie.loop=false;
    movie.onended=()=>{
     movie.muted=true;
     movie.loop=true;
     movie.currentTime=0;
     if(!paused())void movie.play().catch(()=>{movie.controls=true});
    };
    root.focus();
    movie.onerror=()=>{playingMovie=false;movie.hidden=true;still()};
    void movie.play().catch(()=>{if(playingMovie)movie.controls=true});
   }else still();
  }
  function reveal(){
   const c=cuts[index];spoken=true;box.hidden=!dialogueVisible;text.textContent=displayText(c.line,name);
   const speaker=c.speaker==='なし'?'':c.speaker==='従者'?name:c.speaker;
   const liliaSide=root.dataset.art==='lilia-night-tea.png'?'left':'right';
   const otherSide=liliaSide==='right'?'left':'right';
   box.dataset.side=!speaker||Number(c.id)>=680?'center':c.speaker==='リリア'?liliaSide:otherSide;
   box.dataset.long=String((text.textContent?.length??0)>38);
   get('.adv-speaker').textContent=speaker;history.push((speaker?speaker+'　':'')+text.textContent);
   if(c.voice){voice.muted=muted;void voice.play().catch(()=>{})}
  }
  function next(){if(finishing||paused()||playingMovie)return;if(!spoken){reveal();return}advance(index+1)}
  function tick(now:number){
   if(closed)return;if(!paused()&&!finishing&&!playingMovie){
    elapsed+=Math.min(now-last,150);const c=cuts[index];const lead=c.lead??0;
    if(!spoken&&elapsed>=lead)reveal();
    if(auto&&spoken&&elapsed>=lead+Math.max(1500,c.line.length*85)&&(!c.voice||voice.ended||voice.paused))next();
   }last=now;raf=requestAnimationFrame(tick);
  }
  function syncPause(){
   last=performance.now();if(paused()){voice.pause();movie.pause();music.pause()}else if(!finishing){
    resumeMusic();
    if(playingMovie)void movie.play().catch(()=>{movie.controls=true});
    else if(spoken&&cuts[index].voice&&!voice.ended)void voice.play().catch(()=>{});
   }
  }
  const leaveMovie=()=>{if(playingMovie&&!paused())advance(cuts.findIndex(c=>c.id==='1040'))};
  movie.onclick=leaveMovie;
  get('.adv-next').onclick=next;
  const dialogueButton=get<HTMLButtonElement>('[data-dialogue]');
  dialogueButton.onclick=()=>{
   dialogueVisible=!dialogueVisible;
   box.hidden=!dialogueVisible||!spoken||playingMovie;
   dialogueButton.textContent=dialogueVisible?'セリフ表示：入':'セリフ表示：切';
   dialogueButton.setAttribute('aria-pressed',String(dialogueVisible));
  };
  get('[data-auto]').onclick=()=>{auto=!auto;get('[data-auto]').textContent=auto?'オート：入':'オート：切'};
  get('[data-sound]').onclick=()=>{muted=!muted;cup.muted=music.muted=voice.muted=muted;movie.muted=muted||movie.loop;get('[data-sound]').textContent=muted?'音：切':'音：入'};
  get('[data-return]').onclick=()=>close(false);
  get('[data-log]').onclick=()=>{log.hidden=false;const entries=get('.adv-log-entries');entries.replaceChildren(...history.map(line=>{const p=document.createElement('p');p.textContent=line;return p}));syncPause();get('.adv-log button').focus()};
  get('.adv-log button').onclick=()=>{log.hidden=true;syncPause();root.focus()};
  root.onkeydown=e=>{
   if(playingMovie&&!paused()&&!(e.target instanceof HTMLButtonElement)&&!e.repeat&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!['Shift','Tab','Escape','Alt','Control','Meta'].includes(e.key)){
    e.preventDefault();leaveMovie();return;
   }
   if((e.key==='Enter'||e.key===' ')&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();next()}};
  document.addEventListener('visibilitychange',syncPause);show();resumeMusic();raf=requestAnimationFrame(tick);
 });
}
