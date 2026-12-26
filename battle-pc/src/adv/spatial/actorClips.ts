import type {Beat} from './types';
import type {SpatialStage} from './stage';
import {continuousLoop} from './continuousLoop';

/** Silent actor footage shares the sprite's floor anchor. Dialogue owns the audio. */
export class ActorClips {
 private cache=new Map<string,HTMLVideoElement>();
 private releaseLoops:Array<()=>void>=[];
 private active?:HTMLVideoElement;
 private playButton=document.createElement('button');
 private manual=false;
 private muted=false;
 private audible=false;
 setVolume(value:number){for(const video of this.cache.values())video.volume=value}
 private offset=0;
 setMuted(value:boolean){this.muted=value;if(this.active)this.active.muted=value||!this.audible}
 get position(){return this.active?.currentTime}
 seek(time:number){if(this.active)this.active.currentTime=time}
 get playbackMs(){return this.active ? Math.max(0,this.active.currentTime-this.offset)*1000 : undefined}
 get awaitingPlay(){return !!this.active && !this.playButton.hidden}

 constructor(beats:Beat[],private stage:SpatialStage,private root:HTMLElement){
  this.playButton.type='button';
  this.playButton.textContent='▶ 動画を再生';
  this.playButton.hidden=true;
  this.playButton.onclick=()=>this.playActive();
  root.querySelector('.spatial-toolbar')?.prepend(this.playButton);
  for(const {clip} of beats){
   if(!clip||this.cache.has(clip.src)||(stage.reduced && !clip.allowManualPlay))continue;
   const video=document.createElement('video');
   video.muted=true;video.playsInline=true;video.preload='auto';video.className=clip.actor?'spatial-actor-clip':'spatial-shot';
   video.onplaying=()=>{if(this.active===video)video.classList.add('playing');if(this.active===video&&clip.actor)video.parentElement?.classList.add('clip-playing')};
   if(clip.revealStillOnEnd)video.onended=()=>{if(this.active===video)this.stop()};
   video.onerror=()=>{if(this.active===video)this.stop()};
   if(clip.cycleSeconds && clip.loop && !clip.audible){
    this.releaseLoops.push(continuousLoop(video,clip.src,clip.cycleSeconds));
   }else video.src=clip.src;
   this.cache.set(clip.src,video);
  }
 }
 start(clip:Beat['clip']){
  if(!clip){this.stop();return}
  const video=this.cache.get(clip.src);
  const host=clip.actor?this.stage.actors.get(clip.actor)?.el:this.root;
  this.offset=clip.startAt??0;this.audible=!!clip.audible;
  if(video)video.muted=this.muted||!this.audible;
  if(video && this.active===video && clip.continueLoop && video.loop)return;
  // Adjacent beats can voice different lines over one uninterrupted shot.
  if(video && this.active===video && video.parentElement===host && clip.startAt!==undefined){
   if(Math.abs(video.currentTime-clip.startAt)>.25)video.currentTime=clip.startAt;
   return;
  }
  this.stop();
  if(!video||!host||video.error)return;
  video.loop=clip.loop??false;
  this.active=video;this.manual=!!clip.allowManualPlay;
  host.append(video);video.currentTime=clip.startAt??0;
  if(this.manual && this.stage.reduced)this.playButton.hidden=false;
  else this.playActive();
 }
 pause(paused:boolean){
  const video=this.active;if(!video)return;
  if(paused)video.pause();else if(!video.ended && !this.awaitingPlay)this.playActive();
 }
 private playActive(){
  const video=this.active;
  if(!video)return;
  this.playButton.hidden=true;
  if(this.manual){
   video.poster=this.root.querySelector<HTMLImageElement>('.spatial-background')?.src??'';
   video.style.visibility='visible';
  }
  void video.play().catch(error=>{
   if(this.active!==video || error.name==='AbortError')return;
   if(this.manual && error.name==='NotAllowedError')this.playButton.hidden=false;
   else this.stop();
  });
 }
 stop(){
  const video=this.active;if(!video)return;
  this.playButton.hidden=true;this.active=undefined;video.style.removeProperty('visibility');video.pause();video.classList.remove('playing');video.parentElement?.classList.remove('clip-playing');video.remove();
 }
 destroy(){this.stop();for(const release of this.releaseLoops)release();this.releaseLoops=[];for(const video of this.cache.values()){video.removeAttribute('src');video.load()}this.cache.clear()}
}
