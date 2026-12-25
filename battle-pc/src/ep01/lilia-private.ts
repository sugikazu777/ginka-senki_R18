import rows from './lilia-private.json';
import { SpatialPlayer } from '../adv/spatial/player';
import type { Beat, Cue } from '../adv/spatial/types';
import './style.css';

const imports = import.meta.glob<string>('../../assets/events/ep01-lilia-private/*', {
  eager: true, query: '?url', import: 'default',
});
const assets = Object.fromEntries(Object.entries(imports).map(([path, url]) => [path.split('/').pop()!, url]));

export async function playLiliaPrivate(): Promise<boolean> {
  const name = localStorage.getItem('ginka.playerName') || '従者';
  const choices = rows.filter(row => row.role === '選択肢').map(row => ({
    text: row.text.replace(/^選択肢[AB]：/, ''), disabled: row.no === 30,
  }));
  const beats: Beat[] = [];
  for (const row of rows) {
    if (row.role === '選択肢' || row.no === 32) continue;
    const actions: Cue[] = [];
    if (row.music) actions.push({at: 0, action: {type: 'musicTrack', src: assets[row.music]}});
    if (row.effect) actions.push({at: 0, action: {type: 'sound', value: row.effect.replace(/\.wav$/, '')}});
    if (row.no === 137) {
      actions.push({at: 0, action: {type: 'fade', opacity: 1, duration: 0}});
      actions.push({at: 50, action: {type: 'fade', opacity: 0, duration: 850}});
    }
    const text = row.text.replaceAll('【プレイヤー名】', name)
      .replace(/^（(?:背景|ト書き|演出)：(.+)）$/, '$1');
    beats.push({
      id: 'lilia-private-' + row.no, group: row.no, image: assets[row.image],
      text: row.role === 'SE' || row.no === 29 ? '' : text,
      speakerName: row.role === 'リリア' ? 'リリア' : row.role.startsWith('従者') ? name : '',
      duration: Math.max(2400, text.length * 95),
      voice: row.voice ? {src: assets[row.voice], durationMs: row.voiceMs!} : undefined,
      choices: row.no === 29 ? choices : undefined, actions,
    });
  }
  return new Promise(resolve => {
    const player = new SpatialPlayer({
      title: '第1話　リリアの私室', background: beats[0].image!, actors: [], beats,
      soundFiles: Object.fromEntries(rows.filter(row => row.effect).map(row => [row.effect!, assets[row.effect!]])),
      music: assets[rows[0].music!],
    }, {readingLabel:'第一話　私室',onClose: () => resolve(false), onEnd: () => resolve(true), onContinue: () => resolve(true)});
    player.root.classList.add('episode-one', 'pre-road');
    player.root.querySelector('.spatial-background')!.setAttribute('alt', '銀の小鹿亭、リリアの私室');
    player.root.querySelector('.spatial-loading')!.textContent = 'リリアの私室を読み込み中…';
  });
}
