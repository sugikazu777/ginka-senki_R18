import {fieldOutput} from './fieldAudio';
import {beds,cries} from './fieldCues.json';
import type {Unit} from '../engine/types';
import type {Atmosphere} from './fieldAtmosphere';
import type {CombatSound} from './combatSound';
import type {Phrase} from './battlePolish';
import {gameId} from './encounter';
import {Footsteps, footing} from './footsteps';

export function cryFor(units:Unit[],fallen:Unit):Phrase|undefined {
  const id=fallen.id==='celia'?'rosa':fallen.id;
  const cast=cries as Record<string,typeof cries.lilia>;
  for(const line of [cast[id],cries.help,cries.help2]) {
    if(!line) continue;
    const speaker=units.find(u=>u.team==='player' && u.alive && gameId(u.id)===gameId(line.id) && u.uid!==fallen.uid);
    if(speaker) return [speaker.id,{...line,call:true}];
  }
}

// All sounds use the game's unlocked context; the heartbeat and low rumble are non-musical effects.
export class FieldSound {
  private footsteps = new Footsteps();
  private context?:AudioContext;
  private ready?:Promise<void>;
  private bank?:AudioBuffer;
  private forest?:GainNode;
  private river?:GainNode;
  private rumble?:GainNode;
  private gust?:GainNode;
  private heartbeat?:number;
  private current?:Atmosphere;
  private far?:GainNode;
  private birds?:AudioBuffer;
  private calls?:GainNode;
  private calling?:AudioBufferSourceNode;
  private pendingCall=false;
  private lastClash=-Infinity;
  private side=1;
  private quiet=false;
  constructor(private stage:number){}
  load(ctx?:AudioContext) {
    if(!ctx || this.context) return;
    this.context=ctx;
    void this.footsteps.load(ctx);
    this.far=ctx.createGain();
    this.far.gain.value=0;
    this.far.connect(fieldOutput(ctx));
    this.calls=ctx.createGain();
    this.calls.gain.value=0;
    this.calls.connect(fieldOutput(ctx));
    this.mix();
    void fetch(new URL('../../assets/audio/sfx/ep01/birds.wav',import.meta.url))
      .then(r=>r.arrayBuffer()).then(b=>ctx.decodeAudioData(b)).then(buffer=>{
        this.birds=buffer;
        this.call();
      }).catch(()=>{});
    this.ready=fetch(new URL('../../assets/audio/sfx/field-air.mp3',import.meta.url))
      .then(r=>r.arrayBuffer()).then(b=>ctx.decodeAudioData(b)).then(buffer=>{
        if(ctx.state==='closed')return;
        this.bank=buffer;
        const loop=(cue:typeof beds.woods)=>{
          const src=ctx.createBufferSource(),gain=ctx.createGain();
          src.buffer=buffer;src.loop=true;src.loopStart=cue.start;src.loopEnd=cue.start+cue.duration;
          gain.gain.value=0;
          src.connect(gain).connect(fieldOutput(ctx));
          src.start(0,cue.start);
          return gain;
        };
        this.forest=loop(beds.woods);
        if(this.stage===2||this.stage===3)this.river=loop(beds.brook);
        const filter=ctx.createBiquadFilter();
        filter.type='lowpass';filter.frequency.value=110;
        const noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
        const a=noise.getChannelData(0);
        for(let i=0;i<a.length;i++) a[i]=Math.random()*2-1;
        const wind=ctx.createBufferSource();
        wind.buffer=noise;wind.loop=true;
        this.rumble=ctx.createGain();this.rumble.gain.value=0;
        wind.connect(filter).connect(this.rumble).connect(fieldOutput(ctx));
        const sweep=ctx.createBiquadFilter();
        sweep.type='bandpass';
        sweep.frequency.value=510;
        sweep.Q.value=.72;
        this.gust=ctx.createGain();
        this.gust.gain.value=0;
        wind.connect(sweep).connect(this.gust).connect(fieldOutput(ctx));
        wind.start();
        this.mix();
      }).catch(()=>{});
  }
  step(hero:string, code:string, y:number, step:number) {
    if (!this.context || this.quiet) return;
    this.footsteps.play(this.context,hero,footing(this.stage,code,y),step);
  }
  play(kind:'bell'|'bridge'|'rewind'){
    const ctx=this.context;
    if(!ctx)return;
    const requested=performance.now();
    void this.ready?.then(()=>{
      if(!this.bank || ctx.state!=='running' || performance.now()-requested>450 || document.hidden)return;
      const {start,duration}=kind==='bridge'?beds.bridge:beds.bell;
      const src=ctx.createBufferSource(),gain=ctx.createGain();
      gain.gain.value=kind==='bridge'?.32:.21;
      if(kind==='rewind'){
        const rate=this.bank.sampleRate;
        const b=ctx.createBuffer(1,Math.floor(rate*duration),rate);
        b.copyToChannel(this.bank.getChannelData(0).slice(Math.floor(start*rate),Math.floor(start*rate)+b.length).reverse(),0);
        src.buffer=b;
        src.playbackRate.value=1.4;
      } else src.buffer=this.bank;
      src.connect(gain).connect(fieldOutput(ctx));
      src.start(0,kind==='rewind'?0:start,duration);
    });
  }
  reset() {
    clearInterval(this.heartbeat);
    this.heartbeat=undefined;
    this.calling?.stop();
    this.calling=undefined;
    this.pendingCall=false;
    this.lastClash=-Infinity;
    this.current=undefined;
    this.side=1;
  }
  opening() { this.pendingCall=true;this.call(); }
  private call() {
    const ctx=this.context;
    if (!this.pendingCall || !ctx || !this.birds || !this.calls || this.quiet || ctx.state==='closed') return;
    this.pendingCall=false;
    if (document.hidden || this.current?.danger) return;
    this.calling?.stop();
    const voice=this.calling=ctx.createBufferSource();
    voice.buffer=this.birds;
    voice.playbackRate.value=this.current?.scene==='victory' ? .91 : 1;
    voice.connect(this.calls);
    voice.start(ctx.currentTime+.24);
  }
  clash(combat:CombatSound) {
    if (!this.far || this.quiet || document.hidden || this.current?.scene!=='melee') return;
    const now=performance.now();
    if (now-this.lastClash<3300) return;
    this.lastClash=now;
    combat.distant(this.far,this.side);
    this.side*=-1;
  }
  update(next:Atmosphere) {
    if (next.scene==='victory' && this.current && this.current.scene!=='victory') this.pendingCall=true;
    if (next.scene!=='calm' && next.scene!=='victory') this.pendingCall=false;
    this.current=next;
    this.mix();
  }
  hush(on:boolean) {this.quiet=on;this.mix();}
  private mix(){
    const ctx=this.context,s=this.current;
    if(!ctx||!s||ctx.state==='closed')return;
    const won=s.scene==='victory', boss=s.scene==='boss', melee=s.scene==='melee';
    const near=melee||boss||s.scene==='close';
    const distance=s.danger ? .36 : 1;
    const mix=(g:GainNode|undefined,v:number,time=.38)=>g?.gain.setTargetAtTime(this.quiet ? 0 : v,ctx.currentTime,this.quiet ? .07 : time);
    mix(this.forest,(won ? .18 : near ? .053 : .115)*distance);
    mix(this.river,.09*distance);
    mix(this.rumble,(boss ? .34 : near ? .17 : 0)*(s.danger ? .58 : 1),.19);
    mix(this.gust,(boss ? .19 : this.stage===2 && s.lastWatch ? .095 : 0)*distance,.24);
    mix(this.far,melee ? .14*distance : 0,.085);
    mix(this.calls,near||s.scene==='defeat' ? 0 : .108*distance,.12);
    this.call();
    const pulse=!this.quiet&&s.danger;
    if(!pulse){clearInterval(this.heartbeat);this.heartbeat=undefined;}
    else if(!this.heartbeat)this.heartbeat=window.setInterval(()=>{
      if(ctx.state!=='running'||document.hidden)return;
      for(const t of [ctx.currentTime,ctx.currentTime+.19]){
        const thump=ctx.createOscillator(),g=ctx.createGain();
        thump.frequency.setValueAtTime(92,t);thump.frequency.exponentialRampToValueAtTime(43,t+.14);
        g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.033,t+.016);g.gain.exponentialRampToValueAtTime(.0001,t+.16);
        thump.connect(g).connect(fieldOutput(ctx));
        thump.start(t);thump.stop(t+.17);
      }
    },1850);
  }
}
