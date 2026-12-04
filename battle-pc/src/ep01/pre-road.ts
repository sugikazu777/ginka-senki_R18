import rows from './pre-road.json';
import type {Beat, Cue, SpatialScene} from '../adv/spatial/types';

const files = import.meta.glob('../../assets/events/ep01-pre-road/*', {
  eager: true, query: '?url', import: 'default',
}) as Record<string, string>;
const url = (name: string) => files['../../assets/events/ep01-pre-road/' + name];
const music = (id: string) => url('BGM-' + id + '_Claude_20261204-1.mp3');

export function preRoadScene(): SpatialScene {
  const soundFiles: Record<string, string> = {};
  let location = rows[0].text;
  const beats: Beat[] = rows.map(row => {
    const {no} = row;
    const actions: Cue[] = [];
    const cue = (action: Cue['action'], at = 0) => actions.push({at, action});
    const title = [1, 15, 21, 40].includes(no);
    if (title) location = row.text;
    for (const [index, effect] of row.effects.entries()) {
      const id = effect.split('_')[0];
      soundFiles[id] = url(effect);
      if (['SE-21', 'SE-22', 'SE-30', 'SE-43'].includes(id)) cue({type: 'ambience', sound: id});
      else if (no === 55 && id === 'SE-16') cue({type: 'sound', value: id}, 985);
      else if (no === 56 && id === 'SE-17') cue({type: 'sound', value: id}, 360);
      else if (no === 26) cue({type: 'sound', value: id}, id === 'SE-15' ? 1800 : 3100);
      else cue({type: 'sound', value: id}, index * (no === 44 ? 2300 : 360));
    }
    if (no === 1 || no === 21 || no === 40 || no === 55) {
      const id = no === 1 ? '01' : no === 21 ? '04' : no === 40 ? '10' : '09';
      cue({type: 'musicTrack', src: music(id)});
      cue({type: 'bgm', level: 1});
    }
    if ([13, 21, 39, 55].includes(no)) cue({type: 'ambience'});
    if (no === 35) {
      cue({type: 'bgm', level: 0.65});
      cue({type: 'layer', id: 'rockyRidge', visible: true}, Math.round((row.voiceMs ?? 5000) * 0.35));
    }
    if (no === 36) cue({type: 'layer', id: 'rockyRidge', visible: false});
    if (no === 39) cue({type: 'silenceMusicNow'}, Math.round((row.voiceMs ?? 3000) * 0.7));
    if (no === 52) cue({type: 'bgm', level: 0});
    if (no === 56) cue({type: 'fade', opacity: 1, duration: 500}, 450);
    return {
      id: 'road-' + no, image: url(no === 26 && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'mina-rooftop-call.webp' : row.image), location, text: row.text,
      speaker: row.speaker, speakerName: row.speaker,
      voice: row.voice ? {src: url(row.voice), durationMs: row.voiceMs!} : undefined,
      clip: row.video ? {src: url(row.video), loop: row.loop, allowManualPlay: true, syncAudio: no === 55} : undefined,
      timedCut: (!row.text && no !== 2) || title,
      duration: Math.max((row.videoMs ?? 0) * (no === 2 ? 2 : 1), (row.voiceMs ?? 0) + 500, row.text.length * 75, title ? 2300 : 1600),
      actions,
    };
  });
  return {title: '第1話　戦闘前・街道', background: beats[0].image!, music: music('01'),
    actors: [], beats, soundFiles, layers: [{id: 'rockyRidge', src: url(rows.find(row => row.cutaway)!.cutaway!)}]};
}
