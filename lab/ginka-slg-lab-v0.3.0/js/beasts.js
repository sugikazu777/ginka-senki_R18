// 第7〜15話の表示専用。戦闘エンジンの名前・兵種・乱数・ユニットは変更しない。
(function () {
  // 各シートは [本編基準での表示セル幅, セル上端から足元までのpx]。
  // 新規11体は採用版 manifest.json、既存5体は本編の fieldLife / enemyMotions に対応。
  const specs = {
    cavalry: {"name": "疾風鹿", "w": 144, "h": 127, "idle": [188.63, 187.41], "attack": [224.78, 200.32], "alert": [216.48, 177.7], "hit": [212.21, 179.03], "threat": [212.21, 179.03]},
    sniper: {"name": "雪梟", "w": 144, "h": 104, "idle": [181.21, 176.28], "attack": [252.49, 180.72], "alert": [212.21, 166.89], "hit": [212.21, 166.89], "threat": [232.06, 162.19]},
    berserker: {"name": "大牙猪", "w": 150, "h": 99, "idle": [188.76, 170.74], "attack": [224.56, 184.43], "alert": [221.05, 162.16], "hit": [221.05, 162.16], "threat": [221.05, 162.16]},
    knight: {"name": "岩鎧獣", "w": 150, "h": 65, "idle": [188.76, 150.57], "attack": [198.96, 169.82], "alert": [221.05, 144.93], "hit": [221.05, 144.93], "threat": [221.05, 144.93]},
    sorcerer: {"name": "鬼火狐", "w": 144, "h": 122, "idle": [181.21, 187.4], "attack": [211.86, 201.71], "alert": [212.21, 176.39], "hit": [212.21, 176.39], "threat": [212.21, 176.39]},
    wolf: {"name": "影狼", "w": 144, "h": 66, "idle": [181.21, 152.79], "attack": [196.09, 171.08], "alert": [212.21, 146.83], "hit": [212.21, 146.83], "threat": [212.21, 146.83]},
    greta: {"name": "夕星の雪梟", "w": 100, "h": 165.152, "idle": [173.636, 218.52], "attack": [321.643, 200.29], "alert": [173.636, 218.52], "hit": [173.636, 218.52], "threat": [243.485, 187.97]},
    odile: {"name": "狐火の白姫", "w": 164, "h": 149, "idle": [206.38, 192.86], "attack": [259.16, 201.59], "alert": [241.68, 181.05], "hit": [241.68, 181.05], "threat": [241.68, 181.05]},
    margit: {"name": "苔冠の岩鎧獣", "w": 172, "h": 90, "idle": [216.45, 158.57], "attack": [251.61, 173.78], "alert": [253.47, 151.77], "hit": [253.47, 151.77], "threat": [253.47, 151.77]},
    sieglinde: {"name": "金枝の疾風鹿", "w": 164, "h": 193, "idle": [206.38, 216.74], "attack": [287.56, 213.91], "alert": [249.9, 198.5], "hit": [255.11, 196.73], "threat": [251.62, 197.91]},
    elvira: {"name": "魔狼・決戦", "w": 172, "h": 122, "idle": [216.45, 175.13], "attack": [265.25, 186.87], "alert": [253.47, 165.91], "hit": [253.47, 165.91], "threat": [253.47, 165.91]},
    soldier: {"name": "黒狼", "w": 148, "h": 74.0, "idle": [185.725, 156.625], "attack": [174.599, 248], "peak": 5, "frames": [0, 1, 2, 3, 4, 5, 6, 7, 8, 14, 15]},
    merc: {"name": "迅狼", "w": 142, "h": 65.8, "idle": [178.196, 153.357], "attack": [177.327, 248], "peak": 9, "frames": [0, 1, 2, 3, 9, 10, 11, 12, 13, 14, 15]},
    archer: {"name": "飛鷹", "w": 128, "h": 80.57, "idle": [195.048, 158.265], "attack": [163.84, 204], "peak": 6, "frames": [0, 1, 2, 5, 6, 12, 13, 14, 15]},
    mage: {"name": "妖狼", "w": 140, "h": 76.54, "idle": [175.686, 160.794], "attack": [175.686, 248], "peak": 8, "frames": [0, 6, 7, 8, 9, 10, 14, 15]},
    armor: {"name": "大熊", "w": 150, "h": 95.87, "idle": [188.235, 169.043], "attack": [192.0, 248], "peak": 6, "frames": [0, 1, 4, 5, 6, 7, 9, 14, 15]}
  };
  const times = { idle: 3600, alert: 1250, threat: 1500, hit: 620, attack: 650 };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const images = new Map();
  const states = new WeakMap();
  const url = (key) => window.__A ? window.__A('beasts/' + key) :
    'assets/beasts/' + key + (key.startsWith('attack-') ? '.png' : '.webp');
  let episode = 0;
  const spec = (u) => episode >= 7 && episode <= 15 && u?.team === 'enemy' && specs[u.id];
  const name = (u) => spec(u)?.name || u.name;
  const face = (u) => spec(u) && url((u.id === 'greta' ? 'face-' : 'base-') + u.id);

  async function prepare(chapter, stage, load) {
    episode = chapter;
    const ids = new Set();
    if (chapter >= 7 && chapter <= 15) {
      for (const [id] of stage.enemies) ids.add(id);
      for (const wave of stage.reinforce || []) for (const [id] of wave.units) ids.add(id);
    }
    const needed = new Set();
    for (const id of ids) {
      if (!specs[id]) continue;
      needed.add('base-' + id);
      if (id === 'greta') needed.add('face-greta');
      for (const kind in times) if (specs[id][kind]) needed.add(kind + '-' + id);
    }
    for (const key of images.keys()) if (!needed.has(key)) images.delete(key);
    await Promise.all([...needed].filter(k => !images.has(k)).map(async k => {
      const img = await load(url(k));
      if (img && episode === chapter) images.set(k, img);
    }));
  }

  function cue(u, kind, fast) {
    if (!spec(u)?.[kind] || reduced.matches) return;
    // LABの命中通知は踏み込み開始から200ms。攻撃の頂点と合わせる。
    const duration = times[kind] * (fast ? .4 : 1);
    states.set(u, { kind, duration, start: performance.now() });
  }

  function pose(u, now) {
    const s = spec(u);
    const state = states.get(u);
    if (state && now < state.start + state.duration) {
      const { kind, start, duration } = state;
      const p = Math.max(0, (now - start) / duration);
      if (kind === 'attack') {
        const frames = s.frames, last = frames ? frames.length - 1 : 15;
        const peak = frames ? frames.indexOf(s.peak) : 7, impact = 200 / times.attack;
        const i = Math.round(p < impact ? peak * p / impact : peak + (last - peak) * (p - impact) / (1 - impact));
        return [kind, frames ? frames[i] : i];
      }
      return [kind, Math.min(15, Math.floor(p * 16))];
    }
    if (state) states.delete(u);
    const phase = Number(u.uid.split('#')[1]) || 0;
    const cycle = s.frames ? (u.id === 'archer' ? 4370 : 6325) : times.idle;
    return ['idle', Math.floor((now + phase * 1429) % cycle * 64 / cycle)];
  }

  function draw(ctx, u, now, x, y, scale, flip) {
    const s = spec(u);
    const [kind, i] = reduced.matches ? ['base', 0] : pose(u, now);
    const sheet = images.get(kind + '-' + u.id);
    const base = images.get('base-' + u.id);
    if (!sheet && !base) return false;
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.scale(-1, 1);
    if (sheet && kind !== 'base') {
      const [width, foot] = s[kind], size = width * scale;
      const n = kind === 'attack' ? 256 : 224, cols = kind === 'attack' ? 4 : 8;
      // HD sheets double the source pixels only. Foot coordinates keep their logical units.
      const cell = sheet.naturalWidth / cols;
      ctx.drawImage(sheet, i % cols * cell, Math.floor(i / cols) * cell, cell, cell, -size / 2, -foot * size / n, size, size);
    } else {
      ctx.drawImage(base, -s.w * scale / 2, -s.h * scale, s.w * scale, s.h * scale);
    }
    ctx.restore();
    return true;
  }

  // LABの半マス幅48に、本編の半マス幅93.6での比較値を換算する。
  function placement(u, halfWidth) {
    const s = spec(u);
    if (!s) return null;
    // 決戦の魔狼は本編換算258px。盤上の全モーションと選択範囲だけを拡大する。
    const width = episode === 15 && u.id === 'elvira' ? 258 : s.w;
    const scale = (halfWidth / 93.6) * (width / s.w);
    return { scale, dx: (episode === 8 && u.id === 'greta' ? -28 : 0) * scale, w: s.w * scale, h: s.h * scale };
  }

  // 戦闘中は敵が左のカードから右の味方へ向く。撃破確定後も最後の被弾を描く。
  let card = null;
  function setCard(node, u) {
    const img = node.querySelector('img');
    let canvas = node.querySelector('canvas');
    card = null;
    img.hidden = false;
    if (canvas) canvas.hidden = true;
    const s = spec(u);
    if (!s || !images.has('base-' + u.id)) return;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = canvas.height = 356;
      img.after(canvas);
    }
    img.hidden = true;
    canvas.hidden = false;
    // 透明な余白を除いた全フレームの最大半径から、翼・枝先もカード内に収める。
    const radius = { cavalry: 108, sniper: 121, berserker: 109, knight: 96, sorcerer: 103,
      wolf: 95, greta: 156, odile: 126, margit: 121, sieglinde: 139, elvira: 128 };
    const scale = Math.min(1.8, 171 / (radius[u.id] || 93));
    card = { ctx: canvas.getContext('2d'), u, scale, baseline: 178 + s.h * scale / 2 };
    renderCard(performance.now());
  }
  function renderCard(now) {
    if (!card) return;
    const { ctx, u, scale, baseline } = card;
    ctx.clearRect(0, 0, 356, 356);
    draw(ctx, u, now, 178, baseline, scale, true);
  }
  window.SRPG.beasts = { prepare, name, face, spec, placement, cue, draw, setCard, renderCard,
    closeCard() { card = null; } };
})();
