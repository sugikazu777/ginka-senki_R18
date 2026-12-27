import {beds,cries} from './fieldCues.json';
import type {BattleState,Unit} from '../engine/types';
import type {Phrase} from './battlePolish';
import {inDanger} from './battlePolish';
import {gameId} from './encounter';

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
  private context?:AudioContext;
  private ready?:Promise<void>;
  private bank?:AudioBuffer;
  private forest?:GainNode;
  private river?:GainNode;
  private rumble?:GainNode;
  private gust?:GainNode;
  private heartbeat?:number;
  private current?:BattleState;
  private quiet=false;
  private end=false;
  constructor(private stage:number){}
  load(ctx?:AudioContext) {
    if(!ctx || this.context) return;
    this.context=ctx;
    this.ready=fetch(new URL('../../assets/audio/sfx/field-air.mp3',import.meta.url))
      .then(r=>r.arrayBuffer()).then(b=>ctx.decodeAudioData(b)).then(buffer=>{
        if(ctx.state==='closed')return;
        this.bank=buffer;
        const loop=(cue:typeof beds.woods)=>{
          const src=ctx.createBufferSource(),gain=ctx.createGain();
          src.buffer=buffer;src.loop=true;src.loopStart=cue.start;src.loopEnd=cue.start+cue.duration;
          gain.gain.value=0;
          src.connect(gain).connect(ctx.destination);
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
        wind.connect(filter).connect(this.rumble).connect(ctx.destination);
        if(this.stage===2){
          const sweep=ctx.createBiquadFilter();
          sweep.type='bandpass';
          sweep.frequency.value=510;
          sweep.Q.value=.72;
          this.gust=ctx.createGain();
          this.gust.gain.value=0;
          wind.connect(sweep).connect(this.gust).connect(ctx.destination);
        }
        wind.start();
        this.mix();
      }).catch(()=>{});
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
      src.connect(gain).connect(ctx.destination);
      src.start(0,kind==='rewind'?0:start,duration);
    });
  }
  update(s:BattleState,end=false) { this.current=s;this.end=end;this.mix(); }
  hush(on:boolean) {this.quiet=on;this.mix();}
  private mix(){
    const ctx=this.context,s=this.current;
    if(!ctx||!s||!this.forest)return;
    const allies=s.units.filter(u=>u.alive&&u.team==='player');
    const near=s.units.filter(u=>u.alive&&u.team==='enemy'&&allies.some(a=>Math.abs(a.x-u.x)+Math.abs(a.y-u.y)<=3));
    const won=this.end||!!s.result;
    const tense=won?0:near.some(u=>u.boss)?2:near.length?1:0;
    const mix=(g:GainNode|undefined,v:number)=>g?.gain.setTargetAtTime(this.quiet?0:v,ctx.currentTime,this.quiet?.07:.48);
    mix(this.forest,won?.18:tense?.045:.115);
    mix(this.river,.09);
    mix(this.rumble,tense*.18);
    mix(this.gust,!won && s.turn===s.stage.turns ? .095 : 0);
    const pulse=!won&&!this.quiet&&allies.some(a=>inDanger(a.hp,a.maxhp));
    if(!pulse){clearInterval(this.heartbeat);this.heartbeat=undefined;}
    else if(!this.heartbeat)this.heartbeat=window.setInterval(()=>{
      if(ctx.state!=='running'||document.hidden)return;
      for(const t of [ctx.currentTime,ctx.currentTime+.19]){
        const thump=ctx.createOscillator(),g=ctx.createGain();
        thump.frequency.setValueAtTime(92,t);thump.frequency.exponentialRampToValueAtTime(43,t+.14);
        g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.033,t+.016);g.gain.exponentialRampToValueAtTime(.0001,t+.16);
        thump.connect(g).connect(ctx.destination);
        thump.start(t);thump.stop(t+.17);
      }
    },1850);
  }
}
