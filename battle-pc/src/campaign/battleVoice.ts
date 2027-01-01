import {fieldOutput} from './fieldAudio';
import cues from './voiceCues.json';
import sortie from './sortieCues.json';

import exchanges from './exchangeCues.json';

const dialogueBank = new URL('../../assets/audio/voice/battle-exchanges-drama3.mp3',import.meta.url).href;
const calls = new URL('../../assets/audio/voice/ally-fallen.mp3',import.meta.url).href;
export type DialogueCue = {start:number; duration:number; text:string; call?:boolean; drama?:boolean; gate?:boolean; mood?:string};
type DialogueKind = 'assist'|'guard'|'rescue'|'victory'|'wounded';
const dialogue:Record<string,Partial<Record<DialogueKind,DialogueCue>>>=exchanges;
export function dialogueCue(id:string, kind:DialogueKind) {
  return dialogue[id==='celia'?'rosa':id]?.[kind];
}

type Hero = keyof typeof cues;
type Line = keyof typeof cues.lilia | 'heal' | 'relief';
type Lines = Partial<Record<Line, number[][]>>;
const bank = new URL('../../assets/audio/voice/combat-drama3.mp3', import.meta.url).href;

// Playback is independent of the battle RNG, history and save data.
// One voice at a time. Never queue an old line behind a newer action.
export class BattleVoice {
  private readonly recording = fetch(bank).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  private callsReady?:Promise<AudioBuffer|null>;
  private sortieReady?:Promise<AudioBuffer|null>;
  private optional=false;
  private dialogueReady?: Promise<AudioBuffer|null>;
  private gateReady?: Promise<AudioBuffer|null>;
  private dramaReady?: Promise<AudioBuffer|null>;
  private context?: AudioContext;
  private ready?: Promise<AudioBuffer | null>;
  private playing?: AudioBufferSourceNode;
  private next = 0;
  private generation = 0;
  private readonly previous = new Map<string, number>();

  constructor(private readonly onPlay?: (unit: string, event: Line) => void) {}

  unlock(context?: AudioContext, gate=false) {
    if (!context || this.context) return;
    this.context = context;
    if(gate)this.gateReady=fetch(new URL('../../assets/audio/voice/ep06-gate-drama3.mp3',import.meta.url))
      .then(r=>r.ok?r.arrayBuffer():null).then(data=>data?context.decodeAudioData(data):null).catch(()=>null);
    this.dramaReady=fetch(new URL('../../assets/audio/voice/field-drama3.mp3',import.meta.url))
      .then(r=>r.ok?r.arrayBuffer():null).then(data=>data?context.decodeAudioData(data):null).catch(()=>null);
    this.sortieReady=fetch(new URL('../../assets/audio/voice/sortie-drama3.mp3',import.meta.url))
      .then(r=>r.ok?r.arrayBuffer():null).then(data=>data?context.decodeAudioData(data):null).catch(()=>null);
    this.callsReady = fetch(calls).then(r=>r.ok?r.arrayBuffer():null)
      .then(data=>data?context.decodeAudioData(data):null).catch(()=>null);
    this.dialogueReady = fetch(dialogueBank).then(r=>r.ok?r.arrayBuffer():null)
      .then(data=>data?context.decodeAudioData(data):null).catch(()=>null);
    this.ready = this.recording.then(data => data ? context.decodeAudioData(data) : null).catch(() => null);
  }

  // Optional lines must yield immediately to voiced events and never replay after input.
  interruptAside(){
    if(this.optional)this.stop();
  }

  aside(first:keyof typeof sortie,second?:keyof typeof sortie,onStart?:(source:AudioBufferSourceNode)=>void){
    const ctx=this.context,token=this.generation;
    if(!this.sortieReady||!ctx||this.playing||document.hidden)return;
    this.optional=true;
    const start=sortie[first].start,last=sortie[second??first];
    const requested=performance.now();
    void this.sortieReady.then(buffer=>{
      if(!buffer||token!==this.generation||this.playing||ctx.state!=='running'||document.hidden||
        performance.now()-requested>240||document.querySelector('.meteor-cut, dialog[open], #battle-talk > :not([data-trigger="bridgeStart"])'))return;
      const source=this.play(ctx,buffer,start,last.start+last.duration-start);
      onStart?.(source);
    });
  }

  stop() {
    this.optional=false;
    this.generation++;
    this.playing?.stop();
    this.playing = undefined;
    this.next = 0;
  }

  speak(cue:DialogueCue) {
    this.stop();
    const ctx=this.context, token=this.generation;
    const bank=cue.gate?this.gateReady:cue.drama?this.dramaReady:cue.call?this.callsReady:this.dialogueReady;
    if (!ctx || !bank) return;
    void bank.then(buffer=>{
      if (token!==this.generation || !buffer || ctx.state!=='running' || document.hidden ||
          document.querySelector('#battle-talk > :not(.field-exchange), .meteor-cut, dialog[open]')) return;
      this.play(ctx,buffer,cue.start,cue.duration);
    });
  }

  private play(ctx:AudioContext,buffer:AudioBuffer,start:number,duration:number) {
    const voice=ctx.createBufferSource(), volume=ctx.createGain();
    voice.buffer=buffer;
    volume.gain.value=.88;
    voice.connect(volume).connect(fieldOutput(ctx));
    voice.onended=()=>{
      voice.disconnect();
      volume.disconnect();
      if (this.playing===voice) {this.playing=undefined;this.optional=false;}
    };
    voice.start(0,start,duration);
    this.playing=voice;
    this.next=ctx.currentTime+Math.max(1.25,duration+.36);
    return voice;
  }

  say(unit: string, event: Line, chance = 1) {
    this.interruptAside();
    const id = unit === 'celia' ? 'rosa' : unit;
    if (!Object.hasOwn(cues,id)) return;
    const lines: Lines = cues[id as Hero];
    const choices = lines[event], ctx = this.context;
    if (!choices || !ctx || !this.ready || this.playing || ctx.currentTime < this.next) return;
    const key = id + '/' + event;
    const last = this.previous.get(key);
    if (last !== undefined && Math.random() >= chance) return;
    const token = ++this.generation;
    const requested = performance.now();
    void this.ready.then(buffer => {
      if (token !== this.generation || !buffer || ctx.state !== 'running' ||
          performance.now()-requested > 300 || document.hidden ||
          document.querySelector('#battle-talk > *, .meteor-cut, dialog[open]')) return;
      const index = last === undefined ? 0 : (last + 1) % choices.length;
      if (!choices[index]) return;
      const [start, duration] = choices[index];
      this.play(ctx,buffer,start,duration);
      this.previous.set(key,index);
      this.onPlay?.(unit,event);
    });
  }
}
