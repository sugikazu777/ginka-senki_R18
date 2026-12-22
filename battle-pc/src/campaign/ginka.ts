import type {StageBgm} from '../s01/bgm';
import {playArtMovie, ramp} from './artMovie';
import './ginka.css';

// 銀花流星 C. tools/battle/ginka_lily.py composites at 48 fps on the original A timeline.
const movieUrl = new URL('../../assets/video/arts/ginka-meteor.mp4', import.meta.url).href;
const lilia = new URL('../../assets/video/arts/ginka-lilia.mp4', import.meta.url).href;
const mina = new URL('../../assets/video/arts/ginka-mina.mp4', import.meta.url).href;

export function playGinka(actor: HTMLElement | null, bgm: StageBgm, muted: boolean, followUp: boolean) {
  return playArtMovie({
    id: 'ginka', duo: true, hero: 'リリア ＆ ミーナ', title: ['銀花', '流星'], movieUrl,
    lines: [
      {start: .05, end: 1.52, text: 'リリア、いつもの！'},
      {start: 1.57, end: 2.19, text: 'うん！'},
    ],
    // A lethal first arrow returns directly to the board before Lilia jumps.
    endAt: followUp ? undefined : 4.24,
    call: followUp ? 4.32 : 2.36, finish: followUp ? 5.08 : 2.84,
    flash: followUp ? 5.47 : 4.12, titleEnd: followUp ? 5.85 : 4.08,
    gain: t => .42 + .24 * ramp(t, 1.88, .48) - .34 * ramp(t, 3.94, .4) + .68 * ramp(t, 5.86, .79),
  }, actor, bgm, muted);
}

export async function showGinkaReply(host: HTMLElement, bgm: StageBgm, muted: boolean) {
  const pair = document.createElement('div');
  pair.className = 'ginka-reply';
  const stop = new AbortController();
  const skip = () => stop.abort();
  const escape = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); skip(); }
  };
  const panel = (name: string, src: string, line: string) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', name + 'のカットインを閉じる');
    button.innerHTML = `<video playsinline disablepictureinpicture></video><span><b>${name}</b><span class="reply-line">${line}</span></span>`;
    button.onclick = skip;
    pair.append(button);
    const v = button.querySelector('video')!;
    v.muted = muted;
    v.volume = .9;
    v.src = src;
    return v;
  };
  const praise = panel('リリア', lilia, 'さすが、ミーナ！');
  const smile = panel('ミーナ', mina, 'えへへっ');
  smile.ontimeupdate = () => {
    if (smile.currentTime >= .9) pair.classList.add('laughing');
  };
  function play(clip: HTMLVideoElement) {
    return new Promise<void>(resolve => {
      const timer = window.setTimeout(skip, 4000);
      const finish = () => { clearTimeout(timer); resolve(); };
      stop.signal.addEventListener('abort', finish, {once:true});
      clip.onplaying = () => clip.parentElement!.classList.add('shown');
      clip.onended = finish;
      clip.onerror = skip;
      void clip.play().catch(skip);
    });
  }
  host.append(pair);
  window.addEventListener('keydown', escape, true);
  try {
    if (!muted) bgm.setDucking(.47);
    await play(praise);
    if (stop.signal.aborted) return;
    pair.classList.add('answering');
    await play(smile);
    if (stop.signal.aborted) return;
    await pair.animate([{opacity:1}, {opacity:0}], {duration:200, fill:'forwards'}).finished;
  } finally {
    window.removeEventListener('keydown', escape, true);
    praise.pause();
    smile.pause();
    pair.remove();
    bgm.setDucking(1);
  }
}
