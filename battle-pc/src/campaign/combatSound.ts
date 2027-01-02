import {fieldOutput} from './fieldAudio';
import cues from './combatCues.json';

export type Cue = keyof typeof cues;
export type Sound = (cue: Cue, rate?: number, level?: number) => void;
const bank = new URL('../../assets/audio/sfx/combat.wav', import.meta.url).href;

// One short mono recording. Each [start, duration] pair is in source seconds.
// Share the user-unlocked context with the music, but bypass its temporary ducking.
export class CombatSound {
  private context?: AudioContext;
  private buffer?: AudioBuffer;
  private ready?: Promise<void>;
  private recording = fetch(bank).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);

  load(context?: AudioContext) {
    if (!context || this.context) return;
    this.context = context;
    this.ready = this.recording.then(async data => {
      if (data) this.buffer = await context.decodeAudioData(data);
    }).catch(() => { /* Silence must not interrupt the action. */ });
  }

  play: Sound = (cue, rate = 1, level = 1) => {
    const ctx = this.context;
    if (!ctx) return;
    // A rehearsal may start on the very first click, during decoding.
    if (!this.buffer) {
      const requested = performance.now();
      void this.ready?.then(() => {
        if (this.buffer && performance.now() - requested < 85) this.play(cue, rate, level);
      });
      return;
    }
    if (ctx.state !== 'running') return;
    const [start, duration] = cues[cue];
    const voice = ctx.createBufferSource(), gain = ctx.createGain();
    voice.buffer = this.buffer;
    voice.playbackRate.value = rate;
    gain.gain.value = .65 * level;
    voice.connect(gain).connect(fieldOutput(ctx));
    voice.onended = () => { voice.disconnect(); gain.disconnect(); };
    voice.start(0, start, duration);
  };

  defeat(id: string) {
    const bear = id === 'armor' || id === 'ingrid';
    if (id === 'archer' || id === 'sniper' || id === 'greta') this.play('hawk');
    else if (id === 'knight' || id === 'margit') this.play('shield',.75);
    else if (bear || id === 'berserker') this.play('bear');
    else if (id === 'sieglinde') this.play('pounce',.9,.6);
    else this.play('wolf', id === 'merc' || id === 'vera' ? 1.18 : 1);
    this.play('fade', bear ? .83 : 1, .7);
  }

  // A muted response from the far side of the field, separate from the
  // actual attack cue. The ambience bus can fade even a scheduled tail.
  distant(output: GainNode, side: number) {
    const ctx=this.context;
    if (!ctx || ctx.state!=='running' || !this.buffer) return;
    const filter=ctx.createBiquadFilter(), pan=ctx.createStereoPanner();
    filter.type='lowpass';
    filter.frequency.value=1450;
    pan.pan.value=side*.56;
    filter.connect(pan).connect(output);
    for (const cue of ['blade','shield'] as const) {
      const source=ctx.createBufferSource();
      source.buffer=this.buffer;
      source.playbackRate.value=cue==='blade' ? .83 : .74;
      source.connect(filter);
      const [start,duration]=cues[cue];
      source.start(ctx.currentTime+(cue==='blade' ? .19 : .46),start,duration);
    }
  }
}
