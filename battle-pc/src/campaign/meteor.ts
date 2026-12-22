import type {StageBgm} from '../s01/bgm';
import {playArtMovie, ramp} from './artMovie';

const movieUrl = new URL('../../assets/video/arts/mina-meteor.mp4', import.meta.url).href;
const winkUrl = new URL('../../assets/video/arts/mina-meteor-wink.mp4', import.meta.url).href;
const impactUrl = new URL('../../assets/audio/sfx/arts/meteor-impact.wav', import.meta.url).href;

// C案 (24 fps): draw → slow motion at frame 146 → release at 200 → flight at 202.
const release = 200 / 24;
const lines = [
  {start: 1.38, end: 2.84, text: '……逃がさないよ。'},
];

// Follow the video clock, including buffering. The normal battle loop never stops.
export function meteorGain(t: number) {
  const db = -4 * ramp(t, 0, .18) - 7 * ramp(t, 5.74, .54)
    + 7 * ramp(t, release, .82) + 4 * ramp(t, 9.10, .21);
  return 10 ** (db / 20);
}

export async function playMeteor(archer: HTMLElement | null, bgm: StageBgm, muted: boolean) {
  const impact = muted ? undefined : new Audio(impactUrl);
  if (impact) impact.volume = .72;
  const played = await playArtMovie({
    id: 'meteor', hero: 'ミーナ', title: ['流星', '一閃'], movieUrl, lines,
    call: 6.24, finish: 7.67, flash: release, titleEnd: release + .22, gain: meteorGain,
  }, archer, bgm, muted);
  return {played, impact, wink: played === 'ended'};
}

export async function showMeteorWink(talkBox: HTMLElement, bgm: StageBgm, muted: boolean) {
  const bubble = document.createElement('button');
  bubble.type = 'button';
  bubble.className = 'battle-bubble meteor-wink';
  bubble.setAttribute('aria-label', 'ミーナ「どう？　すごいでしょ！」を閉じる');
  bubble.innerHTML = `
    <video playsinline disablepictureinpicture></video>
    <b>ミーナ</b><p>どう？　すごいでしょ！</p>`;
  const clip = bubble.querySelector('video')!;
  clip.volume = .9;
  clip.muted = muted;
  let timer = 0;
  const escape = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      bubble.click();
    }
  };
  try {
    await new Promise<void>(resolve => {
      const finish = () => resolve();
      bubble.onclick = finish;
      clip.onerror = finish;
      clip.onended = finish;
      // Attach before play(): Chromium can interrupt playback on a detached video.
      bubble.style.display = 'none';
      talkBox.append(bubble);
      clip.onplaying = () => {
        if (!muted) bgm.setDucking(.48);
        window.addEventListener('keydown', escape, true);
        bubble.style.display = '';
      };
      // A stalled or unavailable reaction must never block re-movement.
      timer = window.setTimeout(finish, 4200);
      clip.src = winkUrl;
      void clip.play().catch(finish);
    });
    if (bubble.isConnected && clip.ended) {
      bubble.classList.add('leaving');
      await new Promise(resolve => setTimeout(resolve, 220));
    }
  } finally {
    clearTimeout(timer);
    window.removeEventListener('keydown', escape, true);
    clip.onplaying = null;
    clip.pause();
    bubble.remove();
    bgm.setDucking(1);
  }
}
