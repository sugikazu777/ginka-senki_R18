import type {StageBgm} from '../s01/bgm';
import './artMovie.css';

type ArtMovie = {
  id: 'meteor' | 'rally' | 'bulwark' | 'sanctuary' | 'ginka';
  duo?: boolean;
  endAt?: number;
  hero: string;
  title: [string, string];
  movieUrl: string;
  lines: {start: number; end: number; text: string}[];
  call: number;
  finish: number;
  flash: number;
  titleEnd: number;
  gain: (t: number) => number;
};

export const ramp = (t: number, start: number, length: number) =>
  Math.min(1, Math.max(0, (t - start) / length));

// All cues follow the media clock so buffering also pauses the choreography.
export async function playArtMovie(cut: ArtMovie, actor: HTMLElement | null, bgm: StageBgm, muted: boolean) {
  const dialog = document.createElement('dialog');
  dialog.className = `art-movie ${cut.id}-cut`;
  const kind = cut.duo ? '合体奥義' : '奥義';
  dialog.setAttribute('aria-label', cut.hero + 'の' + kind + '　' + cut.title.join(''));
  dialog.innerHTML = `
    <div class="art-frame">
      <video playsinline disablepictureinpicture></video>
      <div class="art-movie-title"><small>${cut.hero}　${kind}</small>${cut.title[0]}<span>${cut.title[1]}</span></div>
      <div class="art-line"></div>
      <button type="button" aria-label="演出をスキップ">スキップ »</button>
    </div>`;
  const movie = dialog.querySelector('video')!;
  const subtitle = dialog.querySelector('.art-line')!;
  movie.muted = muted;
  movie.volume = .86;
  const halo = actor?.animate([
    { filter: 'brightness(1)' },
    { filter: 'brightness(1.5) drop-shadow(0 0 18px #8affcf)' },
  ], {duration: 300, fill: 'forwards'});
  document.body.append(dialog);
  let timer = 0, frame = 0;
  try {
    // Both outcomes suppress the fallback banner. Only a full viewing gets an encore.
    const played = await new Promise<'ended' | 'skipped' | false>(resolve => {
      const skip = () => resolve('skipped');
      const fallback = () => resolve(false);
      dialog.querySelector('button')!.onclick = skip;
      dialog.oncancel = e => { e.preventDefault(); skip(); };
      dialog.onkeydown = e => e.stopPropagation();
      movie.onended = () => resolve('ended');
      movie.onerror = fallback;
      const update = () => {
        const t = movie.currentTime;
        if (cut.endAt !== undefined && t >= cut.endAt) { resolve('ended'); return; }
        bgm.setDucking(cut.gain(t));
        const line = cut.lines.find(({start, end}) => t >= start && t < end);
        if (line && subtitle.textContent !== line.text) subtitle.textContent = line.text;
        dialog.classList.toggle('speaking', !!line);
        dialog.classList.toggle('calling', t >= cut.call && t < cut.titleEnd);
        dialog.classList.toggle('finishing', t >= cut.finish && t < cut.titleEnd + .2);
        dialog.classList.toggle('firing', t >= cut.flash && t < cut.flash + .16);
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
      movie.src = cut.movieUrl;
      void movie.play().catch(fallback);
    });
    return played;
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
