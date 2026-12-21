import cues from './voiceCues.json';

type Hero = keyof typeof cues;
type Line = keyof typeof cues.lilia | 'heal' | 'relief';
type Lines = Partial<Record<Line, number[][]>>;
const bank = new URL('../../assets/audio/voice/combat-drama3.mp3', import.meta.url).href;

// Playback is independent of the battle RNG, history and save data.
// One voice at a time. Never queue an old line behind a newer action.
export class BattleVoice {
  private readonly recording = fetch(bank).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  private context?: AudioContext;
  private ready?: Promise<AudioBuffer | null>;
  private playing?: AudioBufferSourceNode;
  private next = 0;
  private generation = 0;
  private readonly previous = new Map<string, number>();

  constructor(private readonly onPlay?: (unit: string, event: Line) => void) {}

  unlock(context?: AudioContext) {
    if (!context || this.context) return;
    this.context = context;
    this.ready = this.recording.then(data => data ? context.decodeAudioData(data) : null).catch(() => null);
  }

  stop() {
    this.generation++;
    this.playing?.stop();
    this.playing = undefined;
    this.next = 0;
  }

  say(unit: string, event: Line, chance = 1) {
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
      const [start, duration] = choices[index];
      const voice = ctx.createBufferSource(), volume = ctx.createGain();
      voice.buffer = buffer;
      volume.gain.value = .88;
      voice.connect(volume).connect(ctx.destination);
      voice.onended = () => {
        voice.disconnect();
        volume.disconnect();
        if (this.playing === voice) this.playing = undefined;
      };
      voice.start(0,start,duration);
      this.playing = voice;
      this.previous.set(key,index);
      this.next = ctx.currentTime + Math.max(1.25,duration+.36);
      this.onPlay?.(unit,event);
    });
  }
}
