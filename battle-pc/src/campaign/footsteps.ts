import {fieldOutput} from './fieldAudio';
// The bank holds three different takes per sound, padded to 375 ms each.
// Leave a silent guard interval between slices.
const slots = ['grass','stone','wood','water','lilia','mina','elis','fiona','rosa','serena'] as const;
type Sample = typeof slots[number];
type Surface = 'grass'|'stone'|'wood'|'water';
type Hero = Exclude<Sample,Surface>;

// The two bridges in chapters four and thirteen share the same LAB terrain code.
export function footing(stage: number, code: string, y: number): Surface {
  if (stage === 10 && (code === 'B' || code === 'r' || code === 'H')) return 'stone';
  if (code === 'B') {
    const stone = (stage === 3 && y === 2) || (stage === 12 && y === 4);
    return stone ? 'stone' : 'wood';
  }
  if (code === 'W' || (code === 'O' && (stage === 4 || stage === 5 || stage === 7 || stage === 9 || stage === 12))) return 'water';
  if ((stage === 6 || stage === 7) && code === 'r') return 'stone';
  if ((stage === 5 || stage === 10) && code === '_') return 'grass';
  if (code === '_' || code === 'T' || code === 'M' || (code === 'O' && stage === 2)) return 'stone';
  return 'grass';
}

// Boot gain, equipment gain, pitch and delay of the trailing gear in seconds.
const gait: Record<Hero, [number,number,number,number]> = {
  lilia:  [.21,.12,1.02,.036],
  mina:   [.16,.12,1.10,.052],
  elis:   [.14,.11,1.04,.068],
  fiona:  [.27,.17, .87,.041],
  rosa:   [.24,.14, .96,.059],
  serena: [.12,.10,1.03,.073],
};

export class Footsteps {
  private buffer?: AudioBuffer;
  private take = 0;

  async load(ctx: AudioContext) {
    try {
      const response = await fetch(new URL('../../assets/audio/sfx/footsteps.wav',import.meta.url));
      if (response.ok) this.buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    } catch {
      // Never wait for a late footstep or block movement on a missing file.
    }
  }

  play(ctx: AudioContext, id: string, surface: Surface, step: number) {
    const buffer = this.buffer;
    if (!buffer || ctx.state !== 'running' || document.hidden || !Object.hasOwn(gait,id)) return;
    const hero = id as Hero;
    const [boot,gear,pitch,lag] = gait[hero];
    const take = this.take++ % 3;
    const now = ctx.currentTime;
    const sound = (sample: Sample, index: number, level: number, speed: number, delay: number) => {
      const src = ctx.createBufferSource(), gain = ctx.createGain();
      src.buffer = buffer;
      src.playbackRate.value = speed;
      gain.gain.value = level;
      src.connect(gain).connect(fieldOutput(ctx));
      src.start(now+delay, (slots.indexOf(sample)*3+index)*.375, .34);
      src.onended = () => { src.disconnect(); gain.disconnect(); };
    };
    const accent = step%2 ? 1 : .9;
    sound(surface, take, boot*accent, pitch*(step%2 ? 1 : .974), 0);
    const gearPitch = hero === 'fiona' ? .77 : hero === 'lilia' ? .92 : 1;
    sound(hero, (take+1)%3, gear*accent, gearPitch*(step%2 ? 1 : .96), lag);
  }
}
