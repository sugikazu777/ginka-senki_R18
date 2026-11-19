import type {Beat} from './types';
import type {SpatialStage} from './stage';

/** Silent actor footage shares the sprite's floor anchor. Dialogue owns the audio. */
export class ActorClips {
 private cache=new Map<string,HTMLVideoElement>();
 private active?:HTMLVideoElement;
 constructor(beats:Beat[],private stage:SpatialStage,private root:HTMLElement){
  for(const {clip} of beats){
   if(!clip||this.cache.has(clip.src)||stage.reduced)continue;
   const video=document.createElement('video');
   video.muted=true;video.playsInline=true;video.preload='auto';video.className=clip.actor?'spatial-actor-clip':'spatial-shot';
   video.onplaying=()=>{if(this.active===video)video.classList.add('playing');if(this.active===video&&clip.actor)video.parentElement?.classList.add('clip-playing')};
   video.onerror=()=>{if(this.active===video)this.stop()};
   video.src=clip.src;this.cache.set(clip.src,video);
  }
 }
 start(clip:Beat['clip']){
  if(!clip){this.stop();return}
  const video=this.cache.get(clip.src);
  const host=clip.actor?this.stage.actors.get(clip.actor)?.el:this.root;
  // Adjacent beats can voice different lines over one uninterrupted shot.
  if(video && this.active===video && video.parentElement===host && clip.startAt!==undefined){
   if(Math.abs(video.currentTime-clip.startAt)>.25)video.currentTime=clip.startAt;
   return;
  }
  this.stop();
  if(!video||!host||video.error)return;
  this.active=video;host.append(video);video.currentTime=clip.startAt??0;this.pause(false);
 }
 pause(paused:boolean){
  const video=this.active;if(!video)return;
  if(paused)video.pause();else if(!video.ended)void video.play().catch(error=>{if(this.active===video&&error.name!=='AbortError')this.stop()});
 }
 stop(){
  const video=this.active;if(!video)return;
  this.active=undefined;video.pause();video.classList.remove('playing');video.parentElement?.classList.remove('clip-playing');video.remove();
 }
 destroy(){this.stop();for(const video of this.cache.values()){video.removeAttribute('src');video.load()}this.cache.clear()}
}
