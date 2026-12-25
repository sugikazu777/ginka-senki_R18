export type VoiceClip={src:string;durationMs:number;gain?:number};
/** One dialogue channel. Scene time drives the watchdog and the post-line pause. */
export class DialogueVoice{
 private volume=1;private gain=.8;
 setVolume(level:number){this.volume=level;if(this.element)this.element.volume=this.gain*level}
 private element?:HTMLAudioElement;
 private state:'idle'|'ready'|'playing'|'paused'|'ended'|'failed'='idle';
 private elapsed=0;private limit=0;private tail=0;private muted=false;
 constructor(private host:HTMLElement){}
 prepare(clip?:VoiceClip){
  this.stop();if(!clip)return;
  const audio=new Audio();audio.className='spatial-voice';audio.hidden=true;audio.preload='auto';audio.muted=this.muted;this.gain=clip.gain??.8;audio.volume=this.gain*this.volume;
  this.element=audio;this.state='ready';this.limit=clip.durationMs+10000;
  audio.onended=()=>{if(this.element===audio){this.state='ended';this.tail=350;this.publish()}};
  audio.onerror=()=>{if(this.element===audio)this.fail()};
  audio.src=clip.src;this.host.append(audio);this.publish();
 }
 start(){if(this.state!=='ready')return;this.play()}
 private play(){const audio=this.element;if(!audio)return;this.state='playing';this.publish();void audio.play().then(()=>{if(this.element!==audio||this.state!=='playing')audio.pause()}).catch(()=>{if(this.element===audio&&this.state==='playing')this.fail()})}
 pause(paused:boolean){if(paused&&this.state==='playing'){this.state='paused';this.element?.pause();this.publish()}else if(!paused&&this.state==='paused')this.play()}
 setMuted(muted:boolean){this.muted=muted;if(this.element)this.element.muted=muted}
 tick(dt:number){if(this.state==='playing'){this.elapsed+=dt;if(this.elapsed>this.limit)this.fail()}if(this.state==='ended')this.tail=Math.max(0,this.tail-dt)}
 get playbackMs(){return this.element && this.state!=='failed' ? this.element.currentTime*1000 : undefined}
 get finished(){return ['idle','ended','failed'].includes(this.state)&&this.tail<=0}
 private fail(){this.element?.pause();this.state='failed';this.tail=0;this.publish()}
 private publish(){this.host.dataset.voiceState=this.state}
 stop(){const audio=this.element;this.element=undefined;if(audio){audio.onended=null;audio.onerror=null;audio.pause();audio.removeAttribute('src');audio.load();audio.remove()}this.state='idle';this.elapsed=0;this.tail=0;this.publish()}
}
