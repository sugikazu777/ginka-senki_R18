import {walkStepMs} from './motion';
import {Texture} from 'pixi.js';
export type WalkDirection='up'|'down'|'left'|'right';
const files=import.meta.glob('../../assets/video/characters/lilia/battle/walk/runtime/walk_*.webm',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const partyFiles=import.meta.glob('../../assets/video/characters/party/battle/walk/runtime/walk_*.webm',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const guardFiles=import.meta.glob('../../assets/video/characters/fiona/battle/walk/guard-study/runtime/*.webm',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const shieldWalkFiles=import.meta.glob('../../assets/video/characters/fiona/battle/walk/shield-forward/*.webm',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
/** Adopted R2V walking presentation. Never wait for a video in the movement timeline. */
export class WalkVideo{
 enabled=new URLSearchParams(location.search).get('walk-video')!=='0';
 private videos=new Map<string,HTMLVideoElement>();private failed=new Set<string>();private active?:string;private disposed=false;
 private canvas=document.createElement('canvas');private context:CanvasRenderingContext2D;private texture:Texture;
 constructor(){this.canvas.width=768;this.canvas.height=512;this.context=this.canvas.getContext('2d')!;this.texture=Texture.from(this.canvas);if(this.enabled)this.preload();document.addEventListener('visibilitychange',this.visibility);window.addEventListener('pagehide',this.dispose);}
 preload(character='lilia'){
  if(!this.enabled||this.disposed)return;
  const params=new URLSearchParams(location.search);
  const fionaVariant=params.get('fiona-guard') ?? '2';
  const prefix=character+'/';if([...this.videos.keys()].some(k=>k.startsWith(prefix)))return;
  const urls=(['up','down','left','right'] as WalkDirection[]).map(direction=>({direction,url:character==='lilia'?files[`../../assets/video/characters/lilia/battle/walk/runtime/walk_${direction}.webm`]:partyFiles[`../../assets/video/characters/party/battle/walk/runtime/walk_${character}_${direction}.webm`]}));
  if(character==='fiona' && fionaVariant==='1'){
   for(const entry of urls)entry.url=guardFiles[`../../assets/video/characters/fiona/battle/walk/guard-study/runtime/walk_fiona_${entry.direction}.webm`] ?? entry.url;
  }
  if(character==='fiona' && fionaVariant==='2'){
   for(const entry of urls)entry.url=shieldWalkFiles[`../../assets/video/characters/fiona/battle/walk/shield-forward/walk_${entry.direction}.webm`] ?? entry.url;
  }
  if(!urls.some(x=>x.url))return;
  // Keep at most two actors' decoders resident; movement itself remains serial.
  const actors=[...new Set([...this.videos.keys()].map(k=>k.split('/')[0]))];
  if(actors.length>=2){const oldest=actors.find(id=>!this.active?.startsWith(id+'/'));if(oldest)for(const [key,v] of this.videos)if(key.startsWith(oldest+'/')){v.pause();v.removeAttribute('src');v.load();this.videos.delete(key);}}
  for(const {direction,url} of urls){const key=prefix+direction;if(!url){this.failed.add(key);continue;}const v=document.createElement('video');v.muted=true;v.loop=true;v.playsInline=true;v.preload='auto';v.src=url;v.onerror=()=>this.failed.add(key);v.load();this.videos.set(key,v);}
 }
 setEnabled(value:boolean){this.enabled=value;if(value)this.preload();else this.stop();}
 frame(direction:WalkDirection,speed:number,character='lilia'){
  const key=character+'/'+direction;
  if(!this.enabled||this.disposed||document.hidden||this.failed.has(key))return;
  const v=this.videos.get(key);
  if(!v||v.readyState<2)return;
  if(this.active!==key){
   this.stop();
   this.active=key;
   void v.play().catch(()=>this.failed.add(key));
  }
  // One natural full left/right gait cycle per two grid steps.
  v.playbackRate=Math.max(.1,Math.min(8,v.duration*500/walkStepMs(character)*speed));
  if(v.paused)return;
  this.context.clearRect(0,0,768,512);this.context.drawImage(v,0,0,768,512);this.texture.source.update();return this.texture;
 }
 get surface(){return this.canvas;}
 stop(){
  // Rewind the previous clip off screen, so the next step starts on a decoded frame.
  const v=this.active && this.videos.get(this.active);
  if(v){
   v.pause();
   if(v.readyState>=1 && v.currentTime>0)v.currentTime=0;
  }
  this.active=undefined;
 }
 snapshot(){return {enabled:this.enabled,active:this.active?.split('/')[1]??null,activeCharacter:this.active?.split('/')[0]??null,failed:[...this.failed],videos:[...this.videos].map(([key,v])=>({character:key.split('/')[0],direction:key.split('/')[1],ready:v.readyState,paused:v.paused,time:v.currentTime,duration:v.duration,frames:v.getVideoPlaybackQuality?.().totalVideoFrames,dropped:v.getVideoPlaybackQuality?.().droppedVideoFrames}))};}
 private visibility=()=>{if(document.hidden)this.stop();};
 dispose=()=>{if(this.disposed)return;this.disposed=true;this.stop();for(const v of this.videos.values()){v.removeAttribute('src');v.load();}this.videos.clear();this.texture.destroy(true);document.removeEventListener('visibilitychange',this.visibility);window.removeEventListener('pagehide',this.dispose);};
}
