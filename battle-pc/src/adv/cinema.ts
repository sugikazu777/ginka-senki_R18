import './cinema.css';
import {portrait,names} from './data';
import {breakfastShots,breakfastDuration,type Shot} from './cinemaShots';
import {CinemaAudio} from './cinemaAudio';
const room=new URL('../../assets/ch01-cinema-v1/room.png',import.meta.url).href;
const table=new URL('../../assets/ch01-cinema-v1/table.png',import.meta.url).href;
const door=new URL('../../assets/ch01-cinema-v2/inn-morning-entrance.png',import.meta.url).href;
type Options={onClose:()=>void;onContinue:()=>void};
export class BreakfastCinema{
 readonly root=document.createElement('section');private audio=new CinemaAudio();private index=0;private auto=false;private skip=false;private instant=false;private ended=false;private destroyed=false;private logOpen=false;private elapsed=0;private cameraElapsed=0;private textElapsed=0;private last=0;private raf=0;private world?:HTMLElement;private retired=new Set<HTMLElement>();private history:number[]=[];private loaded=false;private reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 private el=<T extends HTMLElement=HTMLElement>(s:string)=>this.root.querySelector<T>(s)!;
 constructor(private options:Options){
  this.root.className='cinema-root';this.root.setAttribute('aria-label','銀の小鹿亭 朝食演出');this.root.innerHTML=`<div class="cinema-loading" role="status">朝の食卓を準備しています…</div><div class="cinema-stage"></div><div class="cinema-vignette"></div><header class="cinema-header"><span>銀花戦記 <i>✧</i></span><div>銀の小鹿亭<small>朝の食卓</small></div><span class="cinema-counter"></span></header><section class="cinema-dialogue"><div class="cinema-speaker"></div><button class="cinema-next" aria-label="会話を進める"><span class="cinema-text"></span><i>◆</i></button></section><section class="cinema-duo" hidden><button class="cinema-duo-next" aria-label="会話を進める"><span class="cinema-duo-card" data-side="left"><b></b><span></span></span><span class="cinema-duo-card" data-side="right"><b></b><span></span></span></button></section><button class="cinema-silent-next" aria-label="次のカットへ" hidden>次へ ◆</button><nav class="cinema-toolbar" aria-label="演出の操作"><span>クリック / SPACEで次へ</span><button data-cine="auto" aria-pressed="false">オート：切</button><button data-cine="instant" aria-pressed="false">全文表示</button><button data-cine="log">履歴</button><button data-cine="skip" aria-pressed="false">スキップ</button><button data-cine="sound" aria-pressed="false">音：入</button><button data-cine="close">タイトルへ</button></nav><div class="cinema-progress"><i></i></div><section class="cinema-log" role="dialog" aria-modal="true" aria-label="朝食の会話履歴" hidden><header><h2>朝の食卓 — 会話履歴</h2><button data-cine="log-close">閉じる</button></header><div></div></section><section class="cinema-end" hidden><small>銀の小鹿亭 · 朝の食卓</small><h2>朝食のあと、それぞれの支度へ。</h2><p>穏やかな朝の余韻を残して。</p><button data-cine="replay">もう一度</button><button data-cine="continue">出発準備へ（本編）</button><button data-cine="end-close">タイトルへ</button></section>`;
  document.body.append(this.root);this.root.tabIndex=-1;this.root.focus();this.audio.start();
  this.el('.cinema-next').onclick=()=>this.advance();this.el('.cinema-duo-next').onclick=()=>this.advance();this.el('.cinema-silent-next').onclick=()=>this.advance();this.el('.cinema-stage').onclick=()=>this.advance();
  this.el('[data-cine=auto]').onclick=()=>{this.auto=!this.auto;this.skip=false;this.controls()};
  this.el('[data-cine=instant]').onclick=()=>{this.instant=!this.instant;this.textElapsed=99999;this.showText();this.controls()};
  this.el('[data-cine=skip]').onclick=()=>{this.skip=!this.skip;this.auto=true;this.controls()};
  this.el('[data-cine=sound]').onclick=()=>{this.audio.toggle();this.controls()};
  this.el('[data-cine=log]').onclick=()=>this.log(true);this.el('[data-cine=log-close]').onclick=()=>this.log(false);
  this.el('[data-cine=replay]').onclick=()=>{this.history=[];this.ended=false;this.auto=false;this.skip=false;this.el('.cinema-end').hidden=true;this.cut(0);this.controls()};
  for(const s of ['close','end-close'])this.el(`[data-cine=${s}]`).onclick=()=>{this.destroy();options.onClose()};
  this.el('[data-cine=continue]').onclick=()=>{this.destroy();options.onContinue()};
  addEventListener('keydown',this.key);document.addEventListener('visibilitychange',this.visibility);
  void this.preload();this.raf=requestAnimationFrame(this.frame);
 }
 private async preload(){
  try{const urls=new Set([room,table,door,...breakfastShots.flatMap(s=>s.cast.map(a=>portrait(a.id,a.expression,'scene1')))]);await Promise.all([...urls].map(src=>new Promise<void>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve();img.onerror=()=>reject(new Error('Image load failed'));img.src=src})));
   if(this.destroyed)return;this.loaded=true;this.el('.cinema-loading').hidden=true;this.cut(0);
  }catch{if(!this.destroyed)this.el('.cinema-loading').textContent='素材の読み込みに失敗しました。タイトルへ戻り、再度お試しください。'}
 }
 private controls(){for(const [name,on,label] of [['auto',this.auto,`オート：${this.auto?'入':'切'}`],['skip',this.skip,'スキップ'],['instant',this.instant,this.instant?'全文：即時':'全文表示'],['sound',this.audio.muted,this.audio.muted?'音：切':'音：入']] as const){const b=this.el(`[data-cine=${name}]`);b.setAttribute('aria-pressed',String(on));b.textContent=label}}
 private visibility=()=>{this.audio.visibility(document.hidden);this.last=0};
 private key=(e:KeyboardEvent)=>{if(e.key==='Escape'){this.log(false);this.auto=false;this.skip=false;this.controls();return}if([' ','Enter','ArrowRight'].includes(e.key)&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();this.advance()}};
 private advance(){if(!this.loaded||this.ended||this.logOpen)return;const text=breakfastShots[this.index].text;if(this.el('.cinema-text').textContent!==text){this.textElapsed=99999;this.showText();return}this.cut(this.index+1)}
 private cut(index:number){
  if(index>=breakfastShots.length){this.ended=true;this.skip=false;this.controls();this.el('.cinema-end').hidden=false;this.el<HTMLButtonElement>('[data-cine=continue]').focus();this.audio.moodTo('quiet');return}
  this.index=index;this.elapsed=0;this.cameraElapsed=0;this.textElapsed=0;const s=breakfastShots[index];this.history.push(index);this.root.dataset.shot=s.id;this.root.dataset.mood=s.mood;this.root.dataset.kind=s.kind;this.root.dataset.dialogue=s.dialogue.mode;this.audio.cancelEffects();
  const next=document.createElement('div');next.className=`cinema-world cinema-shot-${s.kind}`;next.dataset.transition=s.transition;next.style.setProperty('--focus-x',`${s.camera.focusX??50}%`);next.style.setProperty('--focus-y',`${s.camera.focusY??50}%`);next.innerHTML=`<img class="cinema-room cinema-layer" data-depth=".3" src="${s.background==='entrance'?door:room}" alt="${s.background==='entrance'?'銀の小鹿亭の扉':'朝の銀の小鹿亭'}"><div class="cinema-light cinema-layer" data-depth=".65"></div><div class="cinema-cast cinema-layer" data-depth=".8"></div><img class="cinema-table cinema-layer" data-depth="1.2" src="${table}" alt="パンと野菜スープの食卓"><div class="cinema-steam cinema-layer" data-depth="1.4"><i></i><i></i><i></i></div><div class="cinema-dust cinema-layer" data-depth=".5">${Array.from({length:16},(_,i)=>`<i style="left:${(i*37)%100}%;top:${(i*19)%70}%;animation-delay:-${i*.7}s"></i>`).join('')}</div>`;
  for(const a of s.cast){const wrap=document.createElement('div');wrap.className=`cinema-person ${!s.focus||s.focus===a.id?'is-speaking':'is-listening'}`;wrap.dataset.character=a.id;wrap.dataset.expression=a.expression;wrap.style.left=`${a.x}%`;wrap.style.top=`${a.top??7}vh`;wrap.style.setProperty('--actor-height',`${(a.scale??1)*92}vh`);const img=new Image();img.src=portrait(a.id,a.expression,'scene1');img.alt=names[a.id];wrap.append(img);next.querySelector('.cinema-cast')!.append(wrap);if(!this.reduced&&!this.skip){if(a.pose==='enter')wrap.animate([{left:`${a.fromX??a.x+20}%`,opacity:0,scale:.94},{left:`${a.x}%`,opacity:1,scale:1}],{duration:1000,easing:'ease-out'});if(a.pose==='lean')wrap.animate([{translate:'0 4px',rotate:'0deg'},{translate:'-5px 0',rotate:'-1deg'}],{duration:500,fill:'forwards',easing:'ease-out'});if(a.pose==='react')wrap.animate([{translate:'0 0'},{translate:'0 -5px',offset:.4},{translate:'0 0'}],{duration:340})}}
  const stage=this.el('.cinema-stage');for(const retired of this.retired){for(const animation of retired.getAnimations({subtree:true}))animation.cancel();retired.remove()}this.retired.clear();const old=this.world;stage.append(next);this.world=next;
  if(old){this.retired.add(old);const anim=old.animate([{opacity:1},{opacity:0}],{duration:this.reduced||this.skip||s.transition==='cut'?0:450,fill:'forwards'});void anim.finished.then(()=>{old.remove();this.retired.delete(old)}).catch(()=>{});}
  if(!this.reduced&&!this.skip){const frames=s.transition==='wipe'?[{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}]:s.transition==='dark'?[{opacity:0,filter:'brightness(0)'},{opacity:1,filter:'brightness(1)'}]:[{opacity:s.transition==='cut'?1:0},{opacity:1}];next.animate(frames,{duration:s.transition==='dark'?850:450,easing:'ease-out'});if(s.shake)stage.animate([{translate:'0 0'},{translate:'-3px 1px'},{translate:'3px 0'},{translate:'0 0'}],{duration:240});}
  this.el('.cinema-speaker').textContent=s.speaker?names[s.speaker]:'銀の小鹿亭';this.el('.cinema-counter').textContent=`${String(index+1).padStart(2,'0')} / ${String(breakfastShots.length).padStart(2,'0')}`;this.el('.cinema-text').textContent='';this.configureDialogue(s);
  if(!this.reduced&&!this.skip){const el=s.dialogue.mode==='duo'?this.el(`.cinema-duo-card[data-side=${s.dialogue.side}]`):this.el('.cinema-dialogue');const start=s.dialogue.animation==='slide'?`${s.dialogue.side==='right'?12:-12}px 0`:s.dialogue.animation==='fadeUp'?'0 8px':'0 0';el.animate([{opacity:0,translate:start},{opacity:1,translate:'0 0'}],{duration:260})}
  this.audio.moodTo(s.mood);this.audio.duck(s.musicLevel??1);if(!this.skip)this.audio.sfx(s.sfx);this.showText();
  this.root.dispatchEvent(new CustomEvent('ginka:cinema-line',{bubbles:true,detail:{shot:s.id,speaker:s.speaker,text:s.text,duration:s.duration}}));
 }
 private configureDialogue(s:Shot){
  this.el('.cinema-dialogue').hidden=s.dialogue.mode!=='normal';this.el('.cinema-duo').hidden=s.dialogue.mode!=='duo';this.el('.cinema-silent-next').hidden=s.dialogue.mode!=='none';
  if(s.dialogue.mode==='duo'){
   const prior=breakfastShots.find(p=>p.id===s.dialogue.retain);
   for(const side of ['left','right']){const active=side===s.dialogue.side,source=active?s:prior,card=this.el(`.cinema-duo-card[data-side=${side}]`);card.classList.toggle('is-previous',!active);card.querySelector('b')!.textContent=source?.speaker?names[source.speaker]:'';card.querySelector('span')!.textContent=active?'':source?.text||'';}
  }
 }
 private showText(){const s=breakfastShots[this.index],parts=s.text.match(/[^、。！？\n]+[、。！？\n]*/g)||[s.text];const text=this.instant||this.skip?s.text:parts.slice(0,Math.floor(this.textElapsed/140)+1).join('');this.el('.cinema-text').textContent=text;if(s.dialogue.mode==='duo')this.el(`.cinema-duo-card[data-side=${s.dialogue.side}]>span`).textContent=text}
 private frame=(time:number)=>{if(this.destroyed)return;const dt=this.last?Math.min(time-this.last,100):0;this.last=time;
  if(this.loaded&&!this.ended&&!this.logOpen&&!document.hidden){this.cameraElapsed+=dt;this.textElapsed+=dt;this.showText();if(this.auto)this.elapsed+=dt;const s=breakfastShots[this.index],t=Math.min(1,this.cameraElapsed/s.duration),x=s.camera.fromX+(s.camera.toX-s.camera.fromX)*t,z=s.camera.fromZoom+(s.camera.toZoom-s.camera.fromZoom)*t;
   if(this.world&&!this.reduced)for(const layer of Array.from(this.world.querySelectorAll<HTMLElement>('.cinema-layer'))){const d=Number(layer.dataset.depth);layer.style.translate=`${x*d}px ${-t*d*3}px`;layer.style.scale=String(1+(z-1)*d)}
   const total=breakfastShots.slice(0,this.index).reduce((a,s)=>a+s.duration,0)+Math.min(this.elapsed,s.duration);this.el('.cinema-progress i').style.width=`${total/breakfastDuration*100}%`;
   if(this.auto&&this.elapsed>=(this.skip?240:s.duration))this.cut(this.index+1);
  }this.raf=requestAnimationFrame(this.frame);
 };
 private log(open:boolean){if(!this.loaded||this.ended)return;this.logOpen=open;this.el('.cinema-log').hidden=!open;if(open){this.skip=false;this.controls();const list=this.el('.cinema-log>div');list.replaceChildren();for(const index of this.history){const s=breakfastShots[index];if(!s.text)continue;const article=document.createElement('article'),name=document.createElement('b'),text=document.createElement('p');name.textContent=s.speaker?names[s.speaker]:'物語';text.textContent=s.text;article.append(name,text);list.append(article)}list.scrollTop=list.scrollHeight;this.el<HTMLButtonElement>('[data-cine=log-close]').focus()}else {const mode=breakfastShots[this.index].dialogue.mode;this.el<HTMLButtonElement>(mode==='duo'?'.cinema-duo-next':mode==='none'?'.cinema-silent-next':'.cinema-next').focus()}}
 destroy(){if(this.destroyed)return;this.destroyed=true;cancelAnimationFrame(this.raf);removeEventListener('keydown',this.key);document.removeEventListener('visibilitychange',this.visibility);for(const a of this.root.getAnimations({subtree:true}))a.cancel();this.audio.dispose();this.retired.clear();this.root.remove()}
}
