import {installReading} from '../reading';
import {toolbar,installNavigation} from '../navigation';
import {ActorClips} from './actorClips';
import './style.css';
import {CinemaAudio} from '../cinemaAudio';
import {SpatialStage} from './stage';
import type {Action,DirectionAction,PerformanceAction,SpatialScene} from './types';
import {DialogueBubbles} from './bubbles';
import {DialogueVoice} from './voice';
type Options={
 readingLabel?:string | false;
 // Some older scripts supply their own existing soundtrack. They still use the same scene clock.
 soundtrack?:{unlock():void;toggle():boolean;dispose():void;setLevels(levels:import('../reading').Levels):void};
 onFrame?:(index:number,elapsed:number)=>void;
 previousScene?:()=>void;autoStart?:boolean;startBeat?:number;onBeat?:(index:number)=>void;onEnd?:()=>void;onClose:()=>void;onContinue:()=>void};
export class SpatialPlayer{
 readonly root=document.createElement('section');readonly stage:SpatialStage;private bubbles:DialogueBubbles;
 private updateReading?:ReturnType<typeof installReading>;
 private choiceDialog?:HTMLDialogElement;
 private showChoices(choices:NonNullable<SpatialScene['beats'][number]['choices']>){
  this.skip=false;this.auto=false;this.controls();
  const dialog=document.createElement('dialog');
  dialog.className='berna-return';
  const heading=this.scene.beats[this.index].choiceTitle;
  dialog.setAttribute('aria-label',heading||'返答を選ぶ');
  if(heading){const h=document.createElement('h2');h.textContent=heading;dialog.append(h)}
  for(const choice of choices){
   const button=document.createElement('button');
   button.textContent=choice.text+(choice.disabled?'（準備中）':'');
   button.disabled=!!choice.disabled;
   button.onclick=()=>{dialog.remove();this.choiceDialog=undefined;this.root.focus();choice.onPick?.();this.beat(this.index+1);if(choice.sound)this.audio.sfx(choice.sound)};
   dialog.append(button);
  }
  dialog.oncancel=event=>{event.preventDefault();if(this.index===0)return;dialog.remove();this.choiceDialog=undefined;this.back();this.root.focus()};
  dialog.onkeydown=event=>event.stopPropagation();
  this.root.append(dialog);this.choiceDialog=dialog;dialog.showModal();
 }
 private nextCut?:number;
 private holdingCut=false;
 private setCutHold(hold:boolean){
  this.holdingCut=hold;
  if(hold){this.forceText=true;this.text();this.bubbles.finish()}
  const button=this.$<HTMLButtonElement>('.spatial-next');
  if(hold){button.textContent='クリックで次へ ◆';button.hidden=false}
  else{button.textContent='次へ ◆';button.hidden=true}
 }
 private advanceCut(){
  const end=this.nextCut;
  if(end===undefined)return;
  const beats=this.scene.beats,src=beats[this.index].clip!.src;
  let index=this.index;
  while(index+1<beats.length && beats[index+1].clip?.src===src && (beats[index+1].clip?.startAt??0)<=end)index++;
  if(end===beats[index].clip!.cutEnds!.slice(-1)[0]){this.beat(index+1);return}
  if(index!==this.index)this.beat(index);
  this.setCutHold(false);
  this.nextCut=beats[index].clip!.cutEnds!.find(t=>t>end);
  this.clips.seek(end);
  this.elapsed=(end-(beats[index].clip!.startAt??0))*1000;
  this.clips.pause(false);
 }
 private dinnerNod?:HTMLElement;
 private clips:ActorClips;private voice=new DialogueVoice(this.root);private fade=0;private fadeMotion?:{from:number;to:number;duration:number;elapsed:number};private audio=new CinemaAudio();private index=0;private elapsed=0;private cue=0;private raf=0;private last=0;private loaded=false;private disposed=false;private ended=false;private forceText=false;private auto=false;private skip=false;private logOpen=false;private history:number[]=[];
 private $=<T extends HTMLElement=HTMLElement>(s:string)=>this.root.querySelector<T>(s)!;
 constructor(readonly scene:SpatialScene,private options:Options){
  this.root.className='spatial-root';if(scene.layout)this.root.classList.add(scene.layout);this.root.tabIndex=-1;this.root.setAttribute('aria-label',scene.title);
  this.root.innerHTML=`<div class="spatial-world"><img class="spatial-background" alt="朝の食堂"><div class="spatial-sun"></div><div class="spatial-fire"></div><div class="spatial-steam"><i></i><i></i></div></div><header class="spatial-header"><span>銀花戦記 <i>✧</i></span><span class="spatial-location"></span><small class="spatial-count"></small></header><div class="spatial-loading" role="status">朝の食堂を準備しています…</div><button class="spatial-dialogue" aria-label="会話を進める"><b></b><span></span><i>◆</i></button><button class="spatial-next" hidden>次へ ◆</button><nav class="spatial-toolbar" aria-label="会話の操作">${toolbar()}</nav><section class="spatial-log" role="dialog" aria-modal="true" aria-label="会話履歴" hidden><h2>朝の食卓</h2><div></div><button data-spatial="log-close">閉じる</button></section><section class="spatial-end" hidden><small>銀の小鹿亭</small><h2>いつもの朝、四人の食卓。</h2><button data-spatial="replay">もう一度</button><button data-spatial="continue">出発準備へ（本編）</button><button data-spatial="end-close">タイトルへ</button></section>`;
  this.$('.spatial-location').textContent=scene.title;this.$<HTMLImageElement>('.spatial-background').alt=scene.evening?'夕暮れの銀の小鹿亭':'朝の銀の小鹿亭';this.$('.spatial-loading').textContent='食堂を準備しています…';this.$('.spatial-log h2').textContent=scene.title;this.$<HTMLImageElement>('.spatial-background').src=scene.background;
  for(const layer of scene.layers??[]){const el=document.createElement('img');el.src=layer.src;el.alt='';el.className='spatial-background spatial-scene-layer';el.dataset.layer=layer.id;el.style.clipPath=layer.clip||'none';el.hidden=true;this.$('.spatial-world').append(el)}
  for(const prop of scene.props??[]){const el=document.createElement('img');el.src=prop.src;el.alt='食卓';el.className='spatial-prop';el.dataset.prop=prop.id;el.dataset.state=prop.initialState??'';el.src=prop.states?.[prop.initialState??'']??prop.src;Object.assign(el.style,{left:`${prop.x}%`,top:`${prop.y}%`,height:`${prop.height}%`,zIndex:String(prop.depth*10)});this.$('.spatial-world').append(el)}
  if(scene.steam)Object.assign(this.$('.spatial-steam').style,{left:`${scene.steam.x}%`,top:`${scene.steam.y}%`,zIndex:String(scene.steam.depth*10)});
  for(const source of scene.extraSteam??[]){const el=this.$('.spatial-steam').cloneNode(true) as HTMLElement;Object.assign(el.style,{left:`${source.x}%`,top:`${source.y}%`,zIndex:String(source.depth*10)});this.$('.spatial-world').append(el)}
  const fade=document.createElement('div');fade.className='spatial-fade';fade.setAttribute('aria-hidden','true');this.root.append(fade);this.root.dataset.evening=String(!!scene.evening);this.root.dataset.lighting=scene.lighting??'daylight';this.root.dataset.music=scene.musicMood??'warm';if(scene.ending){this.$('.spatial-end h2').textContent=scene.ending.title;this.$('[data-spatial=continue]').textContent=scene.ending.continueLabel;this.$('[data-spatial=end-close]').textContent=scene.ending.closeLabel;}
  this.stage=new SpatialStage(this.$('.spatial-world'),scene.actors,matchMedia('(prefers-reduced-motion: reduce)').matches);
  if(scene.layout==='dinner-illustration' && !this.stage.reduced){
   const plate=document.createElement('div');plate.className='dinner-nod-plate';plate.setAttribute('aria-hidden','true');
   this.dinnerNod=document.createElement('div');this.dinnerNod.className='dinner-nod-frame';this.dinnerNod.hidden=true;
   plate.append(this.dinnerNod);this.$('.spatial-world').append(plate);
  }
  this.clips=new ActorClips(scene.beats,this.stage,this.root);this.clips.setMuted(this.audio.muted);
  document.body.append(this.root);this.bubbles=new DialogueBubbles(this.root,this.stage,this.$(".spatial-dialogue"));this.root.focus();if(options.soundtrack)options.soundtrack.unlock();
  else {
   this.audio.start(scene.music,this.root,scene.soundFiles,scene.mix,!!scene.musicStartBeat);
   this.audio.moodTo(scene.musicMood??'warm');
   this.audio.fireplace(!!scene.fireplace);
   this.audio.roomTone(!!scene.roomTone);
  }
  const on=(id:string,fn:()=>void)=>this.$(`[data-spatial=${id}]`).onclick=fn;
  on('back',()=>this.back());
  installNavigation(this.root,()=>this.advance(true),()=>this.logOpen?this.log(false):this.back(),()=>{
   this.auto=false;this.skip=false;this.controls();
  });
  on('auto',()=>{this.auto=!this.auto;this.skip=false;if(this.auto&&this.holdingCut)this.advanceCut();else if(!this.auto){const clip=this.scene.beats[this.index].clip;const pos=this.clips.position??0;if(clip?.cutEnds)this.nextCut=clip.cutEnds.find(end=>end>=pos)??clip.cutEnds[clip.cutEnds.length-1]}this.controls()});on('skip',()=>{this.skip=!this.skip;if(this.skip){this.setCutHold(false);this.voice.stop();this.clips.stop()}this.auto=this.skip;this.controls()});on('sound',()=>{options.soundtrack?.toggle();this.audio.toggle();this.voice.setMuted(this.audio.muted);this.clips.setMuted(this.audio.muted);this.controls()});on('log',()=>this.log(true));on('log-close',()=>this.log(false));on('replay',()=>{this.ended=false;this.auto=false;this.skip=false;this.stage.reset();this.fade=0;this.fadeMotion=undefined;this.$('.spatial-fade').style.opacity='0';for(const p of this.scene.props??[])this.propState(p.id,p.initialState??'');this.audio.restart();this.audio.duck(1);for(const el of Array.from(this.root.querySelectorAll<HTMLElement>(".spatial-scene-layer")))el.hidden=true;this.history=[];this.$('.spatial-end').hidden=true;this.beat(0);this.controls();this.root.focus()});
  on('end-close',()=>{this.destroy();options.onClose()});on('continue',()=>{this.destroy();options.onContinue()});
  addEventListener('keydown',this.key);document.addEventListener('visibilitychange',this.visibility);
  if(options.readingLabel!==false){
   this.$('.spatial-loading').textContent='場面を読み込み中…';
   this.updateReading=installReading(this.root,{
    label:options.readingLabel??scene.title, singleMix:!!options.soundtrack,
    replay:()=>{
     const b=this.scene.beats[this.index];
     if(!(b?.voice||b?.replayEffect)||this.logOpen||this.ended||this.disposed)return;
     if(this.skip){this.skip=this.auto=false;this.controls()}
     if(b.replayEffect){this.audio.cancelEffects();this.audio.sfx(b.replayEffect);return}
     this.voice.prepare(b.voice);
     this.voice.start();
    },
    pause:open=>{
     this.logOpen=open;
     this.visibility();
    },
    volume:levels=>{
     options.soundtrack?.setLevels(levels);
     this.audio.setLevels(levels);
     this.clips.setVolume(levels.voice/100);
     this.voice.setVolume(levels.voice/100);
    },
   });
   this.controls();
  }
  if(options.autoStart){this.auto=true;this.controls()}
  void this.preload();
 }
 private async preload(){try{await this.audio.ready;if(this.disposed)return;await Promise.all([this.scene.background,...(this.scene.preload??[]),...(this.scene.layers??[]).map(l=>l.src),...(this.scene.props??[]).flatMap(p=>[p.src,...Object.values(p.states??{})]),...this.scene.actors.flatMap(a=>[a.atlas,...(a.standingImage?[a.standingImage]:[]),...(a.rightStandingImage?[a.rightStandingImage]:[]),...(a.actingAtlas?[a.actingAtlas]:[]),...Object.values(a.performances??{}).map(p=>p.atlas)])].map(src=>new Promise<void>((resolve,reject)=>{const im=new Image();im.onload=()=>resolve();im.onerror=()=>reject(new Error('image'));im.src=src})));if(this.disposed)return;this.loaded=true;this.$('.spatial-loading').hidden=true;const start=Math.min(Math.max(this.options.startBeat??0,0),this.scene.beats.length-1);this.restoreBeat(start);this.raf=requestAnimationFrame(this.frame)}catch{if(!this.disposed)this.$('.spatial-loading').textContent='画像を読み込めませんでした。「タイトルへ」で戻り、再度お試しください。'}}
 private restoreBeat(start:number){
  this.history=[];
  for(let i=0;i<start;i++){if(this.scene.beats[i].skip?.())continue;for(const c of [...this.scene.beats[i].actions].sort((a,b)=>a.at-b.at)){this.action(c.action,true);this.stage.finishMotions()}this.history.push(i)}this.beat(start);
 }
 private back(){
  if(this.choiceDialog?.open||!this.loaded||this.ended||this.logOpen)return;
  let target=this.index-1;
  while(target>=0&&((!this.scene.beats[target].text&&!this.scene.beats[target].choices)||this.scene.beats[target].skip?.()))target--;
  if(target<0){if(this.options.previousScene){this.destroy();this.options.previousScene()}return}
  this.auto=false;this.skip=false;this.controls();this.clips.stop();this.stage.reset();
  this.fade=0;this.fadeMotion=undefined;this.$('.spatial-fade').style.opacity='0';this.audio.duck(1);
  delete this.root.dataset.ambient;
  for(const layer of Array.from(this.root.querySelectorAll<HTMLElement>('.spatial-scene-layer')))layer.hidden=true;
  for(const prop of this.scene.props??[])this.propState(prop.id,prop.initialState??'');
  this.restoreBeat(target);
 }
 private controls(){for(const [id,on,label] of [['auto',this.auto,`オート：${this.auto?'入':'切'}`],['skip',this.skip,'スキップ'],['sound',this.audio.muted,`音：${this.audio.muted?'切':'入'}`]] as const){const b=this.$(`[data-spatial=${id}]`);b.setAttribute('aria-pressed',String(on));b.textContent=id==='auto'&&this.updateReading?'自動送り':label}}
 private action(a:Action|DirectionAction|PerformanceAction,finish=false){switch(a.type){case 'ambience':this.audio.setAmbience(a.sound,a.level,finish?0:a.fadeMs);break;case 'musicTrack':this.audio.changeTrack(a.src);break;case 'bgm':this.audio.duck(a.level,finish?0:a.fadeMs);break;case 'silenceMusicNow':this.audio.silenceMusicNow();break;case 'fade':this.fadeMotion={from:this.fade,to:Math.max(0,Math.min(1,a.opacity)),duration:finish||this.stage.reduced?0:a.duration,elapsed:0};this.updateFade(0);break;case 'propState':this.propState(a.id,a.state);break;case 'perform':this.stage.perform(a.id,a.key);break;case 'lookAt':this.stage.lookAt(a.id,a.target);break;case 'lean':this.stage.leanCharacter(a.id,a.amount,finish?0:a.duration);break;case 'react':this.stage.reactCharacter(a.id,finish?0:a.duration);break;case 'posture':this.stage.setPosture(a.id,a.value);break;case 'cameraFocus':this.stage.focusCharacters(a.ids,a.zoom,finish?0:a.duration);break;case 'ambient':this.root.dataset.ambient=String(a.enabled);break;case 'move':this.stage.moveCharacter(a.id,a.x,a.y,finish?0:a.duration);break;case 'enter':this.stage.enterCharacter(a.id,a.from??{x:98,y:75},a,finish?0:a.duration);break;case 'exit':this.stage.exitCharacter(a.id,a,finish?0:a.duration,a.performance);break;case 'facing':this.stage.setFacing(a.id,a.value);break;case 'expression':this.stage.setExpression(a.id,a.value);break;case 'pose':this.stage.setPose(a.id,a.value);break;case 'camera':this.stage.setCamera(a.x,a.y,a.zoom,finish?0:a.duration);break;case 'layer':{const el=this.root.querySelector<HTMLElement>("[data-layer="+a.id+"]" );if(el)el.hidden=!a.visible;break}case 'sound':if(!finish&&(!this.skip||this.scene.beats[this.index]?.clickReveal))this.audio.sfx(a.value);}}
 private propState(id:string,state:string){const spec=this.scene.props?.find(p=>p.id===id),el=Array.from(this.root.querySelectorAll<HTMLImageElement>('[data-prop]')).find(p=>p.dataset.prop===id);if(spec&&el){el.src=spec.states?.[state]??spec.src;el.dataset.state=state;}}
 private updateFade(dt:number){const m=this.fadeMotion;if(!m)return;m.elapsed+=dt;const t=m.duration?Math.min(1,m.elapsed/m.duration):1;this.fade=m.from+(m.to-m.from)*t;this.$('.spatial-fade').style.opacity=String(this.fade);if(t===1)this.fadeMotion=undefined;}
 private cues(all=false){const b=this.scene.beats[this.index],cues=[...b.actions].sort((a,b)=>a.at-b.at);while(this.cue<cues.length&&(all||cues[this.cue].at<=(b.clip?.syncAudio ? this.clips.playbackMs??this.elapsed : this.elapsed))){this.action(cues[this.cue++].action,all);if(all)this.stage.finishMotions()}}
 private beat(index:number){while(index<this.scene.beats.length&&this.scene.beats[index].skip?.())index++;this.setCutHold(false);this.nextCut=undefined;if(this.dinnerNod)this.dinnerNod.hidden=true;this.voice.stop();this.audio.cancelEffects();if(index===this.scene.beats.length){this.clips.stop();if(this.options.onEnd){this.destroy();this.options.onEnd();return}this.ended=true;this.skip=false;this.controls();this.$('.spatial-end').hidden=false;this.$<HTMLButtonElement>('[data-spatial=continue]').focus();this.audio.duck(.3);return}this.index=index;
  const back=this.root.querySelector<HTMLButtonElement>('[data-spatial=back]');
  if(back)back.disabled=!this.options.previousScene&&!this.scene.beats.slice(0,index).some(beat=>beat.text);
  if(this.scene.musicStartBeat!==undefined)this.audio.holdTrack(index<this.scene.musicStartBeat);
  this.options.onBeat?.(index);
  this.forceText=false;this.elapsed=0;this.cue=0;this.history.push(index);const b=this.scene.beats[index];this.nextCut=b.clip?.cutEnds?.find(t=>t>(b.clip?.startAt??0));if(!this.skip)this.voice.prepare(b.voice);this.updateReading?.(b.text, String(index+1).padStart(2,'0')+' / '+this.scene.beats.length, b.titleCard??(!!b.timedCut&&!!b.text&&!b.speakerName&&!b.clip), !!(b.voice||b.replayEffect),b.readingLabel);
  this.root.dataset.beat=b.id;this.root.toggleAttribute('data-provisional',!!b.provisional);
  if(b.image){
   this.$<HTMLImageElement>('.spatial-background').src=b.image;
   this.$<HTMLImageElement>('.spatial-background').alt=b.location??this.scene.title;
   const next=this.scene.beats[index+1]?.image;
   if(next && next!==b.image)new Image().src=next;
  }
  if(b.location)this.$('.spatial-location').textContent=b.location;
  this.$('.spatial-count').textContent=`${b.group??index+1} / ${Math.max(...this.scene.beats.map(b=>b.group??this.scene.beats.length))}`;for(const a of this.scene.actors)this.stage.setFocus(a.id,b.focusIds?b.focusIds.includes(a.id):!b.speaker||a.id===b.speaker);this.$('.spatial-dialogue b').textContent=b.speakerName??this.scene.actors.find(a=>a.id===b.speaker)?.name??'';this.$('.spatial-dialogue').hidden=!b.text;this.$('.spatial-next').hidden=!!b.text||!!b.timedCut||!!b.clickReveal||!!b.choices;this.cues();this.clips.start(this.skip?undefined:b.clip);this.text();const prior=b.dialogue?.mode==='duo'?this.scene.beats.find(p=>p.id===b.dialogue?.retain):this.scene.beats[this.index-1];if(b.choices)this.showChoices(b.choices);this.bubbles.show(b.text,b.speaker,b.text&&prior?.speaker&&prior.text?{speaker:prior.speaker,name:prior.speakerName??this.scene.actors.find(a=>a.id===prior.speaker)?.name??'',text:prior.text}:undefined);}
 private text(){const b=this.scene.beats[this.index];const parts=b.text.match(/[^、。！？]+[、。！？]*/g)||[b.text];const elapsed=this.elapsed-(b.lead??0);const wasHidden=this.$('.spatial-dialogue').hidden;this.$('.spatial-dialogue').hidden=!b.text||(elapsed<0&&!this.forceText&&!this.skip);if(wasHidden&&!this.$('.spatial-dialogue').hidden)this.bubbles.reveal();if(!this.$('.spatial-dialogue').hidden&&!this.skip&&!this.logOpen&&!document.hidden&&(!b.clip?.syncAudio||(this.clips.playbackMs??1)>0))this.voice.start();if(b.captionCues && !this.forceText && !this.skip){
   const clock=(b.clip ? this.clips.playbackMs : this.voice.playbackMs) ?? elapsed;
   this.$('.spatial-dialogue span').textContent=b.captionCues.filter(cue=>cue.at<=clock).map(cue=>cue.text).join('');
   return;
  }
  this.$('.spatial-dialogue span').textContent=elapsed<0&&!this.forceText&&!this.skip?'…':this.forceText||this.skip?b.text:parts.slice(0,1+Math.floor(elapsed/160)).join('')}
 private advance(manual=false){if(this.choiceDialog?.open||!this.loaded||this.ended||this.logOpen)return;const b=this.scene.beats[this.index];if(manual && b.clip?.cutEnds && !this.clips.awaitingPlay){this.advanceCut();return}
  if(this.holdingCut)return;
  if(!manual && !this.skip && !this.auto && b.clip?.cutEnds)return;
  if(b.clickReveal){
   if(!manual||this.elapsed<b.clickReveal.readyAt)return;
   const image=this.$(`[data-layer="${b.clickReveal.layer}"]`);
   if(image.hidden){image.hidden=false;return}
  }
  if(!manual&&!this.skip&&(this.clips.awaitingPlay||(b.clip?.syncAudio && (this.clips.playbackMs??b.duration)<b.duration-20)))return;
  if(!manual&&b.timedCut&&!this.skip&&this.elapsed<b.duration)return;if(!manual&&(this.$('.spatial-dialogue span').textContent!==b.text||this.bubbles.animating)){this.forceText=true;this.text();this.bubbles.finish();return}this.cues(true);this.stage.finishMotions();this.updateFade(100000);this.beat(this.index+1);if(this.scene.uiSound&&!this.auto&&!this.skip)this.audio.sfx('ui')}
 private updateDinnerNod(){
  const patch=this.dinnerNod;
  if(!patch || this.scene.beats[this.index].id!=='lilia-smile')return;
  const lead=this.scene.beats[this.index].lead??0;
  const voiceMs=this.voice.playbackMs;
  const clock=voiceMs===undefined?this.elapsed:voiceMs>0?lead+voiceMs:Math.min(lead,this.elapsed);
  const frame=Math.floor(clock*24/1000);
  patch.hidden=this.skip || frame>=63;
  if(!patch.hidden)patch.style.backgroundPosition=((frame%8)*100/7)+'% '+(Math.floor(frame/8)*100/7)+'%';
 }
 private frame=(now:number)=>{const dt=this.last?Math.min(100,now-this.last):0;this.last=now;if(this.loaded&&!this.ended&&!this.logOpen&&!document.hidden){const pos=this.clips.position;
  if(!this.auto && !this.skip && !this.holdingCut && this.nextCut!==undefined && pos!==undefined && pos>=this.nextCut-1/48){
   this.clips.pause(true);this.clips.seek(this.nextCut-1/48);this.setCutHold(true);
  }
  if(!this.holdingCut)this.elapsed+=dt;this.voice.tick(dt);const retainMs=this.scene.beats[this.index].dialogue?.retainMs;if(retainMs!==undefined&&this.elapsed>=retainMs)this.bubbles.expirePrevious();this.cues();this.stage.update(dt);this.options.onFrame?.(this.index,this.elapsed);this.updateFade(dt);this.text();this.updateDinnerNod();if(!this.root.hasAttribute('data-art-view')&&(this.auto||this.scene.beats[this.index].timedCut)&&(this.skip||this.scene.beats[this.index].timedCut||this.voice.finished)&&this.elapsed>=(this.skip?180:this.scene.beats[this.index].duration))this.advance()}if(!this.disposed)this.raf=requestAnimationFrame(this.frame)};
 private key=(e:KeyboardEvent)=>{if(e.defaultPrevented||this.root.querySelector("dialog[open]"))return;if(e.key==='Escape'){this.log(false);this.auto=false;this.skip=false;this.controls()}if([' ','Enter','ArrowRight'].includes(e.key)&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();if(this.scene.beats[this.index]?.clickReveal || this.scene.beats[this.index]?.clip?.cutEnds){if(!e.repeat)this.advance(true)}else this.advance()}};
 private visibility=()=>{this.last=0;this.audio.visibility(document.hidden);this.voice.pause(document.hidden||this.logOpen);this.clips.pause(document.hidden||this.logOpen||this.holdingCut);this.bubbles.pause(document.hidden||this.logOpen);this.root.dataset.paused=String(document.hidden||this.logOpen)};
 private log(open:boolean){if(!this.loaded||this.ended)return;this.logOpen=open;this.voice.pause(open||document.hidden);this.clips.pause(open||document.hidden||this.holdingCut);this.bubbles.pause(open);this.root.dataset.paused=String(open);this.$('.spatial-log').hidden=!open;this.$('.spatial-world').style.animationPlayState=open?'paused':'running';this.$('.spatial-toolbar').inert=open;this.$('.spatial-dialogue').inert=open;this.$('.spatial-next').inert=open;if(open){this.audio.cancelEffects();if(this.skip)this.auto=false;this.skip=false;this.controls();const list=this.$('.spatial-log>div');list.replaceChildren();for(const i of this.history){const b=this.scene.beats[i];if(!b.text)continue;const row=document.createElement('p');const name=b.speakerName??this.scene.actors.find(a=>a.id===b.speaker)?.name;row.textContent=name?name+'：'+b.text:b.text;list.append(row);if(b.direction){const details=document.createElement('details');const summary=document.createElement('summary');summary.textContent='演出・表情';details.append(summary,b.direction);list.append(details)}}list.scrollTop=list.scrollHeight;this.$<HTMLButtonElement>('[data-spatial=log-close]').focus()}else this.root.focus()}
 destroy(){if(this.disposed)return;this.disposed=true;cancelAnimationFrame(this.raf);removeEventListener('keydown',this.key);document.removeEventListener('visibilitychange',this.visibility);this.clips.destroy();this.voice.stop();this.options.soundtrack?.dispose();this.audio.dispose();this.bubbles.destroy();this.root.remove()}
}








