/** Small original procedural score. No external music or voice recordings. */
export class AdvAudio {
 private volume=1;
 setLevels({music}:{music:number}){
  this.volume=music/100;
  if(this.master)this.master.gain.setTargetAtTime(this.muted?0:.17*this.volume,this.context!.currentTime,.05);
 }
 private context?:AudioContext;private master?:GainNode;private timer=0;private beat=0;private track='';muted=false;
 unlock(){try{this.context??=new AudioContext();if(!this.master){this.master=this.context.createGain();this.master.connect(this.context.destination);this.master.gain.value=.17}void this.context.resume()}catch{/* Reading remains available without audio hardware. */}}
 toggle(){this.muted=!this.muted;if(this.master)this.master.gain.setTargetAtTime(this.muted?0:.17*this.volume,this.context!.currentTime,.05);return this.muted}
 private note(f:number,length:number,level:number,type:OscillatorType='sine'){
  const c=this.context;if(!c||!this.master)return;const o=c.createOscillator(),g=c.createGain(),t=c.currentTime;o.type=type;o.frequency.value=f;o.connect(g);g.connect(this.master);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+length);o.start(t);o.stop(t+length+.03);o.onended=()=>{o.disconnect();g.disconnect()};
 }
 music(track:string|null){if(!track||track===this.track)return;this.track=track;this.beat=0;clearInterval(this.timer);const urgent=['urgent','battle','ominous'].includes(track);const notes=urgent?[50,57,60,57,48,55,59,55,46,53,57,53,45,52,57,60]:[60,64,67,72,59,62,67,71,57,60,64,69,55,59,62,67];
  const tick=()=>{const i=this.beat++;const midi=notes[i%notes.length];const hz=(n:number)=>440*2**((n-69)/12);this.note(hz(midi),urgent?.65:1.5,.23,'triangle');if(i%4===0){this.note(hz(midi-24),2,.2);this.note(hz(midi-12),2,.07)}if(urgent&&i%2===0)this.note(65,.12,.25,'sine')};tick();this.timer=window.setInterval(tick,track==='ominous'?650:urgent?290:460);
 }
 se(id:string|null){if(!id)return;const f:Record<string,number[]>={'draw-sword':[900,1400,2100],rustle:[190,240,170],growl:[60,53,46],footsteps:[95,90,95],'battle-start':[220,330,440,660]};for(const [i,n] of (f[id]||[700]).entries())this.note(n*(1+i*.003),.24+i*.12,.15,id==='growl'?'sawtooth':'triangle')}
 dispose(){clearInterval(this.timer);if(this.context)void this.context.close()}
}
