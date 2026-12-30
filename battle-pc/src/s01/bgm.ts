type Track='ally'|'enemy';
const urls={ally:new URL('../../assets/audio/music/battle/ginka-kaze-full.mp3',import.meta.url).href,enemy:new URL('../../assets/audio/music/battle/kusakage-full.mp3',import.meta.url).href};
const KEY='ginka.s01.bgmVolume';

/** Play the unedited full recording, then repeat from zero without crossfading. */
export class StageBgm {
 private context?:AudioContext;private gain?:GainNode;private source?:AudioBufferSourceNode;
 private buffers:Partial<Record<Track,AudioBuffer>>={};private loading?:Promise<void>;private track:Track='ally';private offsets:Record<Track,number>={ally:0,enemy:0};
 private get buffer(){return this.buffers[this.track]}
 private get position(){return this.buffer?(this.offsets[this.track]+(this.source&&this.context?this.context.currentTime-this.startedAt:0))%this.buffer.duration:0}
 private releaseMs=100;private active=true;private disposed=false;
 private suspendTimer=0;private failure=false;private startedAt=0;private starts=0;
 volume=.35;
 // Temporary mix for cut-ins. Never change the user's volume or loop position.
 private duck=1;
 setDucking(factor:number){
  if(this.duck===factor)return;
  this.duck=factor;
  if(this.active && this.context && this.gain && !this.disposed)
   this.gain.gain.setTargetAtTime(this.volume*factor,this.context.currentTime,.03);
 }
 constructor(){try{const value=localStorage.getItem(KEY);if(value!==null&&Number.isFinite(Number(value)))this.volume=Math.max(0,Math.min(1,Number(value)))}catch{}}
 unlock(output?: (context: AudioContext) => AudioNode){
  if(this.disposed)return;
  try{
   this.context??=new AudioContext();
   if(!this.gain){this.gain=this.context.createGain();this.gain.gain.value=0;this.gain.connect(output?.(this.context) ?? this.context.destination)}
   if(this.active)void this.context.resume().catch(()=>{});
   if(!this.loading&&!this.buffer){
    const context=this.context;
    this.loading=Promise.all((['ally','enemy'] as Track[]).map(async track=>{
     if(this.buffers[track])return;
     const response=await fetch(urls[track]);if(!response.ok)throw new Error(`BGM HTTP ${response.status}`);
     const buffer=await context.decodeAudioData(await response.arrayBuffer());if(this.disposed)return;
     this.buffers[track]=buffer;this.failure=false;if(track===this.track){this.start();this.sync()}
    })).then(()=>{}).catch(()=>{this.failure=true}).finally(()=>{this.loading=undefined});
   }else this.sync();
   return this.context;
  }catch{this.failure=true}
 }
 private start(){
  if(!this.context||!this.gain||!this.buffer||this.source||this.disposed)return;
  const source=this.context.createBufferSource();source.buffer=this.buffer;source.loop=true;
  source.loopStart=0;
  source.loopEnd=this.buffer.duration;
  source.connect(this.gain);source.start(0,this.offsets[this.track]%this.buffer.duration);this.source=source;this.startedAt=this.context.currentTime;this.starts++;
 }
 private sync(){
  const c=this.context,g=this.gain;if(!c||!g||this.disposed)return;
  clearTimeout(this.suspendTimer);g.gain.cancelScheduledValues(c.currentTime);
  g.gain.setTargetAtTime(this.active?this.volume*this.duck:0,c.currentTime,this.active ? .025 : this.releaseMs/4000);
  if(this.active)void c.resume().catch(()=>{});
  else this.suspendTimer=window.setTimeout(()=>{if(!this.active&&!this.disposed)void c.suspend().catch(()=>{})},this.releaseMs);
 }
 setActive(active:boolean,releaseMs=100){if(active===this.active)return;this.releaseMs=releaseMs;this.active=active;this.sync()}
 setVolume(value:number){this.volume=Math.max(0,Math.min(1,value));try{localStorage.setItem(KEY,String(this.volume))}catch{}this.sync()}
 private stop(){this.offsets[this.track]=this.position;this.source?.stop();this.source?.disconnect();this.source=undefined}
 setPhase(phase:string){const track:Track=phase==='enemy'?'enemy':'ally';if(track===this.track)return;this.stop();this.track=track;this.start();this.sync()}
 restart(){this.stop();this.offsets={ally:0,enemy:0};this.track='ally';this.start();this.sync()}
 dispose(){this.disposed=true;clearTimeout(this.suspendTimer);this.source?.stop();this.source?.disconnect();if(this.context)void this.context.close().catch(()=>{})}
 snapshot(){return {loaded:!!this.buffer,track:this.track,title:this.track==='enemy'?'草影の足音':'銀花、風に立つ',state:this.context?.state||'locked',active:this.active,volume:this.volume,starts:this.starts,failed:this.failure,
   loopStart:0,loopEnd:this.buffer?.duration||0,position:this.position};
 }
}
