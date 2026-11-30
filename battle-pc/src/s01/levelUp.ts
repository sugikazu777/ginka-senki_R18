/**
 * レベルアップ演出(画面の表示だけ。戦闘のルールや数値には関わらない)。
 * 画面全体に金色の光と「LEVEL UP!」、キャラクターの顔、Lv の変化、上がった能力値を見せる。クリックで飛ばせる。
 */
import './levelUp.css';

export interface LevelUpInfo {
  name: string;
  portrait?: string;
  from: number;
  to: number;
  /** 表示する能力値。before と after が違うものを強調する */
  stats: { label: string; before: number; after: number }[];
  /** キャラクターの画面上の位置(#stage の座標)。光の柱と火花を出す */
  at: { x: number; y: number };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** 上昇する和音のファンファーレ(素材ファイルは使わず、その場で合成する) */
function fanfare(volume: number, speed: number): void {
  if (!volume) return;
  try {
    const c = new AudioContext(), out = c.createGain();
    out.gain.value = volume * 0.5; out.connect(c.destination);
    const t0 = c.currentTime + 0.02, step = 0.085 / speed;
    const note = (freq: number, at: number, len: number, type: OscillatorType, gain: number) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(gain, t0 + at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
      o.connect(g); g.connect(out); o.start(t0 + at); o.stop(t0 + at + len + 0.02);
    };
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { note(f, i * step, 0.32, 'triangle', 0.5); note(f * 2, i * step, 0.18, 'sine', 0.12); });
    const chord = 4 * step + 0.02;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f) => note(f, chord, 1.1, 'triangle', 0.28));
    [2093, 2637, 3136].forEach((f, i) => note(f, chord + 0.05 + i * 0.07, 0.5, 'sine', 0.07));
    window.setTimeout(() => void c.close(), 3000);
  } catch { /* 音は鳴らなくてもよい */ }
}

/** 演出を再生する。終わるか、クリックで飛ばされたら解決する */
export function playLevelUp(stage: HTMLElement, info: LevelUpInfo, opts: { speed?: number; volume?: number } = {}): Promise<void> {
  const speed = opts.speed || 1;
  const root = document.createElement('div');
  root.className = 'levelup';
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'assertive');
  root.setAttribute('aria-label', `${info.name} レベルアップ Lv.${info.from} から Lv.${info.to}`);
  root.style.setProperty('--d', String(1 / speed));
  const sparks = Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * Math.PI * 2 + (i % 2) * 0.2, r = 130 + (i * 53) % 190;
    return `<i class="levelup-spark" style="left:${info.at.x}px;top:${info.at.y - 40}px;--i:${i};--x:${Math.round(Math.cos(a) * r)}px;--y:${Math.round(Math.sin(a) * r - 90)}px;--s:${(0.8 + (i % 4) * 0.35).toFixed(2)}"></i>`;
  }).join('');
  root.innerHTML = `<div class="levelup-veil"></div><div class="levelup-rays"></div><div class="levelup-flash"></div>
<div class="levelup-pillar" style="left:${info.at.x}px;top:${info.at.y}px"></div>
<div class="levelup-ring" style="left:${info.at.x}px;top:${info.at.y - 20}px"></div><div class="levelup-ring second" style="left:${info.at.x}px;top:${info.at.y - 20}px"></div>${sparks}
<div class="levelup-title" aria-hidden="true">LEVEL UP!</div><div class="levelup-shine"></div>
<div class="levelup-plate">${info.portrait ? `<img class="levelup-portrait" src="${esc(info.portrait)}" alt="">` : '<div class="levelup-portrait"></div>'}
<div class="levelup-name">${esc(info.name)}</div>
<div class="levelup-level"><small>Lv.</small>${info.from}<i>➜</i><b>${info.to}</b></div>
<div class="levelup-stats">${info.stats.map((s, i) => `<span class="${s.after !== s.before ? 'up' : ''}" style="--i:${i}">${esc(s.label)} ${s.before}${s.after !== s.before ? ` → ${s.after}<em>+${s.after - s.before}</em>` : ''}</span>`).join('')}</div></div>`;
  stage.append(root);
  fanfare(opts.volume ?? 0.25, speed);
  return new Promise<void>((resolve) => {
    let done = false;
    const close = () => {
      if (done) return; done = true;
      window.clearTimeout(timer);
      root.classList.add('closing');
      window.setTimeout(() => { root.remove(); resolve(); }, 320 / speed);
    };
    const timer = window.setTimeout(close, 3800 / speed);
    // 出た直後のクリック(攻撃の決定のクリックなど)では閉じない
    window.setTimeout(() => root.addEventListener('pointerdown', close), 450 / speed);
  });
}
