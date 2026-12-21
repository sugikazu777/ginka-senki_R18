import type {StageBgm} from '../s01/bgm';
import './meteor.css';

const movieUrl = new URL('../../assets/video/arts/mina-meteor.mp4', import.meta.url).href;
const impactUrl = new URL('../../assets/audio/sfx/arts/meteor-impact.wav', import.meta.url).href;
const ramp = (t: number, start: number, length: number) =>
  Math.min(1, Math.max(0, (t - start) / length));

// Follow the video clock, including buffering. The normal battle loop never stops.
export function meteorGain(t: number) {
  const db = -5 * ramp(t, 4.75, 1.3) - 6 * ramp(t, 7.08, .21) + 11 * ramp(t, 7.48, 1.38);
  return 10 ** (db / 20);
}

export async function playMeteor(archer: HTMLElement | null, bgm: StageBgm, muted: boolean) {
  const impact = muted ? undefined : new Audio(impactUrl);
  if (impact) impact.volume = .72;
  const dialog = document.createElement('dialog');
  dialog.className = 'meteor-cut';
  dialog.setAttribute('aria-label', 'ミーナの奥義　流星一閃');
  dialog.innerHTML = `
    <div class="meteor-frame">
      <video playsinline disablepictureinpicture></video>
      <div class="meteor-title"><small>ミーナ　奥義</small>流星一閃</div>
      <div class="meteor-line">……逃がさないよ。</div>
      <button type="button" aria-label="演出をスキップ">スキップ »</button>
    </div>`;
  const movie = dialog.querySelector('video')!;
  movie.muted = muted;
  movie.volume = .86;
  const halo = archer?.animate([
    { filter: 'brightness(1)' },
    { filter: 'brightness(1.5) drop-shadow(0 0 18px #8affcf)' },
  ], {duration: 300, fill: 'forwards'});
  document.body.append(dialog);
  let timer = 0, frame = 0;
  try {
    const played = await new Promise<boolean>(resolve => {
      const skip = () => resolve(true);
      const fallback = () => resolve(false);
      dialog.querySelector('button')!.onclick = skip;
      dialog.oncancel = e => { e.preventDefault(); skip(); };
      dialog.onkeydown = e => e.stopPropagation();
      movie.onended = skip;
      movie.onerror = fallback;
      const update = () => {
        const t = movie.currentTime;
        bgm.setDucking(meteorGain(t));
        dialog.classList.toggle('speaking', t >= 1.38 && t < 2.84);
        dialog.classList.toggle('firing', t >= 7.32 && t < 7.48);
        frame = requestAnimationFrame(update);
      };
      movie.onplaying = () => {
        if (frame) return;
        clearTimeout(timer);
        timer = window.setTimeout(fallback, 16000);
        dialog.classList.add('playing');
        update();
      };
      dialog.showModal();
      timer = window.setTimeout(fallback, 4500);
      movie.src = movieUrl;
      void movie.play().catch(fallback);
    });
    return {played, impact};
  } finally {
    movie.onplaying = null;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    halo?.cancel();
    bgm.setDucking(1);
    movie.pause();
    movie.removeAttribute('src');
    movie.load();
    dialog.close();
    dialog.remove();
  }
}
