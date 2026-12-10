import rows from './lilia-light.json';
import { SpatialPlayer } from '../adv/spatial/player';
import type { Beat, Cue } from '../adv/spatial/types';
import '../adv/returnMenu.css';
import './style.css';

import bgm03 from '../../assets/events/ep01-post-road/BGM-03_Claude_20261205-1.mp3?url';
import bgm06 from '../../assets/events/ep01-lilia-light/BGM-06_Claude_20261205-1.mp3?url';
import bgm10 from '../../assets/events/ep01-pre-road/BGM-10_Claude_20261204-1.mp3?url';
const music: Record<string, string> = {
  'BGM-03': bgm03,
  'BGM-06': bgm06,
  'BGM-10': bgm10,
};
const effects = import.meta.glob<string>('../../assets/events/ep01-lilia-light/SE-*_Claude_20261210-*.wav', {
  eager: true, query: '?url', import: 'default',
});
const soundFiles = Object.fromEntries(Object.entries(effects).map(([path, url]) =>
  [path.split('/').pop()!.split('_')[0], url]));

const voices = import.meta.glob('../../assets/events/ep01-lilia-light/VO_*.wav', {
  eager: true, query: '?url', import: 'default',
}) as Record<string, string>;

const files = import.meta.glob('../../assets/events/ep01-lilia-light/*.webp', {
  eager: true, query: '?url', import: 'default',
}) as Record<string, string>;
const pictures = new Map(Object.entries(files).map(([path, url]) =>
  [Number(path.match(/-No(\d+)_GPT_/)![1]), url] as const));

export async function playLiliaLight(): Promise<boolean> {
  const name = localStorage.getItem('ginka.playerName') || '従者';
  let image = pictures.get(1)!;
  const beats: Beat[] = [];
  for (const row of rows) {
    if ([42, 43, 44].includes(row.no)) continue;
    image = pictures.get(row.no === 71 ? 1 : row.no === 73 ? 67 : row.no) ?? image;
    const speaker = row.role.startsWith('従者') ? name : row.role === 'リリア' ? row.role : '';
    let text = row.text.replaceAll('【プレイヤー名】', name);
    if (row.no === 1) text = text.slice(4, -1);
    if (row.role === 'SE' || row.no === 41) text = '';
    const actions: Cue[] = [];
    if (row.music) actions.push({at: 0, action: {type: 'musicTrack', src: music[row.music]}});
    if (row.no === 10) actions.push({at: 0, action: {type: 'silenceMusicNow'}});
    if (row.volume !== undefined) actions.push({at: 0, action: {type: 'bgm', level: row.volume}});
    for (const [i, id] of (row.effects ?? []).entries()) {
      if (id === 'SE-105') actions.push({at: 0, action: {type: 'ambience', sound: id}});
      else actions.push({at: i * (row.no === 2 ? 1700 : 480), action: {type: 'sound', value: id}});
    }
    beats.push({
      id: 'lilia-light-' + row.no, group: row.no, image, speakerName: speaker, text,
      duration: Math.max(2400, text.length * 95),
      voice: row.voiceFile && row.voiceMs ? {
        src: voices['../../assets/events/ep01-lilia-light/' + row.voiceFile],
        durationMs: row.voiceMs,
      } : undefined,
      choices: row.no === 41 ? rows.filter(r => r.role === '選択肢').map(r => ({
        text: r.text.replace(/^選択肢[AB]：/, ''), disabled: r.no === 42, sound: r.effects?.[0],
      })) : undefined,
      actions,
    });
  }
  return new Promise(resolve => {
    const player = new SpatialPlayer({
      title: '第1話　リリアライト · 装備手入れ室', background: beats[0].image!, actors: [], beats, music: music['BGM-03'], soundFiles,
    }, {onClose: () => resolve(false), onEnd: () => resolve(true), onContinue: () => resolve(true)});
    player.root.classList.add('episode-one', 'pre-road');
    player.root.querySelector('.spatial-loading')!.textContent = '装備手入れ室を読み込み中…';
  });
}
