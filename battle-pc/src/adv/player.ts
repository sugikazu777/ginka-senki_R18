import {toolbar,installNavigation} from './navigation';
import {placeBubbles} from './bubbleLayout';
import './style.css';
import {standingHeightRatio} from '../characterHeight';
import {AdvAudio} from './audio';
import {story,nodes,asset,portrait,fieldPortrait,names,titles,locations,displayText,SAVE_KEY,type StoryNode} from './data';
type Log={id:string;name:string;text:string;direction:string};
type Options={entry:string;name:string;arrival?:boolean;onComplete:()=>void};
export class AdvPlayer {
 readonly root=document.createElement('section');private current?:StoryNode;private audio=new AdvAudio();private history:Log[]=[];
 private shown=new Map<string,{expression:string|null;scene:string|null}>();private nextId:string|null;private typing=0;private skipTimer=0;private full='';private autoTimer=0;
 private trail:{id:string;scene:string;bg:string;cast:Map<string,{expression:string|null;scene:string|null}>;history:number}[]=[];
 private remember(n:StoryNode){
  this.trail.push({id:n.id,scene:this.scene,bg:this.bg,cast:new Map(this.shown),history:this.history.length});
  this.el<HTMLButtonElement>('[data-action=back]').disabled=this.trail.length<2;
 }
 private back(){
  if(this.ended||this.trail.length<2)return;
  this.stopSkip();this.finishTyping();this.trail.pop();const target=this.trail.pop()!;
  this.shown=new Map(target.cast);this.scene=target.scene;this.bg='';
  this.el('.adv-scene').textContent=titles[target.scene];this.el('.adv-scene-title').textContent=titles[target.scene];
  if(target.bg){this.bg=target.bg;this.el<HTMLImageElement>('.adv-background').src=asset(`bg-${target.bg}.webp`);this.el('.adv-location').textContent=locations[target.bg]}
  this.history.length=target.history;this.nextId=target.id;this.drawCast();this.read();
 }
 private ended=false;private scene='';private bg='';
 private el=<T extends HTMLElement=HTMLElement>(selector:string)=>this.root.querySelector<T>(selector)!;
 constructor(private options:Options){
  this.root.tabIndex=-1;this.nextId=options.entry;this.root.className='adv-root story-bubbles';this.root.setAttribute('aria-label','第1章の物語');this.root.innerHTML=`<div class="adv-frame"><img class="adv-background" alt=""><div class="adv-shade"></div><header class="adv-header"><span class="adv-brand">銀花戦記 <i>✥</i></span><div><small class="adv-scene"></small><span class="adv-location"></span></div><span class="adv-chapter">CHAPTER 01</span></header><div class="adv-cast" aria-hidden="true"></div><div class="adv-scene-title"></div><div class="story-prior" hidden><b></b><span></span></div><section class="adv-dialogue story-current"><div class="adv-speaker"></div><button class="adv-next" aria-label="会話を進める"><span class="adv-text"></span><span class="adv-chevron">◆</span></button></section><div class="adv-choices" hidden></div><nav class="adv-toolbar" aria-label="物語の操作">${toolbar('action')}</nav><section class="adv-log" role="dialog" aria-label="バックログ" hidden><header><h2>旅の記録</h2><button data-action="close-log">閉じる</button></header><div class="adv-log-entries"></div></section><div class="adv-flash"></div></div>`;
  document.body.append(this.root);this.audio.unlock();
  this.el('[data-action="log"]').onclick=()=>this.showLog();this.el('[data-action="close-log"]').onclick=()=>this.closeLog();
  this.el('[data-action=back]').onclick=()=>this.back();
  this.el('[data-action=auto]').onclick=()=>{
   const enable=!this.autoTimer;this.stopSkip();
   if(enable&&this.current?.kind!=='choice'){
    this.el('[data-action=auto]').textContent='オート：入';this.el('[data-action=auto]').setAttribute('aria-pressed','true');
    this.autoTimer=window.setInterval(()=>{if(!this.typing)this.advance()},2800);
   }
  };
  this.el('[data-action="sound"]').onclick=()=>{const muted=this.audio.toggle();this.el('[data-action="sound"]').textContent=muted?'音：切':'音：入';this.el('[data-action="sound"]').setAttribute('aria-pressed',String(muted))};
  this.el('[data-action="skip"]').onclick=()=>{if(this.skipTimer)this.stopSkip();else if(this.current?.kind!=='choice'){this.stopSkip();this.el('[data-action="skip"]').setAttribute('aria-pressed','true');this.skipTimer=window.setInterval(()=>{this.finishTyping();this.advance()},180)}};
  installNavigation(this.root,()=>{this.finishTyping();this.advance()},()=>this.el('.adv-log').hidden?this.back():this.closeLog(),()=>this.stopSkip());
  addEventListener('resize',this.layout);addEventListener('keydown',this.key);this.read();
 }
 private layout=()=>{
  const panel=this.el('.adv-dialogue');
  if(panel.hidden||!this.full)return;
  const text=this.el('.adv-text'),partial=text.textContent;
  panel.style.width=this.full.length>75?'min(480px,85%)':'';
  text.textContent=this.full;panel.style.height='auto';panel.style.height=panel.offsetHeight+'px';
  const subjects=Array.from(this.root.querySelectorAll<HTMLElement>('.adv-actor')).map(a=>({id:a.dataset.character!,rect:a.getBoundingClientRect()}));
  placeBubbles(this.el('.adv-frame'),panel,this.el('.story-prior'),subjects);
  text.textContent=partial;
 };
 private key=(e:KeyboardEvent)=>{if(e.key==='Escape'){this.closeLog();this.stopSkip();return}if([' ','Enter'].includes(e.key)&&!(e.target instanceof HTMLButtonElement)&&!(e.target instanceof HTMLInputElement)){e.preventDefault();this.advance()}};
 private finishTyping(){clearInterval(this.typing);this.typing=0;this.el('.adv-text').textContent=this.full}
 private stopSkip(){clearInterval(this.autoTimer);this.autoTimer=0;this.el('[data-action=auto]').textContent="オート：切";this.el('[data-action=auto]').setAttribute("aria-pressed","false");clearInterval(this.skipTimer);this.skipTimer=0;this.el('[data-action="skip"]').setAttribute('aria-pressed','false')}
 advance(){if(this.ended||!this.el('.adv-log').hidden||this.current?.kind==='choice')return;this.audio.unlock();if(this.typing){this.finishTyping();return}this.read()}
 private read(){
  while(!this.ended){
   if(!this.nextId||this.nextId==='battle'){this.complete(this.nextId==='battle');return}
   const n=nodes.get(this.nextId);if(!n)throw new Error(`Missing story node ${this.nextId}`);this.nextId=n.next;this.current=n;this.root.dataset.node=n.id;this.root.dataset.scene=n.scene||'';
   if(n.scene&&n.scene!==this.scene){this.scene=n.scene;this.shown.clear();
    if(n.id===this.options.entry&&n.kind!=='scene')for(const id of story.sections[n.scene as keyof typeof story.sections]){if(id===n.id)break;const prior=nodes.get(id)!;if(prior.kind==='speaker'&&prior.speaker&&portrait(prior.speaker,prior.expression,prior.scene)){this.shown.set(prior.speaker,{expression:prior.expression,scene:prior.scene});if(this.shown.size>3)this.shown.delete(this.shown.keys().next().value!)}if(prior.raw.includes('セリアはリリアの返答を待たず'))this.shown.delete('celia');if(prior.raw.startsWith('セリアは街道側'))for(const actor of ['celia','serena','elis'])this.shown.delete(actor)}
    this.drawCast();this.el('.adv-scene').textContent=titles[n.scene];this.el('.adv-scene-title').textContent=titles[n.scene];this.animate('.adv-scene-title','adv-title-reveal')}
   if(n.bg&&n.bg!==this.bg){this.bg=n.bg;const bg=this.el<HTMLImageElement>('.adv-background');bg.src=asset(`bg-${n.bg}.webp`);bg.alt=locations[n.bg];this.el('.adv-location').textContent=locations[n.bg];this.animate('.adv-background','adv-fade')}
   this.audio.music(n.bgm);this.audio.se(n.effect==='flash'||n.kind==='transition'?null:n.se);
   // The terminal transition owns the single flash/SE so skip cannot stack it.
   if(n.kind==='speaker'&&n.speaker&&portrait(n.speaker,n.expression,n.scene)){
    this.shown.set(n.speaker,{expression:n.expression,scene:n.scene});if(this.shown.size>3)this.shown.delete(this.shown.keys().next().value!);this.drawCast(n.speaker,n.effect||'enter');
   }
   // Departure is a story event, not inferred from screen coordinates.
   if(n.kind==='direction'&&n.raw.includes('セリアはリリアの返答を待たず')){this.shown.delete('celia');this.drawCast()}
   if(n.kind==='narration'&&n.raw.startsWith('セリアは街道側')){for(const id of ['celia','serena','elis'])this.shown.delete(id);this.drawCast()}
   if(n.kind==='transition')continue;
   if(n.kind==='choice'){
    this.remember(n);    this.stopSkip();this.finishTyping();this.el('.adv-dialogue').hidden=true;this.el('.story-prior').hidden=true;const box=this.el('.adv-choices');box.replaceChildren();box.hidden=false;
    const heading=document.createElement('h2');heading.textContent=n.text;box.append(heading);
    for(const choice of n.choice||[]){const b=document.createElement('button');b.textContent=choice.text;b.onclick=()=>{this.nextId=choice.next;box.hidden=true;this.read()};box.append(b)}this.save(n);return;
   }
   if(n.kind==='dialogue'||n.kind==='narration'){
    this.remember(n);
    const last=this.history[this.history.length-1],priorNode=last&&nodes.get(last.id),prior=this.el('.story-prior');
    const retain=last&&priorNode?.kind==='dialogue'&&priorNode.scene===n.scene&&!this.el('.adv-dialogue').hidden;
    prior.hidden=!retain;
    if(retain){prior.dataset.speaker=priorNode.speaker??'';this.el('.story-prior b').textContent=last.name+' · ひとつ前';this.el('.story-prior span').textContent=last.text}
    this.el('.adv-dialogue').dataset.speaker=n.kind==='dialogue'?n.speaker??'':'';
    this.el('.adv-dialogue').hidden=false;this.el('.adv-choices').hidden=true;const name=n.kind==='narration'?'':n.speaker==='player'?this.options.name:names[n.speaker||'']||'';
    this.el('.adv-speaker').textContent=name;this.root.classList.toggle('adv-narration',n.kind==='narration');this.drawCast(n.speaker||'');
    this.full=displayText(n.text,this.options.name);this.history.push({id:n.id,name,text:this.full,direction:n.stage_direction});this.save(n);this.layout();
    this.el('.adv-text').textContent='';if(this.skipTimer)this.finishTyping();else{const chars=Array.from(this.full);let i=0;this.typing=window.setInterval(()=>{this.el('.adv-text').textContent=chars.slice(0,++i).join('');if(i>=chars.length)this.finishTyping()},22)}return;
   }
  }
 }
 private save(n:StoryNode){if(!this.options.arrival)try{localStorage.setItem(SAVE_KEY,JSON.stringify({hash:story.sha256,id:n.id,name:this.options.name}))}catch{/* Private browsing can disable persistence. */}}
 private drawCast(active='',effect=''){
  const container=this.el('.adv-cast');container.dataset.count=String(this.shown.size);for(const image of Array.from(container.querySelectorAll<HTMLImageElement>('img')))if(!this.shown.has(image.dataset.character!))image.remove();
  for(const [id,state] of this.shown){let image=container.querySelector<HTMLImageElement>(`[data-character="${id}"]`);if(!image){image=document.createElement('img');image.alt='';image.dataset.character=id;image.className='adv-actor';container.append(image)}
   if(fieldPortrait(id,state.scene)) image.style.setProperty('--standing-height', String(standingHeightRatio(id)));
   const url=portrait(id,state.expression,state.scene);if(image.getAttribute('src')!==url)image.src=url;image.dataset.expression=state.expression||'neutral';image.classList.toggle('adv-dim',!!active&&active!==id);if(active===id&&['shake','nod'].includes(effect)){image.classList.remove('adv-shake','adv-nod');void image.offsetWidth;image.classList.add(`adv-${effect}`)}}
 }
 private animate(selector:string,name:string){const el=this.el(selector);el.classList.remove(name);void el.offsetWidth;el.classList.add(name)}
 private showLog(){this.stopSkip();const entries=this.el('.adv-log-entries');entries.replaceChildren();for(const h of this.history){const item=document.createElement('article'),title=document.createElement('b'),p=document.createElement('p');title.textContent=h.name||'物語';p.textContent=h.text;item.append(title,p);if(h.direction){const details=document.createElement('details'),summary=document.createElement('summary'),d=document.createElement('p');summary.textContent='演出・表情';d.textContent=h.direction;details.append(summary,d);item.append(details)}entries.append(item)}this.el('.adv-log').hidden=false;entries.scrollTop=entries.scrollHeight;this.el('[data-action="close-log"]').focus()}
 private closeLog(){const wasOpen=!this.el('.adv-log').hidden;this.el('.adv-log').hidden=true;if(wasOpen)this.el<HTMLButtonElement>('.adv-next').focus()}
 private complete(battle:boolean){this.ended=true;this.stopSkip();this.finishTyping();if(battle){this.audio.se('battle-start');this.animate('.adv-flash','adv-flashing');this.root.classList.add('adv-leaving');setTimeout(()=>{try{localStorage.removeItem(SAVE_KEY)}catch{}this.destroy();this.options.onComplete()},650)}else{this.destroy();this.options.onComplete()}}
 destroy(){clearInterval(this.autoTimer);clearInterval(this.typing);clearInterval(this.skipTimer);removeEventListener('resize',this.layout);removeEventListener('keydown',this.key);this.audio.dispose();this.root.remove()}
}
export function playArrival(round:number):Promise<void>{if(round!==2&&round!==3)return Promise.resolve();return new Promise(resolve=>{let name='従者';try{name=localStorage.getItem('ginka.playerName')||name}catch{}new AdvPlayer({entry:story.entries[round===2?'round2':'round3'],name,arrival:true,onComplete:resolve})})}
