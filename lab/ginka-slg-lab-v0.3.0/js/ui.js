// 画面描画・入力・ゲーム進行
(function () {
  const S = window.SRPG, C = S.core, K = S.Config, L = S.lab;
  const beasts = S.beasts;
  let W = S.MAP_W, H = S.MAP_H; // マップの横・縦。話ごとに地形を差し替えた設定(LAB の実験)では buildMap で変わる
  // セーブは原版(lilium_saga_save_v1)・銀花戦記本体と別のキーにしている
  const TILE = 56, SAVE_KEY = 'ginka_slg_lab_save_v1', REVIEW_KEY = 'ginka_slg_lab_reviews_v1';
  const $ = (id) => document.getElementById(id);
  const key = C.key;
  const IMG = { portrait: {}, sprite: {}, tile: {}, bg: {}, obj: {}, field: {}, map: {} };
  const canvas = $('map'), ctx = canvas.getContext('2d');

  let roster = [], stageIdx = 0, st = null, mapCanvas = null;
  let playMode = 'campaign', fixedSeed = null, lastReview = null, history = []; // playMode: campaign=通しプレイ / chapter=章別テスト
  const storyOn = () => S.CFG.rules.story === 'orig';
  let mode = 'title'; // idle | move | menu | target | heal | forecast
  let sel = null, reach = null, moveSet = null, atkSet = null, origin = null, targets = [], pendingTarget = null;
  let techOpt = null, techPicks = [], techArea = null, techLand = null, cantoUnit = null, cantoDone = null; // 改訂版の奥義(ART2)
  let inspect = null, hover = null, dangerOn = false, dangerSet = null, busy = 0, fast = false, soundOn = true;
  const floats = [];

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms * (fast ? 0.4 : 1)));

  // ---------- 効果音 ----------
  let actx = null;
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!soundOn) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const t = actx.currentTime + (delay || 0), o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* 音が出せない環境は無視 */ }
  }
  const sfx = {
    select: () => tone(660, 0.06, 'square', 0.03),
    cancel: () => tone(300, 0.07, 'square', 0.03),
    move: () => tone(220, 0.05, 'triangle', 0.04),
    hit: () => tone(180, 0.16, 'sawtooth', 0.09, 60),
    crit: () => { tone(900, 0.08, 'square', 0.06); tone(160, 0.3, 'sawtooth', 0.12, 40, 0.07); },
    miss: () => tone(700, 0.12, 'sine', 0.04, 1200),
    heal: () => { tone(660, 0.12, 'sine', 0.06); tone(990, 0.2, 'sine', 0.06, null, 0.1); },
    level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'square', 0.05, null, i * 0.11)),
    win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.25, 'triangle', 0.07, null, i * 0.14)),
    lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'triangle', 0.07, null, i * 0.22)),
    phase: () => tone(440, 0.2, 'triangle', 0.05, 660),
  };

  // ---------- 画像読み込み ----------
  function loadImg(src) { return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }
  async function preload() {
    const jobs = [];
    S.PORTRAITS.forEach((n) => jobs.push(loadImg(`assets/portraits/${n}.webp`).then((i) => { IMG.portrait[n] = i; })));
    S.SPRITES.forEach((n) => jobs.push(loadImg(`assets/units/${n}.webp`).then((i) => { IMG.sprite[n] = i; })));
    S.TILE_IMAGES.forEach((n) => jobs.push(loadImg(`assets/tiles/${n}.webp`).then((i) => { IMG.tile[n] = i; })));
    S.BG_IMAGES.forEach((n) => jobs.push(loadImg(`assets/bg/${n}.webp`).then((i) => { IMG.bg[n] = i; })));
    ['forest', 'mountain', 'house', 'fort', 'throne'].forEach((n) => jobs.push(loadImg(`assets/objects/${n}.webp`).then((i) => { IMG.obj[n] = i; })));
    ['village', 'forest', 'fort', 'town', 'gate', 'castle'].forEach((n) => jobs.push(loadImg(`assets/maps/${n}.webp`).then((i) => { IMG.map[n] = i; })));
    await Promise.all(jobs);
  }
  const bgUrl = (n) => `url(assets/bg/${n}.webp)`;
  const faceSrc = (u) => beasts.face(u) || (u.portrait ? `assets/portraits/${u.portrait}.webp` : `assets/units/${u.sprite}.webp`);

  // ---------- マップ描画(斜め45度のクォータービュー) ----------
  // CW×CH=画面、WW×WH=スクロールできるワールド全体。セルは横96×縦64(俯瞰寄りの3:2)
  const CW = 1240, CH = 720, HW = 48, HH = 32, OX = 216, WALL_H = 36, BASE_H = 14;
  // 16×11 で WW=1728・WH=1152・OY=622(原版と同じ)。マップの大きさに合わせて広げる
  let WW = 1728, WH = 1152, OY = 622;
  function sizeWorld() { W = st.w; H = st.h; OY = 110 + W * HH; WW = Math.max(CW, 2 * OX + (W + H) * HW); WH = Math.max(CH, 288 + (W + H) * HH); }
  let camX = 0, camY = 0, camTarget = null;
  // タイル座標 → 画面座標。+x は右上、+y は右下へ進む(左下の自軍から右上の敵陣へ)
  const iso = (x, y) => ({ x: OX + (x + y) * HW, y: OY + (y - x) * HH });
  const center = (x, y) => iso(x + 0.5, y + 0.5);
  const FALLBACK = { plain: '#5a9a3c', road: '#b98a55', forest: '#2f6b2a', mountain: '#7a6a58', water: '#2a62b8', bridge: '#7a4a28', wall: '#4a4a50', floor: '#a8a294', fort: '#8a8a80', house: '#c0603a', throne: '#8c2a3e' };
  const UNIFORM = { plain: 4, road: 4, water: 4, floor: 4, bridge: 4, wall: 4 };
  // 立体物として描く地形: under=下に敷く地面, w=表示幅, dy=足元の調整, fade=ユニットが乗ると半透明
  const OBJECTS = {
    forest: { under: 'plain', w: 101, dy: 0, fade: true }, mountain: { under: 'plain', w: 110, dy: 4, fade: true },
    house: { under: 'plain', w: 96, dy: 2, fade: true }, fort: { under: 'plain', w: 104, dy: 5 }, throne: { under: 'floor', w: 77, dy: 0 },
  };
  const UNIT_H = 108; // マップ上のキャラの表示高さ
  let statics = [];

  function drawTex(c, id, x, y, dx, dy, dw, dh, hRatio) {
    const img = IMG.tile[id];
    if (!img) { c.fillStyle = FALLBACK[id]; c.fillRect(dx, dy, dw, dh); return; }
    const n = UNIFORM[id];
    if (!n) { c.drawImage(img, dx, dy, dw, dh); return; }
    const s = img.width / n; let sx = (x % n) * s, sy = (y % n) * s;
    if (id === 'wall') sy = (1 + (y % 2)) * s;
    c.drawImage(img, sx, sy, s, s * (hRatio || 1), dx, dy, dw, dh);
  }
  const isId = (x, y, id) => x >= 0 && y >= 0 && x < W && y < H && C.terrain(st, x, y).id === id;

  // 壁ブロック(上面+手前の2側面)を小さなキャンバスに描いておく
  function makeBlock(x, y) {
    const b = document.createElement('canvas'); b.width = HW * 2; b.height = HH * 2 + WALL_H;
    const c = b.getContext('2d'); c.imageSmoothingQuality = 'high';
    c.setTransform(HW / TILE, HH / TILE, 0, 1, 0, HH); // 左手前の面
    drawTex(c, 'wall', x, y, 0, 0, TILE, WALL_H, WALL_H / TILE); c.fillStyle = 'rgba(8,8,24,.38)'; c.fillRect(0, 0, TILE, WALL_H);
    c.setTransform(HW / TILE, -HH / TILE, 0, 1, HW, HH * 2); // 右手前の面
    drawTex(c, 'wall', x + 1, y, 0, 0, TILE, WALL_H, WALL_H / TILE); c.fillStyle = 'rgba(8,8,24,.62)'; c.fillRect(0, 0, TILE, WALL_H);
    c.setTransform(HW / TILE, -HH / TILE, HW / TILE, HH / TILE, 0, HH); // 上面
    drawTex(c, 'wall', x, y, 0, 0, TILE, TILE);
    c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(0, 0, TILE, TILE);
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1.6; c.strokeRect(0.8, 0.8, TILE - 1.6, TILE - 1.6);
    c.setTransform(1, 0, 0, 1, 0, 0);
    return b;
  }

  function buildMap() {
    sizeWorld();
    mapCanvas = document.createElement('canvas'); mapCanvas.width = WW; mapCanvas.height = WH;
    const c = mapCanvas.getContext('2d'); c.imageSmoothingQuality = 'high';
    // 地形と背景が一体になった一枚絵(assets/maps)があればそれを敷き、進入できるマスにだけ枠線を引く
    const painted = st.stage.paint === false ? null : IMG.map[st.stage.bg]; // v0.4.0: 追加の話(paint: false)は地形をタイルで描く
    if (painted) {
      statics = [];
      c.drawImage(painted, 0, 0, WW, WH);
      const v = c.createRadialGradient(WW / 2, WH / 2, 420, WW / 2, WH / 2, 1050); v.addColorStop(0, 'rgba(5,6,18,0)'); v.addColorStop(1, 'rgba(5,6,18,.45)'); c.fillStyle = v; c.fillRect(0, 0, WW, WH);
      c.setTransform(HW / TILE, -HH / TILE, HW / TILE, HH / TILE, OX, OY);
      for (const [col, lw] of [['rgba(10,14,30,.28)', 3.2], ['rgba(255,255,255,.42)', 1.2]]) {
        c.strokeStyle = col; c.lineWidth = lw;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (C.terrain(st, x, y).cost < 99) c.strokeRect(x * TILE, y * TILE, TILE, TILE);
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      return;
    }
    // 背景
    c.fillStyle = '#10131f'; c.fillRect(0, 0, WW, WH);
    const field = IMG.field[st.stage.bg], bg = field || IMG.bg[st.stage.bg];
    if (bg) {
      const k = Math.max(WW / bg.width, WH / bg.height); c.drawImage(bg, (WW - bg.width * k) / 2, (WH - bg.height * k) / 2, bg.width * k, bg.height * k);
      c.fillStyle = field ? 'rgba(8,10,26,.22)' : 'rgba(8,10,26,.72)'; c.fillRect(0, 0, WW, WH);
      const v = c.createRadialGradient(WW / 2, WH / 2, 260, WW / 2, WH / 2, 760); v.addColorStop(0, 'rgba(5,6,18,0)'); v.addColorStop(1, 'rgba(5,6,18,.6)'); c.fillStyle = v; c.fillRect(0, 0, WW, WH);
    }
    { const a = iso(0, 0), b = iso(W, 0), d = iso(W, H), e = iso(0, H); c.save(); c.shadowColor = 'rgba(0,0,0,.75)'; c.shadowBlur = 34; c.shadowOffsetY = 18; c.fillStyle = '#1a1410'; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(d.x, d.y); c.lineTo(e.x, e.y + BASE_H); c.closePath(); c.fill(); c.restore(); }
    // 土台の側面
    const pL = iso(0, 0), pB = iso(0, H), pR = iso(W, H);
    const face = (a, b, col1, col2) => { const g = c.createLinearGradient(0, Math.min(a.y, b.y), 0, Math.max(a.y, b.y) + BASE_H); g.addColorStop(0, col1); g.addColorStop(1, col2); c.fillStyle = g; c.beginPath(); c.moveTo(a.x, a.y - 1); c.lineTo(b.x, b.y - 1); c.lineTo(b.x, b.y + BASE_H); c.lineTo(a.x, a.y + BASE_H); c.closePath(); c.fill(); };
    face(pL, pB, '#5b4330', '#3a2a1e'); face(pB, pR, '#3d2c20', '#261a12');
    // 地面(タイル空間のまま描いて、変換行列でひし形に倒す)
    c.setTransform(HW / TILE, -HH / TILE, HW / TILE, HH / TILE, OX, OY);
    statics = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = C.terrain(st, x, y), dx = x * TILE, dy = y * TILE, o = OBJECTS[t.id], sz = TILE + 0.6;
      if (t.id === 'wall') { c.fillStyle = '#2a2a33'; c.fillRect(dx, dy, sz, sz); statics.push({ depth: y - x, x, y, block: makeBlock(x, y) }); continue; }
      if (o && IMG.obj[t.id]) { drawTex(c, o.under, x, y, dx, dy, sz, sz); statics.push({ depth: y - x, x, y, obj: o, img: IMG.obj[t.id] }); }
      else drawTex(c, t.id, x, y, dx, dy, sz, sz);
    }
    // 水辺の段差・壁の影・グリッド
    const shade = (x, y, dir, len, a) => {
      const g = dir === 'x' ? c.createLinearGradient((x + 1) * TILE, 0, (x + 1) * TILE - len, 0) : c.createLinearGradient(0, y * TILE, 0, y * TILE + len);
      g.addColorStop(0, `rgba(0,0,20,${a})`); g.addColorStop(1, 'rgba(0,0,20,0)'); c.fillStyle = g;
      if (dir === 'x') c.fillRect((x + 1) * TILE - len, y * TILE, len, TILE); else c.fillRect(x * TILE, y * TILE, TILE, len);
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const id = C.terrain(st, x, y).id;
      if (id === 'wall') continue;
      if (id === 'water') { if (x < W - 1 && !isId(x + 1, y, 'water') && !isId(x + 1, y, 'bridge')) shade(x, y, 'x', 16, 0.6); if (y > 0 && !isId(x, y - 1, 'water') && !isId(x, y - 1, 'bridge')) shade(x, y, 'y', 16, 0.6); }
      if (isId(x, y - 1, 'wall')) shade(x, y, 'y', 22, 0.5);
      if (isId(x + 1, y, 'wall')) shade(x, y, 'x', 14, 0.35);
    }
    c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 1.3;
    for (let x = 0; x <= W; x++) { c.beginPath(); c.moveTo(x * TILE, 0); c.lineTo(x * TILE, H * TILE); c.stroke(); }
    for (let y = 0; y <= H; y++) { c.beginPath(); c.moveTo(0, y * TILE); c.lineTo(W * TILE, y * TILE); c.stroke(); }
    c.setTransform(1, 0, 0, 1, 0, 0);
  }

  const clampCam = (x, y) => ({ x: Math.max(0, Math.min(WW - CW, x)), y: Math.max(0, Math.min(WH - CH, y)) });
  function setCam(x, y) { const c = clampCam(x, y); camX = c.x; camY = c.y; camTarget = null; }
  // マスが画面の見やすい範囲から外れていれば、そこへカメラを寄せる。動かしたら true
  function focusTile(x, y, force, snap) {
    const p = center(x, y), sx = p.x - camX, sy = p.y - camY;
    if (!force && sx > 170 && sx < CW - 170 && sy > 170 && sy < 500) return false;
    const c = clampCam(p.x - CW / 2, p.y - 330);
    if (snap) { camX = c.x; camY = c.y; camTarget = null; } else camTarget = c;
    return true;
  }

  function diamond(x, y, inset) {
    const p = center(x, y), k = 1 - (inset || 0) / HW;
    ctx.beginPath(); ctx.moveTo(p.x, p.y - HH * k); ctx.lineTo(p.x + HW * k, p.y); ctx.lineTo(p.x, p.y + HH * k); ctx.lineTo(p.x - HW * k, p.y); ctx.closePath();
  }
  function fillSet(set, color, border) {
    if (!set) return;
    ctx.fillStyle = color; if (border) { ctx.strokeStyle = border; ctx.lineWidth = 1.5; }
    for (const k of set) { const [x, y] = k.split(',').map(Number); diamond(x, y, 2); ctx.fill(); if (border) ctx.stroke(); }
  }

  function drawUnit(u, now) {
    const p = center(u.draw ? u.draw.x : u.x, u.draw ? u.draw.y : u.y), px = p.x, py = p.y;
    const img = IMG.sprite[u.sprite];
    const beast = beasts.placement(u, HW);
    const sx = px + (beast?.dx || 0);
    const isP = u.team === 'player';
    // 足元の陣営マーカー
    ctx.fillStyle = isP ? 'rgba(60,140,255,.62)' : 'rgba(230,60,80,.62)';
    ctx.beginPath(); ctx.ellipse(px, py + 3, 27, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.2; ctx.stroke();
    const bob = !u.acted && isP && st.phase === 'player' && !u.draw ? Math.sin(now / 260 + u.x) * 1.5 : 0;
    ctx.save();
    if (u.acted && st.phase === u.team) { ctx.filter = 'grayscale(1) brightness(.75)'; }
    const drawn = beast && beasts.draw(ctx, u, now, sx, py + 9, beast.scale, false);
    if (!drawn && img) {
      const h = UNIT_H, w = (img.width / img.height) * h;
      ctx.drawImage(img, px - w / 2, py + 14 - h + bob, w, h); // 味方は右上向きの後ろ姿、敵は左下向き
    } else if (!drawn) {
      ctx.fillStyle = isP ? '#4a8fe0' : '#c2475a'; ctx.beginPath(); ctx.arc(px, py - 16, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(u.name[0], px, py - 10);
    }
    ctx.restore();
    // 背の高い魔獣と重ならないよう、魔獣のHPは足元のマーカーに沿わせる
    const bw = beast ? 36 : 46, bx = px - bw / 2 + 9, by = beast ? py + 12 : py - UNIT_H + 2, r = u.hp / u.maxhp;
    ctx.fillStyle = 'rgba(10,12,28,.85)'; ctx.fillRect(bx - 1.5, by - 1.5, bw + 3, 8);
    ctx.fillStyle = isP ? (r > 0.5 ? '#5fd35f' : r > 0.25 ? '#f0c040' : '#f05050') : '#e8475c'; ctx.fillRect(bx, by, bw * r, 5);
    ctx.fillStyle = 'rgba(16,20,42,.95)'; ctx.beginPath(); ctx.arc(bx - 10, by + 2.5, beast ? 8 : 9.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = u.boss ? '#ffd84a' : isP ? '#bcd4ff' : '#ffb0bc'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(u.boss ? '♛' : S.WEAPON_ICON[u.weapon.type], bx - 10, by + 6.5);
  }

  function drawStatic(s) {
    if (s.block) { const p = center(s.x, s.y); ctx.drawImage(s.block, p.x - HW, p.y - HH - WALL_H); return; }
    const p = center(s.x, s.y), w = s.obj.w, h = (s.img.height / s.img.width) * w;
    const occupied = s.obj.fade && st.units.some((u) => u.alive && Math.abs((u.draw ? u.draw.x : u.x) - s.x) < 0.6 && Math.abs((u.draw ? u.draw.y : u.y) - s.y) < 0.6);
    if (occupied) ctx.globalAlpha = 0.45;
    ctx.drawImage(s.img, p.x - w / 2, p.y + HH - 3 + s.obj.dy - h, w, h);
    ctx.globalAlpha = 1;
  }

  function drawCursors(alpha) {
    ctx.globalAlpha = alpha;
    if (hover) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; diamond(hover.x, hover.y, 3); ctx.stroke(); }
    if (sel) { ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 3; diamond(sel.x, sel.y, 3); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }

  function render(now) {
    requestAnimationFrame(render);
    if (!st || !mapCanvas) return;
    beasts.renderCard(now);
    ctx.imageSmoothingQuality = 'high';
    if (camTarget) { camX += (camTarget.x - camX) * 0.2; camY += (camTarget.y - camY) * 0.2; if (Math.abs(camTarget.x - camX) + Math.abs(camTarget.y - camY) < 1) { camX = camTarget.x; camY = camTarget.y; camTarget = null; } }
    ctx.setTransform(1, 0, 0, 1, -Math.round(camX), -Math.round(camY));
    ctx.drawImage(mapCanvas, 0, 0);
    fillSet(C.zocTiles(st, 'enemy'), 'rgba(150,90,255,.34)', 'rgba(225,205,255,.9)'); // フィオナのZOC
    if (dangerOn && dangerSet) fillSet(dangerSet, 'rgba(255,40,90,.22)', 'rgba(255,80,120,.5)');
    if (inspect) { fillSet(inspect.threat, 'rgba(255,70,70,.32)'); fillSet(inspect.move, 'rgba(255,170,60,.38)'); }
    if (mode === 'move') { fillSet(atkSet, sel.weapon.type === 'staff' ? 'rgba(70,220,120,.32)' : 'rgba(255,70,70,.32)'); fillSet(moveSet, 'rgba(70,150,255,.45)', 'rgba(190,220,255,.65)'); }
    if (mode === 'canto' && moveSet) fillSet(moveSet, 'rgba(70,150,255,.45)', 'rgba(190,220,255,.65)');
    if (techArea && techArea.length) fillSet(new Set(techArea.map((p) => key(p.x, p.y))), 'rgba(255,150,40,.40)', 'rgba(255,220,140,.9)');
    if (mode === 'tech' || (mode === 'forecast' && artFc === 'tech')) {
      const pulse = 0.45 + Math.sin(now / 180) * 0.15;
      ctx.fillStyle = `rgba(255,205,90,${pulse + 0.15})`; ctx.strokeStyle = 'rgba(255,240,170,.95)'; ctx.lineWidth = 2;
      for (const t of techPicks) { diamond(t.x, t.y, 2); ctx.fill(); ctx.stroke(); }
      if (techLand) { ctx.fillStyle = 'rgba(120,200,255,.6)'; diamond(techLand.x, techLand.y, 6); ctx.fill(); }
    }
    if (mode === 'target' || mode === 'heal' || mode === 'forecast' || mode === 'art' || mode === 'combo' || mode === 'comboP') {
      const pulse = 0.45 + Math.sin(now / 180) * 0.15;
      ctx.fillStyle = mode === 'heal' ? `rgba(70,220,120,${pulse})` : mode === 'art' || mode === 'combo' || mode === 'comboP' || (mode === 'forecast' && artFc) ? `rgba(255,205,90,${pulse})` : `rgba(255,60,60,${pulse})`;
      for (const t of targets) { diamond(t.x, t.y, 2); ctx.fill(); }
    }
    drawCursors(1);
    // 壁・立体物・ユニットを奥から手前の順に描く
    const list = statics.slice();
    for (const u of st.units) if (u.alive) list.push({ depth: (u.draw ? u.draw.y - u.draw.x : u.y - u.x) + 0.01, unit: u });
    // 密集した隊列では確認中の敵を手前に出す。
    const viewed = !busy && ((hover && C.unitAt(st, hover.x, hover.y)) || inspect?.unit);
    if (beasts.spec(viewed)) {
      const item = list.find(s => s.unit === viewed);
      if (item) item.depth = Infinity;
    }
    list.sort((a, b) => a.depth - b.depth);
    for (const s of list) { if (s.unit) drawUnit(s.unit, now); else drawStatic(s); }
    drawCursors(0.35); // 物陰でもカーソル位置が分かるように薄く重ねる
    // 浮かぶ数字
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i], t = (now - f.t0) / 900;
      if (t >= 1) { floats.splice(i, 1); continue; }
      const p = center(f.x, f.y), fy = p.y - UNIT_H - 12 - t * 26;
      ctx.globalAlpha = 1 - t * t; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
      ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.strokeText(f.text, p.x, fy);
      ctx.fillStyle = f.color; ctx.fillText(f.text, p.x, fy); ctx.globalAlpha = 1;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  const float = (u, text, color) => floats.push({ x: u.x, y: u.y, text, color: color || '#7be07b', t0: performance.now() });

  // ---------- サイドパネル ----------
  function unitHtml(u) {
    const w = u.weapon, isP = u.team === 'player';
    const c = isP ? S.CHARS[u.id] : null;
    const rg = (a, b) => (a === b ? a : `${a}-${b}`);
    const range = rg(w.rmin, w.rmax) + (w.type !== 'staff' && (w.crmin !== w.rmin || w.crmax !== w.rmax) ? `(反撃 ${rg(w.crmin, w.crmax)})` : '');
    const ms = C.milestone(); // v0.3.0: 武器の威力を使わない設定では、武器名と威力を出さず、攻撃力に節目の加算を含めて見せる
    const wtxt = w.type === 'staff' ? `回復 ${C.healAmount(u)}・射程 ${range}` : ms ? `命中 ${w.hit}・必殺 ${w.crit}・射程 ${range}` : `威力 ${w.mt}・命中 ${w.hit}・必殺 ${w.crit}・射程 ${range}`;
    const wname = ms ? S.WEAPON_TYPE_NAME[w.type] : w.name;
    const st6 = [[w.magic ? '魔力' : '力', ms ? u.pow + (u.bonus || 0) : u.pow], ['技', u.skl], ['速さ', u.spd], ['守備', u.def], ['魔防', u.res], ['移動', u.mov]];
    const R = S.CFG.rules;
    const extra = u.zoc && R.fionaZoc ? 'ZOC(隣接の敵は移動終了)' : isP && w.type === 'staff' && R.selfHeal ? '自己回復可' : '';
    // 改訂版(ART2)の効果は、いつまで続くかも見せる
    const nm = (uid) => (st.units.find((x) => x.uid === uid) || {}).name;
    const fx = R.art2 || R.combo2 ? [
      u.bulwark ? `${u.bulwarkOnly ? `白銀の誓剣(${u.bulwarkOnly.map(nm).join('・')}をかばう)` : '不落の白百合'}:次の敵フェイズの終わりまで` : '',
      u.bulwarkCounter ? `${nm(u.bulwarkCounter.by)}が特殊反撃(${u.bulwarkCounter.mode === 'magic' ? '魔法100%' : '必ず必殺'})` : '',
      u.stance ? `紅椿の構え:確定回避${u.stance.left === null ? '無制限' : `あと${u.stance.left}回`}${u.stance.crit ? '・次の反撃は必ず必殺' : ''}・次の敵フェイズの終わりまで` : '',
      u.coverFor ? `${nm(u.coverFor)}をかばって必ず回避:次の敵フェイズの終わりまで` : '',
    ] : [u.bulwark ? '不落の大盾:効果中' : ''];
    const skillLine = [c && c.skill ? `${c.skillName}:${c.skillDesc}` : '', extra, ...fx].filter(Boolean).join(' ◆ ');
    // 奥義(rules.art)。使用済みでも名前は見せる
    const artDef = isP && R.art && R.art2 && C.techOf ? C.techOf(u) : isP && R.art && C.artOf ? (u.artUsed ? null : C.artOf(u)) : null;
    let artLine = isP && R.art && c && c.skill ? (artDef ? `✦ 奥義 ${artDef.name}:${artDef.desc}` : u.artUsed ? '✦ 奥義:使用済み' : '') : '';
    // 支援(rules.support): 絆の段階と、今の位置での命中・回避の加算
    if (isP && R.support && C.bondRank) {
      const bonds = C.alive(st, 'player').filter((g) => g !== u).map((g) => [g, C.bondRank(st, u, g)]).filter(([, r]) => r > 0);
      const b = C.supportBonus(st, u, u.x, u.y);
      const txt = `絆 ${bonds.map(([g, r]) => g.name + ['', 'C', 'B', 'A'][r]).join('・') || 'なし'}${b ? `(今 命中・回避+${b})` : ''}`;
      artLine = artLine ? `${artLine} ◆ ${txt}` : txt;
    }
    return `${skillLine ? `<div class="uskill">◆ ${skillLine}</div>` : ''}${artLine ? `<div class="uskill uart">${artLine}</div>` : ''}
      <img class="uface ${u.portrait && !beasts.spec(u) ? '' : 'sprite'} ${isP ? '' : 'enemy'}" src="${faceSrc(u)}">
      <div class="ubox ${isP ? '' : 'enemy'}">
        <div class="uname"><i>${u.boss ? '♛' : '⚜'}</i>${beasts.name(u)}</div>
        <div class="ucls"><span>${u.cls}${isP ? `　傷薬×${u.potions}` : '　敵軍'}</span><span>Lv. <b>${u.lv}</b>${isP ? `<small>EXP ${u.exp}</small>` : ''}</span></div>
        <div class="uhp"><span>HP</span><b>${u.hp}</b> / ${u.maxhp}</div><div class="bar"><i style="width:${(u.hp / u.maxhp) * 100}%"></i></div>
        <div class="stats">${st6.map(([k, v]) => `<span>${k}<b>${v}</b></span>`).join('')}</div>
        <div class="wline">${S.WEAPON_ICON[w.type]} <b>${wname}</b>　<span class="dim">${wtxt}</span></div>
      </div>`;
  }
  function partyHudHtml() {
    return st.units.filter((u) => u.team === 'player').map((u) =>
      `<div class="pc ${u === sel ? 'sel' : ''} ${u.alive && u.acted && st.phase === 'player' ? 'acted' : ''} ${u.alive ? '' : 'out'}" data-uid="${u.uid}">
        <img src="${faceSrc(u)}"><div class="pn"><i>${S.WEAPON_ICON[u.weapon.type]}</i>${u.name}</div>
        <div class="ph">HP<b>${u.alive ? `${u.hp}/${u.maxhp}` : '撤退'}</b></div><div class="bar"><i style="width:${u.alive ? (u.hp / u.maxhp) * 100 : 0}%"></i></div></div>`).join('');
  }
  const HINTS = { idle: '味方ユニットを選択', move: '移動先を選択', menu: '行動を選択', target: '攻撃する相手を選択', heal: '回復する味方を選択', forecast: '戦闘予測を確認', art: '奥義の相手を選択', comboP: '合体奥義の相方を選択', combo: '合体奥義の相手を選択', tech: '奥義の相手・マスを選択', canto: '再移動するマスを選択(今のマスで終了)' };
  let panelKey = '', partyKey = '';
  function updatePanels() {
    if (!st) return;
    const hu = hover ? C.unitAt(st, hover.x, hover.y) : null;
    const u = hu || sel || inspect?.unit || C.lord(st);
    const k = u ? [u.uid, u.hp, u.exp, u.lv, u.potions, u.x, u.y, u.artUsed, u.bulwark, JSON.stringify(u.stance || ''), u.coverFor, st && st.log.length].join('|') : '';
    if (u && k !== panelKey) { $('unitPanel').innerHTML = unitHtml(u); panelKey = k; }
    const pk = st.units.filter((p) => p.team === 'player').map((p) => [p.uid, p.hp, p.acted, p.alive, p === sel].join(':')).join('|') + st.phase;
    if (pk !== partyKey) { $('partyBar').innerHTML = partyHudHtml(); partyKey = pk; }
    const tp = $('terrainPanel');
    if (hover) {
      const t = C.terrain(st, hover.x, hover.y);
      tp.innerHTML = `<b>${t.name}</b>　${t.cost >= 99 ? '進入不可' : `移動 ${t.cost}・守備 +${t.def}・回避 +${t.avo}${t.heal ? '・毎ターン回復' : ''}${t.noArmor ? '・重装不可' : ''}`}`;
    }
    tp.classList.toggle('hidden', !hover);
    const pp = st.phase === 'player';
    $('hudPhase').classList.toggle('enemy', !pp);
    $('phaseText').textContent = pp ? '味方フェイズ' : '敵軍フェイズ';
    $('turninfo').textContent = st.turn;
    $('objective').textContent = C.objectiveText(st);
    $('loseCond').textContent = C.loseText();
    $('btnCancel').classList.toggle('hidden', !pp || !!busy || !(mode === 'move' || mode === 'target' || mode === 'heal' || mode === 'art' || mode === 'combo' || mode === 'comboP' || mode === 'tech' || mode === 'canto'));
    $('cmdHint').textContent = !pp || busy ? '……' : HINTS[mode] || '';
    $('btnEnd').disabled = !pp || !!busy || !(mode === 'idle' || mode === 'move');
    $('btnUndo').disabled = !pp || !!busy || mode !== 'idle' || !undoStack.length;
    $('btnUndo').title = undoStack.length ? `${undoStack[undoStack.length - 1].name}の行動を取り消す(このターンにあと${undoStack.length}回)` : '取り消せる行動はない';
  }
  $('partyBar').addEventListener('click', (e) => {
    const el = e.target.closest('.pc'); if (!el || !st || busy || st.phase !== 'player') return;
    const u = st.units.find((p) => String(p.uid) === el.dataset.uid);
    if (!u || !u.alive) return;
    if (mode === 'idle' || mode === 'move') { hover = { x: u.x, y: u.y }; focusTile(u.x, u.y, true); if (u.acted || u === sel) { panelKey = ''; } else onTile(u.x, u.y); }
  });

  // ---------- 演出系 ----------
  async function banner(text, cls, sub, ms) {
    const b = $('banner'); b.className = cls || ''; b.innerHTML = text + (sub ? `<small>${sub}</small>` : '');
    await sleep(ms || 1000); b.className = 'hidden';
  }
  let toastTimer = 0;
  function toast(text) { const t = $('toast'); t.textContent = text; t.classList.remove('hidden'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 2200); }

  async function animateMove(u, path) {
    if (!path || path.length < 2) return;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], t0 = performance.now(), dur = fast ? 45 : 85;
      sfx.move();
      await new Promise((res) => {
        (function step() {
          const t = Math.min(1, (performance.now() - t0) / dur);
          u.draw = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
          if (t < 1) requestAnimationFrame(step); else res();
        })();
      });
    }
    const last = path[path.length - 1]; u.x = last.x; u.y = last.y; u.draw = null;
  }

  // 会話シーン
  let dlgAdvance = null, dlgSkipped = false;
  async function playScene(lines, bg, inBattle) {
    if (!lines || !lines.length) return;
    const d = $('dialogue'); d.classList.remove('hidden'); d.classList.toggle('inbattle', !!inBattle);
    $('dlgBg').style.backgroundImage = bg ? `linear-gradient(#0003,#0008), ${bgUrl(bg)}` : 'none';
    $('dlgSkip').classList.toggle('hidden', lines.length < 3);
    dlgSkipped = false; busy++;
    for (const [who, text] of lines) {
      if (dlgSkipped) break;
      const p = $('dlgPortrait'), n = $('dlgName'), tx = $('dlgText');
      const isEnemy = who && !!S.BOSSES[who];
      if (who && IMG.portrait[who]) { p.src = `assets/portraits/${who}.webp`; p.style.display = ''; p.classList.toggle('right', isEnemy); } else p.style.display = 'none';
      n.style.display = who ? '' : 'none'; n.textContent = who ? S.SPEAKERS[who] || who : ''; n.classList.toggle('enemy', !!isEnemy);
      tx.classList.toggle('narr', !who); tx.textContent = '';
      let done = false, clicked = false;
      const wait = new Promise((res) => { dlgAdvance = () => { if (!done) { done = true; tx.textContent = text; } else { clicked = true; res(); } }; });
      (async () => { for (let i = 1; i <= text.length && !done; i++) { tx.textContent = text.slice(0, i); await new Promise((r) => setTimeout(r, 22)); } done = true; })();
      await wait;
      sfx.select();
    }
    dlgAdvance = null; d.classList.add('hidden'); busy--;
  }
  $('dlgBox').addEventListener('click', () => dlgAdvance && dlgAdvance());
  $('dlgBg').addEventListener('click', () => dlgAdvance && dlgAdvance());
  $('dlgPortrait').addEventListener('click', () => dlgAdvance && dlgAdvance());
  $('dlgSkip').addEventListener('click', () => { dlgSkipped = true; if (dlgAdvance) { dlgAdvance(); dlgAdvance && dlgAdvance(); } });

  // 経験値・レベルアップ表示
  async function showExp(e) {
    if (!e || e.unit.team !== 'player') return;
    const box = $('expbox'); box.className = '';
    const u = e.unit; let cur = e.before.exp;
    const draw = (v) => { box.innerHTML = `<b>${u.name}</b>　EXP +${e.amt}<div class="bar exp" style="height:12px;margin-top:6px"><i style="width:${v}%"></i></div>`; };
    draw(cur); await sleep(250);
    const target = e.before.exp + e.amt;
    draw(Math.min(100, target)); await sleep(550);
    for (const up of e.ups) {
      sfx.level(); box.className = 'lvup';
      box.innerHTML = `<h3>LEVEL UP!</h3><div style="text-align:center;margin-bottom:8px"><b>${u.name}</b>　Lv ${up.lv - 1} → <b style="color:#ffe08a">Lv ${up.lv}</b></div><div class="gains">${S.STAT_NAMES.map((n, i) => `<span class="${up.gains[i] ? 'up' : 'dim'}">${n}<b>${up.gains[i] ? '+' + up.gains[i] : '-'}</b></span>`).join('')}</div>`;
      await new Promise((res) => { const t = setTimeout(done, fast ? 1300 : 2200); function done() { clearTimeout(t); box.removeEventListener('click', done); res(); } box.addEventListener('click', done); });
    }
    box.className = 'hidden';
  }

  function setCard(id, u, hp, s) {
    const c = $(id); c.className = 'bcard';
    const img = c.querySelector('img'); img.src = faceSrc(u); img.className = u.portrait ? '' : 'sprite';
    if (id === 'bL') beasts.setCard(c, u);
    c.querySelector('.bname').innerHTML = `${beasts.name(u)}<small>${u.cls} Lv${u.lv}</small>`;
    const bw = C.milestone() ? S.WEAPON_TYPE_NAME[u.weapon.type] : u.weapon.name;
    c.querySelector('.bstats').innerHTML = s ? `${S.WEAPON_ICON[u.weapon.type]} ${bw}　威力 <b>${s.dmg}${s.double ? '×2' : ''}</b>　命中 <b>${s.hit}</b>　必殺 <b>${s.crit}</b>` : `${S.WEAPON_ICON[u.weapon.type]} ${bw}　<span class="dim">反撃不可</span>`;
    setCardHp(id, hp, u.maxhp);
  }
  function setCardHp(id, hp, max) { const c = $(id); c.querySelector('.hpbar i').style.width = (hp / max) * 100 + '%'; c.querySelector('.hptext').textContent = `HP ${hp} / ${max}`; }
  function pop(id, text, cls) { const p = $(id).querySelector('.pop'); p.className = 'pop'; void p.offsetWidth; p.textContent = text; p.className = 'pop show ' + (cls || ''); }

  // 戦闘実行(演出込み)
  async function runCombat(a, d) {
    busy++;
    // 奥義「不落の大盾」: 隣の味方への攻撃を代わりに受ける(エンジンの resolveCombat も同じ相手に差し替える)
    const cover = C.coverFor ? C.coverFor(st, a, d) : d;
    if (cover !== d) { const an = C.coverArt ? C.coverArt(cover, d) : null; toast(`${cover.name}が${d.name}をかばった!${an ? `(${an})` : ''}`); float(cover, an === '椿の見守る庭' ? '紅椿' : '不落', '#ffd866'); d = cover; await sleep(450); }
    const boss = a.boss ? a : d.boss ? d : null;
    if (boss && !boss.quoted && storyOn()) { boss.quoted = true; await playScene([[boss.id, S.BOSSES[boss.id].pre]], null, true); }
    const hp0 = new Map(st.units.map((u) => [u, u.hp])), log0 = st.log.length;
    const r = C.resolveCombat(st, a, d);
    const evadeAt = new Map(st.log.slice(log0).filter((l) => l.type === 'evade').map((l) => [l.unit, l.why])); // 改訂版の確定回避
    // 守りの交代(rules.guardSwap): エンジンが乱数で受ける相手を替えた
    if (r.defender && r.defender !== d) { toast(`${r.defender.name}が${d.name}の前に出た!`); float(r.defender, '交代', '#9fd8ff'); d = r.defender; await sleep(450); }
    const L = a.team === 'enemy' ? a : d, R = L === a ? d : a;
    const fOf = (u) => (u === a ? r.forecast.a : r.forecast.d);
    $('battleBg').style.backgroundImage = bgUrl(st.stage.bg);
    setCard('bL', L, hp0.get(L), fOf(L)); setCard('bR', R, hp0.get(R), fOf(R));
    $('battle').classList.remove('hidden');
    await sleep(450);
    for (const ev of r.events) {
      const link = ev.role === 'link'; // 連携攻撃(rules.link): 3人目の味方の追い打ち
      const third = !link && ev.att !== L && ev.att !== R; // 紅蓮の城壁・白百合と紅椿: 3人目の味方の特殊反撃
      const ts = ev.tgt === L ? 'bL' : 'bR', as = link || third ? null : ev.att === L ? 'bL' : 'bR';
      if (link) toast(`${ev.att.name}の連携攻撃!`); else if (third) toast(`${ev.att.name}の特殊反撃!`); else $(as).classList.add(as === 'bL' ? 'lungeL' : 'lungeR');
      beasts.cue(ev.att, 'attack', fast);
      await sleep(200);
      if (ev.hit) {
        if (ev.crit) { sfx.crit(); $('battle').classList.remove('flash'); void $('battle').offsetWidth; $('battle').classList.add('flash'); } else sfx.hit();
        beasts.cue(ev.tgt, 'hit', fast);
        $(ts).classList.add('shake');
        pop(ts, (link ? '連携 ' : '') + (ev.crit ? '必殺! ' : '') + (ev.shield ? '大盾 ' : '') + ev.dmg, ev.crit ? 'crit' : '');
        setCardHp(ts, ev.tgtHp, ev.tgt.maxhp);
      } else { sfx.miss(); pop(ts, evadeAt.has(ev.tgt.uid) && ev.att.team === 'enemy' ? (evadeAt.get(ev.tgt.uid) === 'cover' ? '見守り 回避' : '紅椿 回避') : 'MISS', 'miss'); }
      await sleep(260); if (as) $(as).classList.remove('lungeL', 'lungeR');
      await sleep(380); $(ts).classList.remove('shake');
      if (ev.kill) { $(ts).classList.add('dead'); await sleep(450); }
    }
    await sleep(200);
    await showExp(r.exp);
    beasts.closeCard();
    $('battle').classList.add('hidden'); $('battle').classList.remove('flash');
    await bondToasts(log0);
    for (const u of [a, d, ...r.events.filter((e) => e.role === 'link').map((e) => e.att)]) {
      if (u.alive || u.retreatShown) continue;
      u.retreatShown = true;
      if (u.boss) { if (storyOn()) await playScene([[u.id, S.BOSSES[u.id].death]], null, true); }
      else if (u.team === 'player' && !u.lord) toast(`${u.name}は撤退した……(次の話で復帰)`);
    }
    refreshDanger();
    busy--;
  }

  // 支援(rules.support): この戦闘で絆が上がった組を知らせる
  async function bondToasts(log0) {
    const name = (uid) => (st.units.find((u) => u.uid === uid) || {}).name;
    for (const l of st.log.slice(log0)) if (l.type === 'support') { toast(`${name(l.a)}と${name(l.b)}の絆が ${['', 'C', 'B', 'A'][l.rank]} になった`); await sleep(fast ? 300 : 700); }
  }

  // ---------- 1手戻す(操作ミスの取り消し) ----------
  // 味方が動く前の状態(乱数の状態も)を取っておき、戻す。同じ行動をやり直すと同じ結果になる(当たるまでやり直すことはできない)。
  // 取り消せるのは今の味方フェイズの行動だけ(敵フェイズに入ると消える)。
  let undoStack = [], pendingSnap = null;
  const deep = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  function snapState() {
    return { units: deep(st.units), turn: st.turn, phase: st.phase, log: deep(st.log), eseq: st.eseq, bossDefeated: st.bossDefeated, seized: st.seized, result: st.result, bonds: deep(st.bonds), rng: st.rng.getState() };
  }
  function undoAction() {
    if (busy || !st || st.phase !== 'player' || mode !== 'idle' || !undoStack.length) return;
    const { snap, name } = undoStack.pop();
    st.units = snap.units; st.turn = snap.turn; st.phase = snap.phase; st.log = snap.log; st.eseq = snap.eseq;
    st.bossDefeated = snap.bossDefeated; st.seized = snap.seized; st.result = snap.result; st.bonds = snap.bonds; st.rng.setState(snap.rng);
    st.log.push({ type: 'undo', t: st.turn, unit: name });
    pendingSnap = null; clearSel(); inspect = null; floats.length = 0; panelKey = ''; partyKey = ''; refreshDanger();
    sfx.cancel(); toast(`${name}の行動を取り消した`);
  }

  // ---------- プレイヤー操作 ----------
  function refreshDanger() { dangerSet = dangerOn && st ? C.dangerZone(st) : null; }
  function clearSel() { sel = null; reach = moveSet = atkSet = null; origin = null; targets = []; pendingTarget = null; techOpt = null; techPicks = []; techArea = null; techLand = null; mode = 'idle'; hideMenu(); $('forecast').classList.add('hidden'); }
  function hideMenu() { $('menu').classList.add('hidden'); }

  function selectUnit(u) {
    pendingSnap = snapState(); // 1手戻す: この味方が動く前の状態
    clearSel(); inspect = null; sel = u; mode = 'move'; sfx.select(); focusTile(u.x, u.y);
    reach = C.reachable(st, u); moveSet = new Set(); atkSet = new Set();
    for (const n of reach.values()) if (C.canStop(st, u, n.x, n.y)) moveSet.add(key(n.x, n.y));
    for (const k of moveSet) { const [x, y] = k.split(',').map(Number); for (const t of C.rangeTiles(st, x, y, u.weapon)) { const tk = key(t.x, t.y); if (!moveSet.has(tk)) atkSet.add(tk); } }
  }

  function foesInRange(u) { return u.weapon.type === 'staff' ? [] : C.alive(st, 'enemy').filter((e) => C.inRange(u.weapon, C.dist(u.x, u.y, e.x, e.y))); }
  function healable(u) { return C.healTargets(st, u); }

  function openMenu(u) {
    mode = 'menu'; targets = [];
    const m = $('menu'); m.innerHTML = '';
    const ICON = { 制圧: '♛', 攻撃: '⚔', 回復: '✚', 傷薬: '✿', 待機: '⌛', 戻る: '↩', 奥義: '✦', 合体: '✦' };
    const add = (label, fn, cls, title, sub) => { const b = document.createElement('button'); b.innerHTML = `<i>${ICON[label.slice(0, 2)] || ''}</i>${label}${sub ? `<small class="why">${sub}</small>` : ''}`; if (cls) b.className = cls; if (title) b.title = title; b.onclick = (e) => { e.stopPropagation(); sfx.select(); fn(); }; m.appendChild(b); };
    const foes = foesInRange(u), heals = healable(u);
    if (C.canSeize(st, u)) add('制圧', async () => { hideMenu(); st.seized = true; u.acted = true; C.endAction(st, u, 'seize', movedFrom(u)); sel = null; mode = 'idle'; await checkEnd(); }, 'primary');
    if (foes.length) add('攻撃', () => { hideMenu(); mode = 'target'; targets = foes; });
    if (heals.length) add('回復', () => { hideMenu(); mode = 'heal'; targets = heals; });
    // 改訂版の奥義・合体奥義(rules.art2 / combo2)。使える技は押せるボタン、使えない技は理由つきの押せないボタン
    if (C.techOptions && S.CFG.rules.art && (S.CFG.rules.art2 || S.CFG.rules.combo2)) {
      for (const o of C.techOptions(st, u)) add(`${o.partner ? '合体' : '奥義'} ${o.def.name}${o.partner ? `(${o.partner.name})` : ''}`, () => { hideMenu(); startTech(u, o); }, 'art', o.def.desc);
      for (const b of C.techBlocked(st, u)) add(`${b.partner ? '合体' : '奥義'} ${b.def.name}${b.partner ? `(${b.partner.name})` : ''}`, () => toast(b.reason), 'art off', `使えない: ${b.reason}`, b.reason);
    }
    // 奥義(設定の rules.art が ON の時だけ。1戦闘に1回)
    const art = C.artOf ? C.artOf(u) : null, artTs = art ? C.artTargets(st, u) : [];
    if (art && artTs.length) add(`奥義 ${art.name}`, () => {
      hideMenu();
      if (art.target === 'self') { mode = 'busy'; runArt(u, u); }
      else { mode = 'art'; targets = artTs; }
    }, 'art');
    // 合体奥義(rules.combo): 隣のまだ動いていない味方と2人で攻撃する
    const partners = C.comboPartners ? C.comboPartners(st, u) : [];
    if (partners.length && C.comboTargets(st, u).length) add('合体奥義', () => {
      hideMenu();
      if (partners.length === 1) { comboPartner = partners[0]; mode = 'combo'; targets = C.comboTargets(st, u); }
      else { mode = 'comboP'; targets = partners; toast('一緒に戦う味方を選ぶ'); }
    }, 'art');
    if (u.potions > 0 && u.hp < u.maxhp) add(`傷薬 (${u.potions})`, async () => { hideMenu(); const amt = C.usePotion(st, u); sfx.heal(); float(u, '+' + amt); await finishAction(u, 'potion'); });
    add('待機', () => finishAction(u, 'wait'));
    add('戻る', cancel);
    m.classList.remove('hidden');
  }

  function showForecast(u, e) {
    mode = 'forecast'; pendingTarget = e; artFc = false;
    const f = C.forecast(st, u, e);
    const tri = f.a.tri > 0 ? '<span class="adv">▲有利</span>' : f.a.tri < 0 ? '<span class="dis">▼不利</span>' : '';
    const row = (k, a, b) => `<tr><td>${a}</td><td class="k">${k}</td><td>${b}</td></tr>`;
    const d = f.d;
    $('forecast').innerHTML = `<table><tr><th class="p">${u.name} ${tri}</th><th></th><th class="e">${beasts.name(e)}</th></tr>
      ${row('HP', u.hp, e.hp)}${row('威力', f.a.dmg + (f.a.double ? ' ×2' : ''), d ? d.dmg + (d.double ? ' ×2' : '') : '—')}
      ${row('命中', f.a.hit + '%', d ? d.hit + '%' : '—')}${row('必殺', f.a.crit + '%', d ? d.crit + '%' : '—')}
      ${C.milestone() ? '' : row('武器', u.weapon.name, e.weapon.name)}</table>
      <div class="btns"><button class="primary" id="fcGo">戦う</button><button id="fcNo">やめる</button></div>`;
    const fc = $('forecast'); fc.classList.remove('hidden');
    fc.style.top = ((center(e.x, e.y).y + center(u.x, u.y).y) / 2 - camY > 330 ? 62 : 368) + 'px';
    $('fcGo').onclick = async (ev) => { ev.stopPropagation(); fc.classList.add('hidden'); mode = 'busy'; targets = []; await runCombat(u, e); await finishAction(u, 'attack'); };
    $('fcNo').onclick = (ev) => { ev.stopPropagation(); cancel(); };
  }

  // 奥義の予測(攻撃の奥義)。戦闘予測と同じ表に、奥義の名前と巻き込む敵を足す
  let artFc = false; // 表示中の予測が奥義のものか(やめた時に戻る先)
  function showArtForecast(u, e) {
    mode = 'forecast'; pendingTarget = e; artFc = true;
    const art = C.artOf(u), f = C.artForecast(st, u, e), d = f.d, splash = C.artSplash(st, u, e);
    const row = (k, a, b) => `<tr><td>${a}</td><td class="k">${k}</td><td>${b}</td></tr>`;
    $('forecast').innerHTML = `<div class="artname">✦ ${art.name}</div><div class="artsub">${art.desc}</div><table><tr><th class="p">${u.name}</th><th></th><th class="e">${beasts.name(e)}</th></tr>
      ${row('HP', u.hp, e.hp)}${row('威力', f.a.dmg, d ? d.dmg + (d.double ? ' ×2' : '') : '—')}
      ${row('命中', f.a.hit + '%', d ? d.hit + '%' : '—')}${row('必殺', f.a.crit + '%', d ? d.crit + '%' : '—')}</table>
      ${splash.length ? `<div class="artsub">巻き込む敵: ${splash.map((s) => `${beasts.name(s)}(${C.artForecast(st, u, s).a.dmg})`).join('・')}</div>` : ''}
      <div class="btns"><button class="primary" id="fcGo">放つ</button><button id="fcNo">やめる</button></div>`;
    const fc = $('forecast'); fc.classList.remove('hidden');
    fc.style.top = ((center(e.x, e.y).y + center(u.x, u.y).y) / 2 - camY > 330 ? 62 : 368) + 'px';
    $('fcGo').onclick = async (ev) => { ev.stopPropagation(); fc.classList.add('hidden'); mode = 'busy'; targets = []; await runArt(u, e); };
    $('fcNo').onclick = (ev) => { ev.stopPropagation(); cancel(); };
  }
  // 合体奥義の予測
  let comboPartner = null;
  function showComboForecast(u, p, e) {
    mode = 'forecast'; pendingTarget = e; artFc = 'combo';
    const f = C.comboForecast(st, u, p, e);
    $('forecast').innerHTML = `<div class="artname">✦ ${C.comboNameOf(u, p)}</div><div class="artsub">${u.name}と${p.name}の合体奥義。2人とも奥義を使い、${p.name}の行動も終わる。必ず当たり、反撃を受けない</div>
      <table><tr><th class="p">${u.name}・${p.name}</th><th></th><th class="e">${beasts.name(e)}</th></tr>
      <tr><td>${f.a.dmg} + ${f.b.dmg}</td><td class="k">威力</td><td>HP ${e.hp}</td></tr></table>
      <div class="btns"><button class="primary" id="fcGo">放つ</button><button id="fcNo">やめる</button></div>`;
    const fc = $('forecast'); fc.classList.remove('hidden');
    fc.style.top = ((center(e.x, e.y).y + center(u.x, u.y).y) / 2 - camY > 330 ? 62 : 368) + 'px';
    $('fcGo').onclick = async (ev) => { ev.stopPropagation(); fc.classList.add('hidden'); mode = 'busy'; targets = []; await runCombo(u, p, e); };
    $('fcNo').onclick = (ev) => { ev.stopPropagation(); cancel(); };
  }
  async function runCombo(u, p, t) {
    busy++;
    if (t.boss && !t.quoted && storyOn()) { t.quoted = true; await playScene([[t.id, S.BOSSES[t.id].pre]], null, true); }
    const log0 = st.log.length;
    await artCutIn(u, { name: C.comboNameOf(u, p) }, p);
    const r = C.useCombo(st, u, p, t);
    for (const ev of r.events) {
      if (ev.hit) { beasts.cue(ev.tgt, 'hit', fast); sfx.hit(); float(ev.tgt, ev.dmg, '#ffb15e'); }
      await sleep(fast ? 250 : 520);
    }
    await sleep(300);
    await showExp(r.exp);
    await bondToasts(log0);
    if (!t.alive && t.boss && storyOn()) await playScene([[t.id, S.BOSSES[t.id].death]], null, true);
    busy--;
    await finishAction(u, 'art');
  }
  // 奥義のカットイン: 立ち絵と奥義の名前を、画面を横切る帯で見せる(合体奥義は2人)
  async function artCutIn(u, art, p) {
    const el = $('artcut'), face = (x) => `<img src="${faceSrc(x)}" class="${x.portrait ? '' : 'sprite'}">`;
    el.innerHTML = `<div class="band">${face(u)}${p ? face(p) : ''}<div class="txt"><small>${p ? `${u.name}・${p.name}` : u.name}</small><b>${art.name}</b></div></div>`;
    el.className = ''; void el.offsetWidth; el.className = 'show';
    sfx.crit();
    await sleep(fast ? 700 : 1300);
    el.className = 'hidden';
  }
  // 奥義を使う(演出込み)。終わったら行動を終える
  async function runArt(u, t) {
    busy++;
    const art = C.artOf(u);
    const boss = t.boss ? t : null;
    if (boss && !boss.quoted && storyOn()) { boss.quoted = true; await playScene([[boss.id, S.BOSSES[boss.id].pre]], null, true); }
    await artCutIn(u, art);
    const r = C.useArt(st, u, t);
    if (art.id === 'rally') { sfx.heal(); float(t, '再行動', '#ffd866'); toast(`${t.name}がもう一度行動できる`); }
    if (art.id === 'bulwark') { sfx.select(); float(u, '不落', '#ffd866'); toast(`次の敵フェイズの終わりまで、${u.name}が隣の味方をかばう`); }
    if (r.heals.length) applyHeals(r.heals);
    for (const ev of r.events) {
      beasts.cue(ev.att, 'attack', fast);
      if (ev.hit) { beasts.cue(ev.tgt, 'hit', fast); if (ev.crit) sfx.crit(); else sfx.hit(); float(ev.tgt, (ev.crit ? '必殺! ' : '') + (ev.shield ? '大盾 ' : '') + ev.dmg, ev.att.team === 'player' ? '#ffb15e' : '#ff6b6b'); }
      else { sfx.miss(); float(ev.tgt, 'MISS', '#cccccc'); }
      await sleep(fast ? 250 : 520);
    }
    await sleep(300);
    await showExp(r.exp);
    for (const x of [t, ...r.events.map((e) => e.tgt), u]) {
      if (x.alive || x.retreatShown) continue;
      x.retreatShown = true;
      if (x.boss) { if (storyOn()) await playScene([[x.id, S.BOSSES[x.id].death]], null, true); }
      else if (x.team === 'player' && !x.lord) toast(`${x.name}は撤退した……(次の話で復帰)`);
    }
    busy--;
    await finishAction(u, 'art');
  }

  // ---------- 改訂版の奥義・合体奥義(ART2。rules.art2 / combo2) ----------
  // 予測はエンジンの previewTech(実際の処理を盤面の写しで動かしたもの)なので、表示と結果が一致する。
  // 演出は結果(TechResult の steps)を順に見せるだけで、戦闘の処理には関わらない(早送り・省略でも結果は同じ)。
  S.uiState = () => ({ mode, techPicks, techArea, techLand, sel: sel && sel.name }); // 確認用(演出・テストから今の操作状態を読む)
  function startTech(u, o) {
    techOpt = o; techArea = null; techLand = null;
    if (o.def.pick === 'self' && o.picks.length === 1) { showTechForecast(u, o, o.picks[0]); return; }
    mode = 'tech'; techPicks = o.picks;
    const near = o.picks.slice().sort((a, b) => C.dist(u.x, u.y, a.x, a.y) - C.dist(u.x, u.y, b.x, b.y))[0];
    if (near) focusTile(near.x, near.y, true); // 画面の外の相手も見えるように
    toast(o.def.pick === 'tile' ? '範囲の中心にするマスを選ぶ(空きマスも選べる)' : o.def.pick === 'ally' ? '味方を選ぶ' : '相手を選ぶ');
  }
  const SURE = '<span class="sure">確定</span>', MAYBE = '<span class="maybe">確率</span>';
  function techStepHtml(r) {
    const rows = [];
    for (const s of r.steps) {
      if (s.k === 'strike') rows.push(`<li>${SURE} ${s.att.name} → ${beasts.name(s.tgt)}: ${s.crit ? '<b class="crit">必殺</b> ' : ''}${s.dmg}ダメージ${s.rate !== 1 ? `(${Math.round(s.rate * 100)}%)` : ''}${s.kill ? ' <b>撃破</b>' : ` 残りHP ${s.hp}`}</li>`);
      else if (s.k === 'heal') rows.push(`<li>${SURE} ${s.unit.name} HP+${s.amt}</li>`);
      else if (s.k === 'move') rows.push(`<li>${SURE} ${s.unit.name}が踏み込む(青いマス)</li>`);
      else if (s.k === 'react') rows.push(`<li>${SURE} ${s.unit.name}が再行動できる(奥義は戻らない)</li>`);
      else if (s.k === 'canto') rows.push(`<li>${SURE} ${s.unit.name}が移動${s.mov}まで再移動できる(しなくてもよい・その後は攻撃・回復・道具なし)</li>`);
      else if (s.k === 'effect') rows.push(`<li>${SURE} ${s.unit.name}: ${s.text}(次の敵フェイズの終わりまで)</li>`);
    }
    if (r.id === 'camellia2' || r.id === 'C12') rows.push(`<li>${MAYBE} 反撃の命中・ダメージは敵の攻撃の時に通常どおり判定(必殺の確定は上のとおり)</li>`);
    if (r.id === 'C13' || r.id === 'C14') rows.push(`<li>${MAYBE} 特殊反撃は、担当者の反撃射程にいる敵だけ。担当者が倒れていればフィオナが通常の反撃</li>`);
    if (r.id === 'bulwark2' || r.id === 'C03' || r.id === 'C10') rows.push(`<li>${MAYBE} フィオナの反撃は通常どおり判定</li>`);
    if (!rows.length) rows.push('<li>効果のある相手がいない</li>');
    return `<ul class="techsteps">${rows.join('')}</ul>`;
  }
  function showTechForecast(u, o, pk) {
    mode = 'forecast'; artFc = 'tech';
    const r = C.previewTech(st, u, o.def.id, pk, o.partner);
    techArea = r.area; techLand = null;
    for (const s of r.steps) if (s.k === 'move') techLand = s.to;
    const cost = o.partner ? `${u.name}と${o.partner.name}の2人の奥義を使い、2人とも行動を終える` : `${u.name}の奥義を使い、行動を終える`;
    const exp = r.steps.some((s) => s.k === 'strike') ? `経験値は${u.name}だけ(撃破・ダメージで変わる)` : r.heals.length ? `経験値は${u.name}だけ(回復1回ぶん)` : '経験値なし';
    $('forecast').innerHTML = `<div class="artname">✦ ${o.def.name}</div><div class="artsub">${o.def.desc}</div>
      ${techStepHtml(r)}<div class="artsub">${cost}${r.react ? '(再行動を除く)' : ''}。${exp}</div>
      <div class="btns"><button class="primary" id="fcGo">放つ</button><button id="fcNo">やめる</button></div>`;
    const fc = $('forecast'); fc.classList.remove('hidden');
    fc.style.top = (center(pk.x, pk.y).y - camY > 330 ? 62 : 368) + 'px';
    $('fcGo').onclick = async (ev) => { ev.stopPropagation(); fc.classList.add('hidden'); mode = 'busy'; techPicks = []; await runTech(u, o, pk); };
    $('fcNo').onclick = (ev) => { ev.stopPropagation(); cancel(); };
  }
  async function runTech(u, o, pk) {
    busy++;
    const t = pk.unit;
    if (t && t.boss && !t.quoted && storyOn()) { t.quoted = true; await playScene([[t.id, S.BOSSES[t.id].pre]], null, true); }
    const log0 = st.log.length;
    await artCutIn(u, { name: o.def.name }, o.partner);
    const r = C.useTech(st, u, o.def.id, pk, o.partner);
    S.lastTech = r; // 演出の差し替え用: 技ID・名前・使用者・相方・手順・対象・座標・量をそのまま読める
    for (const s of r.steps) {
      if (s.k === 'strike') {
        float(s.att, '⚔', '#ffd866'); await sleep(fast ? 120 : 260);
        if (s.crit) sfx.crit(); else sfx.hit();
        beasts.cue(s.tgt, 'hit', fast);
        float(s.tgt, (s.crit ? '必殺! ' : '') + (s.dmg || 0), '#ffb15e');
        await sleep(fast ? 250 : 520);
      } else if (s.k === 'heal') { sfx.heal(); float(s.unit, '+' + s.amt); await sleep(fast ? 150 : 300); }
      else if (s.k === 'move') { const to = s.unit; const end = { x: to.x, y: to.y }; to.x = s.from.x; to.y = s.from.y; await animateMove(to, [s.from, end]); to.x = end.x; to.y = end.y; }
      else if (s.k === 'effect') { sfx.select(); float(s.unit, '✦', '#ffd866'); toast(`${s.unit.name}: ${s.text}`); await sleep(fast ? 300 : 700); }
      else if (s.k === 'react') { sfx.heal(); float(s.unit, '再行動', '#ffd866'); toast(`${s.unit.name}がもう一度行動できる`); await sleep(fast ? 200 : 400); }
    }
    techArea = null; techLand = null;
    await sleep(300);
    await showExp(r.exp);
    await bondToasts(log0);
    for (const x of new Set([u, o.partner, ...r.steps.filter((s) => s.k === 'strike').map((s) => s.tgt)].filter(Boolean))) {
      if (x.alive || x.retreatShown) continue;
      x.retreatShown = true;
      if (x.boss) { if (storyOn()) await playScene([[x.id, S.BOSSES[x.id].death]], null, true); }
      else if (x.team === 'player' && !x.lord) toast(`${x.name}は撤退した……(次の話で復帰)`);
    }
    refreshDanger();
    busy--;
    if (r.canto && r.canto.alive && !C.outcome(st)) {
      // 再移動(流星一閃・風舞う紅椿)。終わったら行動を終える
      cantoUnit = r.canto; moveSet = new Set(C.cantoTiles(st, cantoUnit).map((p) => key(p.x, p.y)));
      reach = C.cantoReach(st, cantoUnit); mode = 'canto';
      cantoDone = () => finishAction(u, 'art', r.react);
      toast(`${cantoUnit.name}は移動${cantoUnit.canto}まで再移動できる(今のマスを押すとその場で終了)`);
      return;
    }
    await finishAction(u, 'art', r.react);
  }
  async function doCanto(x, y) {
    const m = cantoUnit, path = C.pathTo(reach, x, y);
    mode = 'busy'; busy++; await animateMove(m, path); busy--;
    m.x = path[0].x; m.y = path[0].y; // animateMove が動かした位置を戻し、エンジンで動かす
    C.useCanto(st, m, x, y);
    endCanto();
  }
  function stayCanto() { if (!cantoUnit) return; C.useCanto(st, cantoUnit, cantoUnit.x, cantoUnit.y); endCanto(); }
  function endCanto() { const done = cantoDone; cantoUnit = null; cantoDone = null; moveSet = null; reach = null; if (done) done(); }
  const movedFrom = (u) => !!origin && (origin.x !== u.x || origin.y !== u.y);
  async function finishAction(u, kind, react) {
    if (pendingSnap) { undoStack.push({ snap: pendingSnap, name: u.name }); pendingSnap = null; }
    hideMenu(); $('forecast').classList.add('hidden');
    C.endAction(st, u, kind, movedFrom(u));
    if (u.alive) u.acted = true;
    if (react && react === u && u.alive) u.acted = false; // 祈りの剣: リリアは再行動(奥義は戻らない)
    sel = null; reach = moveSet = atkSet = null; origin = null; targets = []; mode = 'idle';
    refreshDanger();
    if (await checkEnd()) return;
    if (!C.alive(st, 'player').some((p) => !p.acted)) { await sleep(300); endPlayerPhase(); }
  }

  function cancel() {
    if (busy) return;
    sfx.cancel();
    if (mode === 'canto') { stayCanto(); return; }
    if (mode === 'forecast' && artFc === 'tech') { $('forecast').classList.add('hidden'); techArea = null; techLand = null; if (techOpt.picks.length === 1 && techOpt.def.pick === 'self') openMenu(sel); else mode = 'tech'; return; }
    if (mode === 'tech') { techPicks = []; openMenu(sel); return; }
    if (mode === 'forecast') { $('forecast').classList.add('hidden'); mode = artFc === 'combo' ? 'combo' : artFc ? 'art' : 'target'; pendingTarget = null; }
    else if (mode === 'target' || mode === 'heal' || mode === 'art' || mode === 'combo' || mode === 'comboP') { openMenu(sel); }
    else if (mode === 'menu') { hideMenu(); if (origin) { sel.x = origin.x; sel.y = origin.y; } const u = sel; selectUnit(u); }
    else if (mode === 'move') clearSel();
    else inspect = null;
  }

  async function onTile(x, y) {
    if (busy || !st || st.phase !== 'player') return;
    const u = C.unitAt(st, x, y);
    if (mode === 'idle') {
      if (u && u.team === 'player' && !u.acted) selectUnit(u);
      else if (u && u.team === 'enemy') {
        sfx.select();
        if (inspect && inspect.unit === u) inspect = null;
        else { const r = C.reachable(st, u), mv = new Set(); if (u.ai !== 'boss') for (const n of r.values()) if (C.canStop(st, u, n.x, n.y)) mv.add(key(n.x, n.y)); inspect = { unit: u, move: mv, threat: C.threatTiles(st, u) }; beasts.cue(u, 'threat', fast); }
      } else inspect = null;
    } else if (mode === 'move') {
      if (moveSet.has(key(x, y))) {
        origin = { x: sel.x, y: sel.y };
        const path = C.pathTo(reach, x, y);
        mode = 'busy'; busy++; await animateMove(sel, path); busy--;
        openMenu(sel);
      } else if (u && u.team === 'player' && !u.acted && u !== sel) selectUnit(u);
      else cancel();
    } else if (mode === 'target') {
      if (u && targets.includes(u)) { sfx.select(); showForecast(sel, u); }
    } else if (mode === 'art') {
      if (u && targets.includes(u)) {
        sfx.select();
        if (u.team === 'enemy') showArtForecast(sel, u);
        else { mode = 'busy'; targets = []; await runArt(sel, u); }
      }
    } else if (mode === 'tech') {
      const pk = techPicks.find((p) => p.x === x && p.y === y);
      if (pk) { sfx.select(); showTechForecast(sel, techOpt, pk); }
    } else if (mode === 'canto') {
      if (moveSet && moveSet.has(key(x, y))) await doCanto(x, y);
      else if (cantoUnit && x === cantoUnit.x && y === cantoUnit.y) stayCanto();
    } else if (mode === 'comboP') {
      if (u && targets.includes(u)) { sfx.select(); comboPartner = u; mode = 'combo'; targets = C.comboTargets(st, sel); }
    } else if (mode === 'combo') {
      if (u && targets.includes(u)) { sfx.select(); showComboForecast(sel, comboPartner, u); }
    } else if (mode === 'heal') {
      if (u && targets.includes(u)) {
        mode = 'busy'; targets = []; busy++;
        const h = sel, r = C.doHeal(st, h, u); sfx.heal(); float(u, '+' + r.amt);
        await sleep(500); await showExp(r.exp); busy--;
        await finishAction(h, 'heal');
      }
    }
  }

  function tileFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * CW + camX, py = ((e.clientY - r.top) / r.height) * CH + camY;
    const a = (px - OX) / HW, b = (py - OY) / HH, x = Math.floor((a - b) / 2), y = Math.floor((a + b) / 2);
    const g = x >= 0 && y >= 0 && x < W && y < H ? { x, y } : null;
    if (!st) return g;
    // 地面のマスに意味があればそれを優先、なければキャラの体(上にはみ出た部分)をクリックしたとみなす
    if (g && (C.unitAt(st, x, y) || (mode === 'move' && moveSet && moveSet.has(key(x, y))))) return g;
    let best = null;
    for (const u of st.units) {
      if (!u.alive) continue;
      const p = center(u.x, u.y), b = beasts.placement(u, HW);
      const inside = b ? Math.abs(px - p.x - b.dx) < b.w / 2 && py > p.y - b.h + 9
        : Math.abs(px - p.x) < 24 && py > p.y - UNIT_H + 12;
      if (inside && py < p.y + 16 && (!best || u.y - u.x > best.y - best.x)) best = u;
    }
    return best ? { x: best.x, y: best.y } : g;
  }
  // マウスとタッチの両方を Pointer Events で受ける。タッチではホバーがないので、タップした位置をカーソルにする
  const isTouch = (e) => e.pointerType === 'touch' || e.pointerType === 'pen';
  canvas.addEventListener('pointermove', (e) => {
    if (isTouch(e)) return;
    const p = tileFromEvent(e);
    if (p && st && !busy && (p.x !== hover?.x || p.y !== hover?.y)) {
      const u = C.unitAt(st, p.x, p.y);
      if (u && u !== inspect?.unit) beasts.cue(u, 'alert', fast);
    }
    hover = p;
  });
  canvas.addEventListener('pointerleave', (e) => { if (!isTouch(e)) hover = null; });
  // ドラッグ(スワイプ)・ホイール・矢印キー(WASD)でマップをスクロール
  let drag = null, dragged = false;
  canvas.addEventListener('pointerdown', (e) => { if (e.button === 0 && e.isPrimary) { drag = { x: e.clientX, y: e.clientY, cx: camX, cy: camY }; dragged = false; } });
  window.addEventListener('pointermove', (e) => {
    if (!drag || !e.isPrimary) return;
    const k = CW / canvas.getBoundingClientRect().width, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!dragged && Math.hypot(dx, dy) < (isTouch(e) ? 12 : 6)) return; // 指のぶれをタップとして扱う
    dragged = true; setCam(drag.cx - dx * k, drag.cy - dy * k);
  });
  window.addEventListener('pointerup', () => { drag = null; });
  window.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); setCam(camX + (e.shiftKey ? e.deltaY : e.deltaX), camY + (e.shiftKey ? 0 : e.deltaY)); }, { passive: false });
  canvas.addEventListener('click', (e) => { if (dragged) { dragged = false; return; } const t = tileFromEvent(e); if (t) { hover = t; onTile(t.x, t.y); } });
  $('game').addEventListener('contextmenu', (e) => { e.preventDefault(); if (st && mode !== 'title') cancel(); });
  $('btnCancel').onclick = () => { if (st && mode !== 'title') cancel(); };
  // 自動の画面確認用: 盤面と、マスを指定した操作(クリックと同じ処理)
  S.uiDebug = { st: () => st, mode: () => mode, tap: (x, y) => onTile(x, y) };
  document.addEventListener('keydown', (e) => {
    if (S.labOpen) return; // 設定画面で入力中はゲーム側のキー操作を止める
    if (e.key === 'Escape') cancel();
    if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); undoAction(); }
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }[e.key];
    if (mv && st && mode !== 'title' && !dlgAdvance) { const b = camTarget || { x: camX, y: camY }; camTarget = clampCam(b.x + mv[0] * 140, b.y + mv[1] * 110); }
    if ((e.key === ' ' || e.key === 'Enter') && dlgAdvance) { e.preventDefault(); dlgAdvance(); }
  });
  $('btnUndo').onclick = () => undoAction();
  $('btnEnd').onclick = () => { if (!busy && st && st.phase === 'player' && (mode === 'idle' || mode === 'move')) { clearSel(); inspect = null; endPlayerPhase(); } };
  $('btnDanger').onclick = () => { dangerOn = !dangerOn; $('btnDanger').classList.toggle('on', dangerOn); refreshDanger(); };
  $('btnHelp').onclick = () => { $('pausePanel').classList.add('hidden'); $('helpPanel').classList.toggle('hidden'); };
  $('btnMenu').onclick = () => { $('helpPanel').classList.add('hidden'); $('pauseInfo').textContent = st ? `第${stageIdx + 1}話 / ${playMode === 'chapter' ? '章別テスト' : '通しプレイ'} / シード ${st.seed} / ${S.CFG.preset}` : ''; $('pausePanel').classList.toggle('hidden'); };
  const idleNow = () => st && !busy && st.phase === 'player' && !ended;
  $('pmRetry').onclick = () => { if (!idleNow()) return; $('pausePanel').classList.add('hidden'); startStage(true); };
  $('pmTitle').onclick = () => { if (!idleNow()) return; $('pausePanel').classList.add('hidden'); clearSel(); inspect = null; st = null; showTitle(); };
  $('pmReview').onclick = () => { if (st) S.labui.openExport('レビュー用データ(戦闘の途中経過)', (withLog) => L.review(st, withLog), `review_stage${stageIdx + 1}_partial`); };
  $('pmClose').onclick = () => $('pausePanel').classList.add('hidden');
  $('btnFast').onclick = () => { fast = !fast; $('btnFast').classList.toggle('on', fast); };
  $('btnSound').onclick = () => { soundOn = !soundOn; $('btnSound').textContent = soundOn ? '音 ON' : '音 OFF'; };

  // ---------- フェイズ進行 ----------
  function applyHeals(heals) { if (heals.length) sfx.heal(); for (const h of heals) float(h.unit, '+' + h.amt); }

  async function endPlayerPhase() {
    if (busy) return;
    busy++; undoStack = []; pendingSnap = null;
    applyHeals(C.startPhase(st, 'enemy'));
    sfx.phase(); await banner('ENEMY PHASE', 'enemy', '敵軍フェイズ');
    for (const e of C.alive(st, 'enemy')) {
      if (!e.alive) continue;
      const p = C.planEnemy(st, e);
      if (p.path.length > 1 || p.target) beasts.cue(e, p.target ? 'threat' : 'alert', fast);
      if ((p.path.length > 1 || p.target) && focusTile(e.x, e.y)) await sleep(280);
      if (p.path.length > 1) { await animateMove(e, p.path); if (focusTile(e.x, e.y)) await sleep(200); }
      if (p.target) { await sleep(120); await runCombat(e, p.target); }
      e.acted = true;
      if (await checkEnd()) { busy--; return; }
      if (p.path.length > 1 || p.target) await sleep(80);
    }
    st.turn++;
    const spawned = C.spawnReinforcements(st);
    applyHeals(C.startPhase(st, 'player'));
    refreshDanger();
    if (await checkEnd()) { busy--; return; }
    if (spawned.length) { await banner('敵増援!', 'enemy', `${spawned.length}体の敵が現れた`, 1100); }
    { const l = C.lord(st); if (l) focusTile(l.x, l.y); }
    sfx.phase(); await banner('PLAYER PHASE', 'player', `ターン ${st.turn}`);
    busy--;
  }

  let ended = false;
  async function checkEnd() {
    if (ended) return true;
    const o = C.outcome(st);
    if (!o) return false;
    ended = true; clearSel(); inspect = null; busy++;
    C.finish(st, o); recordReview();
    await sleep(400);
    if (o === 'win') await stageClear(); else gameOver();
    busy--;
    return true;
  }

  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ stage: stageIdx, roster, preset: S.CFG.preset })); } catch (e) { /* 保存不可 */ } }
  function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { return null; } }

  // レビュー用データ: 終わった戦闘を直近12件まで覚えておく(通しプレイの記録をまとめて出力できる)
  function loadHistory() { try { history = JSON.parse(localStorage.getItem(REVIEW_KEY) || '[]'); } catch (e) { history = []; } if (!Array.isArray(history)) history = []; }
  function recordReview() {
    lastReview = L.review(st);
    history.push(lastReview); while (history.length > 12) history.shift();
    for (;;) { try { localStorage.setItem(REVIEW_KEY, JSON.stringify(history)); break; } catch (e) { if (history.length <= 1) break; history.shift(); } }
  }
  const strip = (r, withLog) => { if (withLog !== false) return r; const o = Object.assign({}, r); delete o.log; return o; };
  const exportLast = () => S.labui.openExport(`レビュー用データ(第${lastReview.stage}話)`, (withLog) => strip(lastReview, withLog), `review_stage${lastReview.stage}_${lastReview.result}_seed${lastReview.seed}`);
  const exportHistory = () => S.labui.openExport(`レビュー用データ(記録済みの${history.length}戦闘)`, (withLog) => L.bundle(history.map((r) => strip(r, withLog))), 'review_bundle');

  function partyHtml(sum) {
    const tier = C.tierFor(Math.min(stageIdx, S.STAGES.length - 1));
    const pb = (c) => (C.milestone() && Array.isArray(c.powBonus) ? c.powBonus[tier] || 0 : 0); // v0.3.0: 話の節目の加算(この話での値)
    return `<div class="party">${roster.map((r) => { const c = S.CHARS[r.id], p = sum && sum.perChar[r.id]; return `<div class="pcard"><img src="assets/portraits/${c.asset}.webp"><b>${c.name}</b>${c.cls}　Lv ${r.lv}<div class="st">HP ${r.maxhp}　攻 ${r.pow + pb(c)}　技 ${r.skl}<br>速 ${r.spd}　守 ${r.def}　魔防 ${r.res}<br>${C.milestone() ? (pb(c) ? `節目の加算 +${pb(c)}` : '') : c.weapons[tier].name}${p ? `<br><span class="rs">撃破 ${p.kills}・与 ${p.dmgDealt}・被 ${p.dmgTaken}<br>EXP +${p.exp}${p.aliveEnd ? '' : '・戦闘不能'}</span>` : ''}</div></div>`; }).join('')}</div>`;
  }

  // 結果画面。btns: [[ラベル, 処理, primary?], ...]。レビュー出力ボタンは常に付ける
  function showResult(h1, cls, text, body, btns) {
    const r = $('result'); r.classList.remove('hidden');
    r.innerHTML = `<h1 class="${cls || ''}">${h1}</h1><p>${text}</p>${body || ''}<div class="btns" id="rsBtns"></div><div class="btns sub"><button id="rsReview">レビュー用データ出力</button>${history.length > 1 ? `<button id="rsReviewAll">記録済み ${history.length} 戦闘をまとめて出力</button>` : ''}</div>`;
    for (const [label, fn, primary] of btns) { const b = document.createElement('button'); b.textContent = label; if (primary) b.className = 'primary'; b.onclick = () => { r.classList.add('hidden'); fn(); }; $('rsBtns').appendChild(b); }
    $('rsReview').onclick = exportLast;
    if ($('rsReviewAll')) $('rsReviewAll').onclick = exportHistory;
  }
  const toTitle = () => { st = null; showTitle(); };

  async function stageClear() {
    sfx.win(); await banner('STAGE CLEAR', 'gold', `第${stageIdx + 1}話 ${st.stage.title}`, 1800);
    C.syncRoster(st, roster);
    const cleared = st.stage, last = stageIdx === S.STAGES.length - 1, sum = lastReview.summary, n = stageIdx + 1;
    const info = `${st.turn}ターン・シード ${st.seed}・設定 ${S.CFG.preset}`;
    if (storyOn()) await playScene(cleared.outro, cleared.bg);
    if (playMode === 'chapter') { showResult(`第${n}話 クリア`, '', `章別テスト(標準ロスター)　${info}`, partyHtml(sum), [['もう一度', () => startStage(true), true], ['タイトルへ', toTitle]]); return; }
    if (last) {
      // 15話の設定(v0.4.0〜)は、6話版のエンディング(女帝ヘルガとの会話)を流さない。6話の設定は原版どおり流す
      const extended = S.STAGES.length > 6;
      if (storyOn() && !extended) await playScene(S.ENDING, 'ending');
      try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* noop */ }
      // 見出し: 6話の設定は原版どおり「第一部 クリア」。15話の設定は話の数を出す
      const heading = extended ? `全${S.STAGES.length}話 クリア` : '第一部 クリア';
      showResult(heading, '', `全${S.STAGES.length}話を通しで攻略しました。　${info}`, partyHtml(sum), [['タイトルへ', toTitle, true]]); return;
    }
    stageIdx++; save();
    showResult(`第${n}話 クリア`, '', `自動セーブしました。次は 第${stageIdx + 1}話「${S.STAGES[stageIdx].title}」　${info}`, partyHtml(sum), [['次の話へ', () => startStage(), true], ['タイトルへ', toTitle]]);
  }

  function gameOver() {
    sfx.lose();
    showResult('GAME OVER', 'lose', `${C.loseText()}　(第${stageIdx + 1}話・${st.turn}ターン・シード ${st.seed})`, '', [['この話をやり直す', () => startStage(true), true], ['タイトルへ', toTitle]]);
  }

  async function startStage(skipIntro) {
    // 設定はここ(章の開始・やり直し)でだけ反映する。戦闘の途中でルールが変わることはない
    K.apply(K.loadStored());
    let joined = [];
    roster = roster.filter((r) => S.CHARS[r.id]);
    if (playMode === 'chapter') roster = C.standardRoster(stageIdx); else joined = C.joinRoster(roster, stageIdx);
    const stage = S.STAGES[stageIdx];
    $('title').classList.add('hidden'); $('result').classList.add('hidden'); $('pausePanel').classList.add('hidden');
    ended = false; busy = 0; st = null; hover = null; undoStack = []; pendingSnap = null; clearSel(); inspect = null; floats.length = 0;
    $('stageNo').textContent = `STAGE ${stageIdx + 1}`; $('chapter').textContent = stage.title; partyKey = '';
    busy++;
    const sprites = beasts.prepare(stageIdx + 1, stage, loadImg);
    if (!skipIntro && storyOn()) await playScene(stage.intro, stage.bg);
    await sprites;
    st = C.createBattle(stageIdx, roster, fixedSeed === null ? undefined : fixedSeed); L.begin(st, roster, playMode);
    buildMap(); { const l = C.lord(st); focusTile(l.x, l.y, true, true); } refreshDanger(); panelKey = '';
    await banner(`第${stageIdx + 1}話　${stage.title}`, 'gold', `勝利条件:${C.objectiveText(st)}`, 1900);
    if (!skipIntro && !storyOn() && stageIdx > 0 && joined.length) await banner(joined.map((id) => S.CHARS[id].name).join('・') + ' 加入', 'gold', `出撃 ${C.alive(st, 'player').length}人`, 1500);
    sfx.phase(); await banner('PLAYER PHASE', 'player', 'ターン 1');
    busy = 0; mode = 'idle';
  }

  function showTitle() {
    mode = 'title'; $('title').classList.remove('hidden'); $('chapterSel').classList.add('hidden');
    const cfg = K.loadStored(), sv = loadSave();
    $('titleSub').textContent = `設定:${cfg.preset}${cfg.basedOn ? `(${cfg.basedOn} を編集)` : ''}　v${K.APP_VERSION}`;
    ['btnNew', 'btnChapter', 'btnSettings'].forEach((id) => $(id).classList.remove('hidden')); $('loading').classList.add('hidden');
    $('btnContinue').classList.toggle('hidden', !sv);
    if (sv) $('btnContinue').textContent = `つづきから(第${sv.stage + 1}話)`;
  }
  $('btnNew').onclick = () => { sfx.select(); playMode = 'campaign'; fixedSeed = null; roster = []; stageIdx = 0; startStage(); };
  $('btnContinue').onclick = () => { const sv = loadSave(); if (!sv) return; sfx.select(); playMode = 'campaign'; fixedSeed = null; roster = sv.roster; stageIdx = sv.stage; startStage(); };
  $('btnSettings').onclick = () => { sfx.select(); S.labui.openSettings(); };
  // 章別テスト: 任意の話を標準ロスターで開始する
  $('btnChapter').onclick = () => {
    sfx.select();
    const cfg = K.apply(K.loadStored());
    $('chapterList').innerHTML = S.STAGES.map((s, i) => { const r = C.standardRoster(i); return `<button data-i="${i}"><b>第${i + 1}話 ${s.title}</b><small>${r.map((x) => `${S.CHARS[x.id].name} Lv${x.lv}`).join('・')}</small></button>`; }).join('');
    $('chapterNote').textContent = `設定 ${cfg.preset} の標準ロスターで開始します(既存メンバーは各話の stdLv、その話の加入者は加入時レベル)。`;
    $('chapterSel').classList.remove('hidden');
  };
  $('chapterList').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const v = $('seedInput').value.trim();
    fixedSeed = /^\d+$/.test(v) ? Number(v) % 4294967296 : null;
    sfx.select(); playMode = 'chapter'; stageIdx = Number(b.dataset.i); roster = []; startStage();
  });
  $('chapterBack').onclick = () => $('chapterSel').classList.add('hidden');

  function fit() {
    const s = Math.min(window.innerWidth / 1240, window.innerHeight / 720), g = $('game');
    // 指で操作する小さい画面では、主要なボタンを大きくする(css の body.touch)
    document.body.classList.toggle('touch', s < 0.8 && window.matchMedia('(pointer: coarse)').matches);
    g.style.transform = `scale(${s})`; g.style.left = (window.innerWidth - 1240 * s) / 2 + 'px'; g.style.top = (window.innerHeight - 720 * s) / 2 + 'px';
  }
  window.addEventListener('resize', fit); fit();
  setInterval(updatePanels, 100);
  requestAnimationFrame(render);
  loadHistory();
  preload().then(async () => {
    showTitle();
    // 章別テストの直リンク。通しプレイのセーブは使わない。
    const params = new URLSearchParams(location.search);
    const chapter = Number(params.get('chapter'));
    if (!Number.isInteger(chapter) || chapter < 7 || chapter > 15 || chapter > K.loadStored().stages.length) return;
    await window.__srpg.jump(chapter - 1);
    if (params.get('focus') === 'boss') {
      const boss = st.units.find(u => u.boss);
      if (boss) focusTile(boss.x, boss.y, true, true);
    }
  });

  // デバッグ・検証用フック
  S.game = {
    get lastReview() { return lastReview; }, get history() { return history; }, exportLast, exportHistory,
    clearHistory() { history = []; lastReview = null; try { localStorage.removeItem(REVIEW_KEY); } catch (e) { /* noop */ } },
    clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* noop */ } },
    hasSave: () => !!loadSave(), inBattle: () => !!st, refreshTitle() { if (mode === 'title') showTitle(); },
  };
  window.__srpg = { get roster() { return roster; }, center: (x, y) => { const p = center(x, y); return { x: p.x - camX, y: p.y - camY }; }, focusTile, get cam() { return { x: camX, y: camY }; }, get st() { return st; }, get mode() { return mode; }, get busy() { return busy; }, onTile, jump: (i, seed) => { playMode = 'chapter'; fixedSeed = seed === undefined ? null : seed; stageIdx = i; return startStage(true); } };
})();
