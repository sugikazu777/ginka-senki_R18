import {InnFoley} from './innFoley';
/** Original lightweight synthesized score/foley for the breakfast prototype. */
export class CinemaAudio{
 private c?:AudioContext;private musicGain?:GainNode;private fxGain?:GainNode;private timer=0;private beat=0;private mood='';muted=false;private level=1;private effects=new Set<AudioScheduledSourceNode>();
 private held=false;
 holdTrack(hold:boolean){
  if(this.held===hold)return;
  this.held=hold;
  if(!this.track)return;
  if(hold){this.track.pause();this.track.currentTime=0}
  else if(!document.hidden)void this.track.play().catch(()=>{});
 }
 private track?:HTMLAudioElement;private trackGain?:GainNode;private trackSource?:MediaElementAudioSourceNode;
 private foley?:InnFoley;ready:Promise<void>=Promise.resolve();private disposed=false;
 private base={music:.16,effects:.22,ambience:.22};
 private ambienceGain?:GainNode;
 private levels={music:100,effects:100,ambience:100};
 setLevels(levels:typeof this.levels){
  this.levels=levels;
  if(this.track)this.track.volume=levels.music/100;
  this.effectLevels();
  if(this.c){
   this.musicGain?.gain.setTargetAtTime(this.muted?0:.12*this.level*levels.music/100,this.c.currentTime,.04);
  }
 }
 private effectLevels(){
  if(!this.c)return;
  const gain=this.muted?0:1;
  this.roomGain?.gain.setTargetAtTime(gain*.05*this.levels.ambience/100,this.c.currentTime,.04);
  this.hearthGain?.gain.setTargetAtTime(gain*.04*this.levels.ambience/100,this.c.currentTime,.04);
  this.fxGain?.gain.setTargetAtTime(gain*this.base.effects*this.levels.effects/100,this.c.currentTime,.04);
  this.ambienceGain?.gain.setTargetAtTime(gain*this.base.ambience*this.levels.ambience/100,this.c.currentTime,.04);
 }
 private ambience?:AudioBufferSourceNode;
 private ambienceId?:string;
 private ambientBus?:GainNode;
 setAmbience(id?:string,level=1,fadeMs=0){
  if(!this.c || !this.ambienceGain)return;
  const now=this.c.currentTime, end=now+fadeMs/1000;
  const ramp=(bus:GainNode,to:number)=>{
   bus.gain.cancelScheduledValues(now);
   bus.gain.setValueAtTime(fadeMs?bus.gain.value:to,now);
   if(fadeMs)bus.gain.linearRampToValueAtTime(to,end);
  };
  if(id===this.ambienceId){
   if(this.ambientBus)ramp(this.ambientBus,level);
   return;
  }
  // A separate gain per loop keeps crossfades independent of the volume slider.
  if(this.ambience && this.ambientBus){
   const old=this.ambience, bus=this.ambientBus;
   ramp(bus,0);
   old.onended=()=>{old.disconnect();bus.disconnect()};
   old.stop(end);
  }
  this.ambience=undefined;this.ambientBus=undefined;this.ambienceId=id;
  const source=id && this.foley?.source(id,true);
  if(!source)return;
  const bus=this.c.createGain();
  bus.gain.value=0;
  ramp(bus,level);
  source.connect(bus);bus.connect(this.ambienceGain);
  source.start();this.ambience=source;this.ambientBus=bus;
 }
 private room?:AudioBufferSourceNode;private roomGain?:GainNode;
 private hearth?:AudioBufferSourceNode;private hearthGain?:GainNode;
 start(src?:string,host?:HTMLElement,extra?:Record<string,string>,base=this.base,held=false){this.base=base;this.held=held;try{this.c??=new AudioContext();this.foley=new InnFoley(this.c,extra);this.ready=this.foley.ready.then(()=>{if(this.disposed)return;if(this.room){this.room.stop();this.room=undefined;this.roomTone(true);}if(this.hearth){this.hearth.stop();this.hearth=undefined;this.fireplace(true);}});this.musicGain=this.c.createGain();this.ambienceGain=this.c.createGain();this.ambienceGain.gain.value=.22;this.ambienceGain.connect(this.c.destination);this.fxGain=this.c.createGain();this.musicGain.gain.value=.12;this.fxGain.gain.value=.22;this.musicGain.connect(this.c.destination);this.fxGain.connect(this.c.destination);void this.c.resume().catch(()=>{});this.timer=window.setInterval(()=>this.tick(),600);if(src){const a=new Audio(src);a.className="spatial-bgm";a.loop=true;a.preload="auto";a.hidden=true;this.track=a;this.trackGain=this.c.createGain();this.trackGain.gain.value=base.music;this.trackSource=this.c.createMediaElementSource(a);this.trackSource.connect(this.trackGain);this.trackGain.connect(this.c.destination);host?.append(a);a.onerror=()=>{if(this.track!==a)return;a.pause();a.remove();this.track=undefined;};if(!held)void a.play().catch(()=>{});}}catch{}}
 changeTrack(src:string){
  const track=this.track;
  if(!track || track.src===new URL(src,document.baseURI).href)return;
  track.src=src;
  if(!this.held&&!document.hidden)void track.play().catch(()=>{});
 }
 restart(){if(this.track){this.track.currentTime=0;void this.track.play().catch(()=>{});}}
 private tone(hz:number,duration:number,level:number,destination:GainNode,type:OscillatorType='sine',delay=0){const c=this.c;if(!c)return;const t=c.currentTime+delay,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.value=hz;o.connect(g);g.connect(destination);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+duration);if(destination===this.fxGain)this.effects.add(o);o.start(t);o.stop(t+duration+.04);o.onended=()=>{this.effects.delete(o);o.disconnect();g.disconnect()}}
 private tick(){if(!this.c||!this.musicGain||this.track||this.mood==='quiet')return;if(this.mood==='homecoming'){const melody=[67,69,72,71,67,64,65,69,67,64,62,60,64,67,69,67];const roots=[48,45,41,43];const i=this.beat++,hz=(n:number)=>440*2**((n-69)/12);if(i%4!==3)this.tone(hz(melody[i%16]),2.6,.13,this.musicGain,'sine');if(i%4===0){const r=roots[Math.floor(i/4)%4];this.tone(hz(r),3.5,.12,this.musicGain);this.tone(hz(r+7),3.2,.055,this.musicGain,'triangle');this.tone(hz(r+16),3,.04,this.musicGain);}return;}const notes=this.mood==='tense'?[45,52,53,52]:[60,64,67,71,62,65,69,72];const n=notes[this.beat++%notes.length],hz=(v:number)=>440*2**((v-69)/12);this.tone(hz(n),1.9,.15,this.musicGain,'triangle');if(this.beat%4===1){this.tone(hz(n-12),2.8,.17,this.musicGain);this.tone(hz(n-5),2.5,.06,this.musicGain)}}
 moodTo(mood:string){if(mood===this.mood)return;this.mood=mood;this.beat=0;clearInterval(this.timer);this.timer=window.setInterval(()=>this.tick(),mood==='homecoming'?900:600);this.level=mood==='quiet'?0:mood==='tense'?.45:1;this.mix();this.tick()}
 roomTone(enabled:boolean){const c=this.c;if(!c||!enabled||this.room)return;const recorded=this.foley?.source('room',true);if(recorded){this.roomGain??=c.createGain();this.roomGain.gain.value=this.muted?0:.05*this.levels.ambience/100;recorded.connect(this.roomGain);this.roomGain.connect(c.destination);recorded.start();this.room=recorded;return;}const buffer=c.createBuffer(1,c.sampleRate*6,c.sampleRate),data=buffer.getChannelData(0);let value=0;for(let i=0;i<data.length;i++){value=.992*value+.008*(Math.random()*2-1);data[i]=value}const source=c.createBufferSource(),gain=c.createGain();source.buffer=buffer;source.loop=true;gain.gain.value=this.muted?0:.05*this.levels.ambience/100;source.connect(gain);gain.connect(c.destination);source.start();this.room=source;this.roomGain=gain;}
 private mix(){if(!this.c)return;if(this.track)this.track.muted=this.muted;this.trackGain?.gain.setTargetAtTime(this.muted?0:this.base.music*this.level,this.c.currentTime,.35);this.musicGain?.gain.setTargetAtTime(this.muted?0:.12*this.level*this.levels.music/100,this.c.currentTime,.35);this.effectLevels()}
 fireplace(enabled:boolean){const c=this.c;if(!c)return;if(!enabled){this.hearth?.stop();this.hearth=undefined;return}if(this.hearth)return;const recorded=this.foley?.source('hearth',true);if(recorded){this.hearthGain??=c.createGain();this.hearthGain.gain.value=this.muted?0:.04*this.levels.ambience/100;recorded.connect(this.hearthGain);this.hearthGain.connect(c.destination);recorded.start();this.hearth=recorded;return;}const buffer=c.createBuffer(1,c.sampleRate*4,c.sampleRate),data=buffer.getChannelData(0);let low=0;for(let i=0;i<data.length;i++){low=.96*low+.04*(Math.random()*2-1);data[i]=low*.8+(Math.random()<.00006?.35:0)}const source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();source.buffer=buffer;source.loop=true;filter.type='lowpass';filter.frequency.value=1700;gain.gain.value=this.muted?0:.04*this.levels.ambience/100;source.connect(filter);filter.connect(gain);gain.connect(c.destination);source.start();this.hearth=source;this.hearthGain=gain;}
 duck(level:number,fadeMs=0){
  this.level=Math.max(0,Math.min(1,level));
  if(!this.c)return;
  const now=this.c.currentTime;
  for(const [bus,gain] of [[this.trackGain,this.base.music],[this.musicGain,.12*this.levels.music/100]] as const){
   if(!bus)continue;
   bus.gain.cancelScheduledValues(now);
   if(fadeMs){
    bus.gain.setValueAtTime(bus.gain.value,now);
    bus.gain.linearRampToValueAtTime(this.muted?0:gain*this.level,now+fadeMs/1000);
   }
  }
  if(!fadeMs)this.mix();
 }
 silenceMusicNow(){
  this.duck(0);
  if(!this.c)return;
  for(const bus of [this.trackGain,this.musicGain]){
   bus?.gain.cancelScheduledValues(this.c.currentTime);
   bus?.gain.setValueAtTime(0,this.c.currentTime);
  }
 }
 cancelEffects(){for(const source of this.effects){try{source.stop()}catch{}}this.effects.clear()}
 toggle(){this.muted=!this.muted;this.mix();return this.muted}
 private noise(duration:number,frequency:number,level:number,delay=0){const c=this.c;if(!c||!this.fxGain)return;const data=c.createBuffer(1,Math.ceil(c.sampleRate*duration),c.sampleRate),a=data.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/a.length);const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();f.type='bandpass';f.frequency.value=frequency;f.Q.value=.6;g.gain.value=level;s.buffer=data;s.connect(f);f.connect(g);g.connect(this.fxGain);this.effects.add(s);s.start(c.currentTime+delay);s.onended=()=>{this.effects.delete(s);s.disconnect();f.disconnect();g.disconnect()}}
 sfx(id?:string){const g=this.fxGain;if(!g)return;const recorded=id?this.foley?.source(id):undefined;if(recorded){recorded.connect(g);this.effects.add(recorded);recorded.onended=()=>{this.effects.delete(recorded);recorded.disconnect();};recorded.start();return;}if(id==='lulu'){this.tone(960,.14,.075,g,'sine');this.tone(1320,.12,.05,g,'sine',.11);this.noise(.12,1800,.018,.03)}if(id==='ui')this.tone(900,.055,.035,g);if(id==='spoon'){this.tone(2200,.1,.10,g);this.tone(3100,.06,.035,g,'sine',.035)}if(id==='cup'){this.tone(1900,.22,.22,g);this.tone(2800,.15,.08,g,'sine',.035)}if(id==='cloth')this.noise(.28,1200,.12);if(id==='steps')for(let i=0;i<4;i++){this.tone(74,.13,.4,g,'sine',i*.25);this.noise(.1,450,.3,i*.25)}if(id==='door'){this.noise(.7,480,.3);this.tone(110,.3,.32,g,'triangle');this.noise(.18,180,.6,.55)}}
 visibility(hidden:boolean){if(this.track){if(hidden||this.held)this.track.pause();else void this.track.play().catch(()=>{});}if(!this.c)return;if(hidden)void this.c.suspend().catch(()=>{});else void this.c.resume().catch(()=>{})}
 dispose(){this.setAmbience();this.disposed=true;this.foley?.dispose();if(this.track){this.track.pause();this.track.removeAttribute("src");this.track.load();this.track.remove();this.track=undefined;}this.trackSource?.disconnect();this.trackGain?.disconnect();this.cancelEffects();this.room?.stop();this.room=undefined;this.hearth?.stop();this.hearth=undefined;clearInterval(this.timer);if(this.c)void this.c.close().catch(()=>{})}
}
