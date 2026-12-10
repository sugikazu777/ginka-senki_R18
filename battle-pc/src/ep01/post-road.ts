import rows from './post-road.json';
import type {Beat, Cue, SpatialScene} from '../adv/spatial/types';

const media = import.meta.glob('../../assets/events/{ep01-post-road,ep01-pre-road}/*', {
  eager: true, query: '?url', import: 'default',
}) as Record<string, string>;
function url(file: string) {
  const key = file.startsWith('../') ? file.slice(3) : 'ep01-post-road/' + file;
  return media['../../assets/events/' + key];
}

const wagonStops = [...rows.filter(row => row.no > 43 && row.no < 49).map(row => row.start!), 20];

export function postRoadScene(): SpatialScene {
  const soundFiles: Record<string, string> = {};
  const titles = [1, 35, 40, 61, 70, 78];
  const playerName = localStorage.getItem('ginka.playerName')?.trim() || '従者';
  const letterVoice = localStorage.getItem('ginka.ep01.letterVoice') !== 'off';
  let location = '';
  const beats: Beat[] = rows.map(row => {
    if (titles.includes(row.no)) location = row.text;
    const actions: Cue[] = [];
    if (row.music) actions.push({at: 0, action: {type: 'musicTrack', src: url(row.music)}});
    for (const [i, name] of (row.effects ?? []).entries()) {
      if (!name) continue;
      const id = name.split('/').pop()!.split('_')[0];
      soundFiles[id] = url(name);
      actions.push({at: i * 300, action: {type: 'sound', value: id}});
    }
    if (row.no === 34) actions.push({at: 0, action: {type: 'fade', opacity: 1, duration: 600}});
    if (row.no === 35) actions.push({at: 0, action: {type: 'fade', opacity: 0, duration: 450}});
    return {
      id: 'post-' + row.no, group: Math.floor(row.no), text: row.text.replace('【プレイヤー名】', () => playerName), image: url(row.image), location, actions,
      captionCues: row.no === 63 && !letterVoice ? undefined : row.captionCues,
      speakerName: row.speaker, speaker: row.speaker || undefined,
      clip: row.clip ? {src: url(row.clip), startAt: row.start, allowManualPlay: true, syncAudio: true, audible: row.audio,
        cutEnds: row.no >= 43 && row.no < 49 ? wagonStops : undefined} : undefined,
      voice: row.voice && (row.no !== 63 || letterVoice) ? {src: url(row.voice), durationMs: row.voiceMs!} : undefined,
      timedCut: row.no === 12 || !!row.clip || !row.text || titles.includes(row.no),
      duration: row.duration ?? Math.max(1600, row.text.length * 80, (row.voiceMs ?? 0) + 400),
    };
  });
  return {title: '第1話　戦闘後・帰宿', background: beats[0].image!, music: url(rows[0].music!), actors: [], beats, soundFiles};
}
