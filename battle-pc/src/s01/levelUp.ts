import './levelUp.css';

export interface LevelUpInfo {
  name: string;
  portrait?: string;
  from: number;
  to: number;
  /** 表示する能力値。before と after が違うものを強調する */
  stats: { label: string; before: number; after: number }[];
  /** キャラクターの画面上の位置(#stage の座標)。銀花が開く位置 */
  at: { x: number; y: number };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

const bloomSound = new URL('../../assets/audio/sfx/level-up-5090.mp3', import.meta.url).href;

// ハープの上昇に続き、開花に合わせて銀鈴が鳴る。
function fanfare(volume: number, speed: number) {
  if (!volume) return;
  const audio = new Audio(bloomSound);
  audio.volume = Math.min(1, volume);
  audio.playbackRate = speed;
  void audio.play().catch(() => { /* 自動再生が制限されても演出は進める */ });
  return () => audio.pause();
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
  const petals = Array.from({length: 18}, (_, i) =>
    `<i aria-hidden="true" class="levelup-petal" style="left:${(i * 37) % 100}%;--i:${(i * 7) % 19};--s:${9 + i % 5 * 3}px;--tilt:${i * 53}deg"></i>`
  ).join('');
  const stats = info.stats.map(({label, before, after}, i) => {
    const change = after - before;
    const gain = change ? ` <i>→</i> <b>${after}</b><em>${change > 0 ? '+' : ''}${change}</em>` : '';
    return `<span class="${change ? 'up' : ''}" style="--i:${i}"><strong>${esc(label)}</strong> <small>${before}</small>${gain}</span>`;
  }).join('');
  root.innerHTML = `
    <div class="levelup-veil"></div>
    <div class="levelup-bloom" style="left:${info.at.x}px;top:${info.at.y - 45}px" aria-hidden="true"></div>
    <div class="levelup-plate">
      <div class="levelup-petals" aria-hidden="true">${petals}</div>
      <div class="levelup-halo" aria-hidden="true"></div>
      ${info.portrait ? `<img class="levelup-portrait" src="${esc(info.portrait)}" alt="">` : ''}
      <div class="levelup-copy">
        <div class="levelup-title">レベルアップ</div>
        <div class="levelup-hero">
          <div class="levelup-name">${esc(info.name)}</div>
          <div class="levelup-level"><small>Lv.</small>${info.from}<i>→</i><b>${info.to}</b></div>
        </div>
        <div class="levelup-stats">${stats}</div>
      </div>
    </div>`;
  stage.append(root);
  const stop = fanfare(opts.volume ?? 0.25, speed);
  return new Promise<void>((resolve) => {
    let done = false;
    const close = () => {
      if (done) return; done = true;
      stop?.();
      window.clearTimeout(timer);
      root.classList.add('closing');
      window.setTimeout(() => { root.remove(); resolve(); }, 320 / speed);
    };
    const timer = window.setTimeout(close, 3800 / speed);
    // 出た直後のクリック(攻撃の決定のクリックなど)では閉じない
    window.setTimeout(() => root.addEventListener('pointerdown', close), 450 / speed);
  });
}
