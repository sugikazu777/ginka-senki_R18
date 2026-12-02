// AI-B: 自動シミュレーション用の味方AI(改善版)。ゲーム本体のルール・敵AIには手を加えない。
//
// 方針(特定のステージ向けの知識は持たない。試行をまたいだ学習もしない。乱数は使わない)
//  1. 行動候補(移動先 × 攻撃/回復/傷薬/制圧/待機)ごとに、直後の敵フェイズを予測して評価する。
//     予測は「各敵が、今いる位置から届く味方のうち最も狙いやすい相手を攻撃する」という一般的なモデル。
//     敵の移動範囲は本体と同じ規則(地形・ユニットによる通行止め・ZOC)で求める。
//  2. 評価 = 行動の直接の価値(与ダメージ・撃破・回復)− 味方の予想被ダメージ − 戦闘不能の危険 − 位置の評価。
//     撃破の価値は、その敵が次の敵フェイズに与えうるダメージ(脅威度)に比例させる(魔法使いなどを優先して倒す)。
//  3. まだ行動していない味方全員について最善手を求め、改善幅が最も大きい味方から1体ずつ行動を確定する。
//     確定するたびに敵の移動範囲を計算し直す(味方の体やZOCで敵の進路が変わるため)。
//  4. ZOC を持つ味方(rules.fionaZoc が ON のとき)は、移動先ごとに敵の移動範囲を計算し直して評価する。
//     これにより「狭い通路の手前に立つと後衛に届く敵が減る」ことを、地形を問わず評価できる。
//     確定直前の味方も上位候補について同じ計算をして、体で塞ぐ効果を反映する(ZOC の有無に関係なく)。
module.exports = function makeAiB(S) {
  const C = S.core;
  const R = () => S.CFG.rules;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // 命中判定は 2つの乱数の平均 < 命中率 なので、実際の命中確率は表示値と異なる
  const pHit = (h) => { const x = Math.max(0, Math.min(100, h)) / 100; return x <= 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x); };
  const W_HP = 20;      // 最大HPぶんの予想被ダメージの重み
  const WIN = 5000;     // 勝利条件を満たす行動
  const W_LOSE = 3000;  // 敗北に直結する戦闘不能
  const REFINE_K = 8;   // 確定前に通行止めを考慮して再評価する候補数
  const FEAS_TURNS = 2.5; // 集中攻撃の見込みを何ターンぶんで見るか
  const W_WORST = 0.25; // 「届く敵が全員その味方を狙う」最悪の場合の戦闘不能の重み(敵の狙いの読み違いへの備え)

  // ---------- 盤面 ----------
  const gridCache = new Map();
  function grid(st) {
    let g = gridCache.get(st.stage);
    if (g) return g;
    const W = st.w, H = st.h, n = W * H, cost = new Uint8Array(n), noArmor = new Uint8Array(n), tIdx = new Uint8Array(n), heal = new Float32Array(n);
    const tids = Object.keys(S.TERRAIN);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = C.terrain(st, x, y), i = y * W + x;
      cost[i] = t.cost >= 99 ? 255 : t.cost; noArmor[i] = t.noArmor ? 1 : 0; tIdx[i] = Math.max(0, tids.indexOf(st.stage.map[y][x])); heal[i] = t.heal || 0;
    }
    g = { W, H, n, cost, noArmor, tIdx, heal, fields: new Map() };
    gridCache.set(st.stage, g);
    return g;
  }
  function occupancy(st, g) { const occ = new Array(g.n).fill(null); for (const u of st.units) if (u.alive) occ[u.y * g.W + u.x] = u; return occ; }
  // team から見た相手側のZOCマス(core の zocTiles と同じ規則)
  function zocGrid(st, g, team) {
    if (!R().fionaZoc) return null;
    let m = null;
    for (const h of st.units) {
      if (!h.alive || !h.zoc || h.team === team) continue;
      for (const [dx, dy] of DIRS) { const x = h.x + dx, y = h.y + dy; if (x < 0 || y < 0 || x >= g.W || y >= g.H || g.cost[y * g.W + x] === 255) continue; (m = m || new Uint8Array(g.n))[y * g.W + x] = 1; }
    }
    return m;
  }
  // 停止できるマス(core の reachable + canStop と同じ結果。速度のため整数配列で計算する)
  function stopsOf(g, occ, zoc, u) {
    const W = g.W, s = u.y * W + u.x, mov = u.mov, dist = new Int16Array(g.n).fill(32767), buckets = [];
    for (let c = 0; c <= mov; c++) buckets.push([]);
    dist[s] = 0; buckets[0].push(s);
    for (let c = 0; c <= mov; c++) for (const i of buckets[c]) {
      if (dist[i] !== c) continue;
      if (zoc && i !== s && zoc[i]) continue;
      const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= g.H) continue;
        const j = ny * W + nx, tc = g.cost[j];
        if (tc === 255 || (g.noArmor[j] && u.armor)) continue;
        const o = occ[j]; if (o && o.team !== u.team) continue;
        const nc = c + tc; if (nc > mov || nc >= dist[j]) continue;
        dist[j] = nc; buckets[nc].push(j);
      }
    }
    const out = [];
    for (let i = 0; i < g.n; i++) if (dist[i] !== 32767 && (!occ[i] || occ[i] === u)) out.push(i);
    return out;
  }
  // 地形だけを見た移動コストの距離場(from から各マスへ)。地形は戦闘中に変わらないので盤面ごとに保存する
  function field(g, from, armor) {
    const k = from * 2 + (armor ? 1 : 0);
    let d = g.fields.get(k); if (d) return d;
    d = new Int32Array(g.n).fill(1e9); d[from] = 0;
    const W = g.W, buckets = [[from]];
    for (let c = 0; c < buckets.length; c++) for (const i of buckets[c] || []) {
      if (d[i] !== c) continue;
      const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= g.H) continue;
        const j = ny * W + nx, tc = g.cost[j];
        if (tc === 255 || (g.noArmor[j] && armor)) continue;
        const nc = c + tc; if (nc >= d[j]) continue;
        d[j] = nc; (buckets[nc] = buckets[nc] || []).push(j);
      }
    }
    g.fields.set(k, d);
    return d;
  }
  // 敵1体が次の敵フェイズで攻撃できるマス。値は攻撃できる距離のビット(1<<距離)
  function enemyMask(g, occ, zoc, e) {
    const m = new Uint8Array(g.n), W = g.W, { rmin, rmax } = e.weapon;
    const list = e.ai === 'boss' ? [e.y * W + e.x] : stopsOf(g, occ, zoc, e);
    for (const s of list) {
      const sx = s % W, sy = (s / W) | 0;
      for (let dy = -rmax; dy <= rmax; dy++) for (let dx = -rmax; dx <= rmax; dx++) {
        const d = Math.abs(dx) + Math.abs(dy), tx = sx + dx, ty = sy + dy;
        if (d < rmin || d > rmax || tx < 0 || ty < 0 || tx >= W || ty >= g.H) continue;
        m[ty * W + tx] |= 1 << d;
      }
    }
    return m;
  }

  // ---------- 1回の攻撃の結果分布 ----------
  // s: core の strike の結果(dmg, critDmg, hit, crit)。target に盾パッシブがあれば軽減も含める
  function strikeOutcomes(s, target) {
    const ph = pHit(s.hit), pc = s.crit / 100, out = [];
    const sh = R().shieldPassive && target.passive && target.passive.id === 'shield' ? target.passive : null;
    const add = (p, dmg) => {
      if (p <= 0) return;
      if (sh && dmg > 0) { const q = sh.chance / 100; out.push([p * (1 - q), dmg], [p * q, Math.floor((dmg * (100 - sh.reduce)) / 100)]); } else out.push([p, dmg]);
    };
    add(1 - ph, 0); add(ph * (1 - pc), s.dmg); add(ph * pc, s.critDmg);
    return out;
  }
  // HP の確率分布 [[確率, HP], ...] に敵の攻撃(追撃を含む)を適用した分布を返す
  function applyAttack(dist, info) {
    let states = dist;
    for (let k = 0; k < info.n; k++) {
      const m = new Map();
      const add = (h, p) => m.set(h, (m.get(h) || 0) + p);
      for (const [p, h] of states) { if (h <= 0) { add(0, p); continue; } for (const [q, d] of info.out) add(Math.max(0, h - d), p * q); }
      states = [...m].map(([h, p]) => [p, h]);
    }
    return states;
  }
  const expHp = (dist) => dist.reduce((s, [p, h]) => s + p * h, 0);
  const deadP = (dist) => dist.reduce((s, [p, h]) => s + (h <= 0 ? p : 0), 0);

  // ---------- 1ターンぶんの文脈 ----------
  function makeCtx(st) {
    const g = grid(st);
    const ctx = { st, g, cache: new Map(), masks: new Map(), thr: new Map(), aggr: 0.5, hpScale: 1 };
    refresh(ctx);
    return ctx;
  }
  function refresh(ctx) {
    const { st, g } = ctx;
    ctx.cache.clear(); ctx.masks.clear(); ctx.thr.clear();
    const occ = occupancy(st, g), zoc = zocGrid(st, g, 'enemy');
    ctx.enemies = C.alive(st, 'enemy');
    for (const e of ctx.enemies) ctx.masks.set(e, enemyMask(g, occ, zoc, e));
    // 脅威度: 味方のだれかに1回の攻撃で与えうるダメージ(相手の最大HP比)の最大値
    const allies = C.alive(st, 'player');
    for (const e of ctx.enemies) {
      let t = 0;
      for (const a of allies) { const inf = strikeInfo(ctx, e, a, e.weapon.rmax); if (inf) t = Math.max(t, (inf.ev * inf.n) / a.maxhp); }
      ctx.thr.set(e, Math.min(1.5, t));
    }
    // 集中攻撃の見込み: まだ行動していない味方が、このターンに各敵へ与えうる期待ダメージの合計
    ctx.potential = new Map();
    const pend = ctx.pending ? [...ctx.pending].filter((a) => a.alive && a.weapon.type !== 'staff') : [];
    const zp = zocGrid(st, g, 'player');
    for (const a of pend) {
      const tiles = stopsOf(g, occ, zp, a);
      for (const e of ctx.enemies) {
        let best = 0;
        for (const i of tiles) {
          const x = i % g.W, y = (i / g.W) | 0, d = C.dist(x, y, e.x, e.y);
          if (!C.inRange(a.weapon, d)) continue;
          const fa = C.forecast(st, a, e, x, y).a, v = fa.dmg * (fa.double ? 2 : 1) * pHit(fa.hit);
          if (v > best) best = v;
          break; // 攻撃側の位置で変わるのは地形補正(指揮の効果)だけなので1か所で見積もる
        }
        ctx.potential.set(e, (ctx.potential.get(e) || 0) + best);
      }
    }
  }
  const canCounter = (a, d) => a.weapon.type !== 'staff' && d >= a.weapon.crmin && d <= a.weapon.crmax;
  function auraOn(st, a) {
    const l = C.lord(st), p = l && l.passive && l.passive.id === 'banner' ? l.passive : null;
    return p && l.alive && l !== a && C.dist(a.x, a.y, l.x, l.y) <= p.range ? 1 : 0;
  }
  // 敵 e が距離 d から味方 a(今の位置)を攻撃したときの性能。盤面が同じ間は保存して使い回す
  function strikeInfo(ctx, e, a, d) {
    const { st, g } = ctx, ti = a.y * g.W + a.x;
    const key = ((((st.units.indexOf(e) * 8 + st.units.indexOf(a)) * 16 + g.tIdx[ti]) * 8 + d) * 2) + auraOn(st, a);
    if (ctx.cache.has(key)) return ctx.cache.get(key);
    // 距離 d の位置から攻撃させる(攻撃側の地形は反撃のダメージにだけ影響する)
    let ax = null, ay = null;
    for (let dy = -d; dy <= d && ax === null; dy++) { const dx = d - Math.abs(dy); for (const sx of dx ? [dx, -dx] : [0]) { const tx = a.x + sx, ty = a.y + dy; if (tx >= 0 && ty >= 0 && tx < g.W && ty < g.H && g.cost[ty * g.W + tx] !== 255) { ax = tx; ay = ty; break; } } }
    let res = null;
    if (ax !== null) {
      const f = C.forecast(st, e, a, ax, ay);
      const out = strikeOutcomes(f.a, a);
      res = { hit: f.a.hit, dmg: f.a.dmg, n: f.a.double ? 2 : 1, out, ev: out.reduce((s, [p, v]) => s + p * v, 0), ctr: f.d };
    }
    ctx.cache.set(key, res);
    return res;
  }
  function deathWeight(st, u) {
    const lose = R().lose;
    // 敗北に直結する戦闘不能(主人公、または「全員戦闘不能」で最後の1人)は、どの撃破よりも重く見る
    if ((u.lord && lose !== 'all') || (lose === 'all' && C.alive(st, 'player').length <= 1)) return W_LOSE * ctx_loseScale;
    return (u.lord ? 150 : 100) * (st.stage.objective === 'survive' ? 1.5 : 1) * (ctx_riskScale || 1);
  }
  let ctx_riskScale = 1, ctx_loseScale = 1;

  // ---------- 敵フェイズの予測 ----------
  // hp: Map(味方 → 予測に使うHP。数値か確率分布 [[確率, HP], ...]。省略時は現在値)。gone: 予測から外す敵・味方。masks: 敵ごとの攻撃可能マス
  function predict(ctx, masks, hp, gone) {
    const { st, g } = ctx;
    const allies = [];
    for (const u of C.alive(st, 'player')) {
      if (gone && gone.has(u)) continue;
      const v = hp && hp.has(u) ? hp.get(u) : u.hp, d = Array.isArray(v) ? v : [[1, v]];
      allies.push({ u, d, d0: d, hp: expHp(d), hp0: expHp(d), pd: deadP(d) });
    }
    for (const e of ctx.enemies) {
      if (gone && gone.has(e)) continue;
      const m = masks.get(e) || ctx.masks.get(e);
      let best = null;
      for (const a of allies) {
        if (a.pd >= 0.6 || a.hp <= 0) continue;
        const bits = m[a.u.y * g.W + a.u.x]; if (!bits) continue;
        let d = -1, dc = -1;
        for (let k = 1; k < 8; k++) if (bits & (1 << k)) { if (!canCounter(a.u, k)) { d = k; break; } if (dc < 0) dc = k; }
        if (d < 0) d = dc;
        const inf = strikeInfo(ctx, e, a.u, d); if (!inf) continue;
        const expd = (inf.dmg * inf.n * inf.hit) / 100; if (expd <= 0) continue;
        // 敵AI(core の planEnemy)と同じ考え方で狙う相手を選ぶ
        // 倒せる見込み: 生き残っている場合の HP 分布のうち、この攻撃で倒せる割合
        let pk = 0; for (const [p, h] of a.d) if (h > 0 && inf.dmg * inf.n >= h) pk += p;
        pk = a.pd < 1 ? pk / (1 - a.pd) : 0;
        const sc = expd + ((40 * inf.hit) / 100) * pk + (inf.ctr ? -((inf.ctr.dmg * inf.ctr.hit) / 100) * 0.4 : 3) + (a.u.lord ? 2 : 0);
        if (!best || sc > best.sc) best = { sc, a, inf };
      }
      if (!best) continue;
      const a = best.a; a.d = applyAttack(a.d, best.inf); a.pd = deadP(a.d); a.hp = a.pd < 1 ? expHp(a.d) / (1 - a.pd) : 0;
    }
    let cost = 0;
    const wh = W_HP * ctx.hpScale;
    for (const a of allies) cost += a.pd * deathWeight(st, a.u) + ((a.hp0 - expHp(a.d)) / a.u.maxhp) * wh;
    // 最悪の場合: 届く敵がすべてその味方を攻撃したときの戦闘不能の確率
    for (const a of allies) {
      let d = a.d0, any = false;
      for (const e of ctx.enemies) {
        if (gone && gone.has(e)) continue;
        const bits = (masks.get(e) || ctx.masks.get(e))[a.u.y * g.W + a.u.x]; if (!bits) continue;
        let k = -1, kc = -1;
        for (let j = 1; j < 8; j++) if (bits & (1 << j)) { if (!canCounter(a.u, j)) { k = j; break; } if (kc < 0) kc = j; }
        const inf = strikeInfo(ctx, e, a.u, k < 0 ? kc : k); if (!inf || inf.dmg <= 0) continue;
        d = applyAttack(d, inf); any = true;
      }
      if (any) cost += W_WORST * (deadP(d) - deadP(a.d0)) * deathWeight(st, a.u);
    }
    return cost;
  }

  // ---------- 位置の評価(小さいほど良い) ----------
  function lastStrikeTurn(st) { for (let i = st.log.length - 1; i >= 0; i--) if (st.log[i].type === 'strike') return st.log[i].t; return 0; }
  // 最後に敵を倒したターン(戦闘開始時を含む)
  function lastKillTurn(st) { const isE = (uid) => st.units.some((u) => u.uid === uid && u.team === 'enemy'); for (let i = st.log.length - 1; i >= 0; i--) { const e = st.log[i]; if (e.type === 'strike' && e.kill && isE(e.tgt)) return e.t; } return 1; }
  function posCost(ctx, u, i) {
    const { st, g } = ctx, o = st.stage.objective, lord = C.lord(st);
    let c = 0;
    const ff = (x, y) => field(g, y * g.W + x, u.armor)[i];
    if (o === 'seize' && st.bossDefeated && (u.lord || !lord.alive)) {
      for (let y = 0; y < st.h; y++) for (let x = 0; x < st.w; x++) if (st.stage.map[y][x] === 'T') c += 3 * ff(x, y);
    } else if (o === 'survive') {
      const ls = st.stage.players[lord.id];
      // 防衛: 主人公は初期位置(守るべき地点)付近、ほかの味方は主人公の近くで戦う
      c += u.lord ? 1.5 * ff(ls[0], ls[1]) : 0.8 * Math.max(0, ff(lord.x, lord.y) - 2);
    } else if (u.weapon.type === 'staff') {
      // 回復役: 敵に最も近い味方(前線)の近くにいる
      let front = null, fd = 1e9;
      for (const a of C.alive(st, 'player')) { if (a === u || a.weapon.type === 'staff') continue; for (const e of ctx.enemies) { const d = C.dist(a.x, a.y, e.x, e.y); if (d < fd) { fd = d; front = a; } } }
      if (front) c += 0.6 * Math.max(0, ff(front.x, front.y) - 2);
    } else if (ctx.enemies.length) {
      let dmin = 1e9; for (const e of ctx.enemies) dmin = Math.min(dmin, ff(e.x, e.y));
      c += ctx.aggr * Math.max(0, dmin - u.weapon.rmax);
    }
    // 制圧できない味方は玉座をふさがない
    if (o === 'seize' && !(u.lord || !lord.alive) && st.stage.map[u.y][u.x] === 'T') c += 30;
    // 孤立しない(ほかの味方から3マス以上離れない)
    let near = 1e9; for (const a of C.alive(st, 'player')) if (a !== u) near = Math.min(near, C.dist(u.x, u.y, a.x, a.y));
    if (near < 1e9) c += 0.3 * Math.max(0, near - 2);
    // 回復地形
    if (g.heal[i] && u.hp < u.maxhp) c -= (Math.min(u.maxhp - u.hp, Math.ceil(u.maxhp * g.heal[i])) / u.maxhp) * 8;
    return c;
  }

  // ---------- 行動候補の評価 ----------
  // 味方 u の能動攻撃(反撃・追撃を含む)の結果分布。core の resolveCombat と同じ順序
  function combat(st, u, e, f) {
    const seq = [[true, f.a]]; if (f.d) seq.push([false, f.d]);
    if (f.a.double) seq.push([true, f.a]); else if (f.d && f.d.double) seq.push([false, f.d]);
    let states = [[1, u.hp, e.hp]];
    for (const [mine, s] of seq) {
      const outs = strikeOutcomes(s, mine ? e : u), next = [];
      for (const st0 of states) {
        const [p, hu, he] = st0;
        if (hu <= 0 || he <= 0) { next.push(st0); continue; }
        for (const [q, d] of outs) next.push(mine ? [p * q, hu, he - d] : [p * q, hu - d, he]);
      }
      states = next;
    }
    // huK / huA: 撃破した場合 / 双方生存の場合の u の HP 分布
    const r = { pKill: 0, pDie: 0, pBoth: 0, dealt: 0, huK: new Map(), huA: new Map() };
    for (const [p, hu, he] of states) {
      r.dealt += p * (e.hp - Math.max(0, he));
      if (hu <= 0) r.pDie += p; else if (he <= 0) { r.pKill += p; r.huK.set(hu, (r.huK.get(hu) || 0) + p); } else { r.pBoth += p; r.huA.set(hu, (r.huA.get(hu) || 0) + p); }
    }
    const norm = (m, t) => [...m].map(([h, p]) => [p / t, h]);
    r.huK = r.pKill ? norm(r.huK, r.pKill) : null; r.huA = r.pBoth ? norm(r.huA, r.pBoth) : null;
    return r;
  }
  function winsIfKilled(st, e) {
    const o = st.stage.objective;
    if (o === 'boss' || o === 'survive') return !!e.boss;
    if (o === 'rout') return C.alive(st, 'enemy').length === 1 && !C.pendingReinforce(st);
    return false;
  }
  // 敵の移動範囲を u の位置に合わせて計算し直す(u の近くの敵だけ)
  function localMasks(ctx, u, x0, y0) {
    const { st, g } = ctx, occ = occupancy(st, g), zoc = zocGrid(st, g, 'enemy'), out = new Map();
    for (const e of ctx.enemies) {
      if (e.ai === 'boss') continue;
      const r = e.mov + e.weapon.rmax + 2;
      if (C.dist(e.x, e.y, u.x, u.y) <= r || C.dist(e.x, e.y, x0, y0) <= r) out.set(e, enemyMask(g, occ, zoc, e));
    }
    return out;
  }
  // u が移動先 i で取れる行動をすべて評価する。戻り値は [{score, i, kind, target}]
  function evalTile(ctx, u, i, refine, x0, y0) {
    const { st, g } = ctx, out = [];
    const ox = u.x, oy = u.y; u.x = i % g.W; u.y = (i / g.W) | 0;
    const masks = refine ? localMasks(ctx, u, x0, y0) : new Map();
    const pos = posCost(ctx, u, i);
    const base = predict(ctx, masks);
    out.push({ score: -base - pos, i, kind: 'wait' });
    if (C.canSeize(st, u)) out.push({ score: WIN, i, kind: 'seize' });
    if (u.potions > 0 && u.hp < u.maxhp * 0.7) {
      const amt = Math.min(R().potionHeal, u.maxhp - u.hp);
      out.push({ score: -predict(ctx, masks, new Map([[u, u.hp + amt]])) - pos + (amt / u.maxhp) * 12 - 1.5, i, kind: 'potion' });
    }
    if (u.weapon.type === 'staff') {
      for (const t of C.healTargets(st, u, u.x, u.y)) {
        const amt = Math.min(C.healAmount(u), t.maxhp - t.hp);
        out.push({ score: -predict(ctx, masks, new Map([[t, t.hp + amt]])) - pos + (amt / t.maxhp) * 12 + 1.5, i, kind: 'heal', target: t });
      }
    } else {
      for (const e of ctx.enemies) {
        if (!C.inRange(u.weapon, C.dist(u.x, u.y, e.x, e.y))) continue;
        const f = C.forecast(st, u, e, u.x, u.y);
        if (f.a.dmg <= 0 && !f.d) continue;
        const r = combat(st, u, e, f), thr = ctx.thr.get(e) || 0;
        // 勝利条件に関わる敵将(撃破・制圧マップ)へのダメージは攻略の進み具合として高く見る
        const goalBoss = e.boss && (st.stage.objective === 'boss' || st.stage.objective === 'seize');
        // 撃破の価値。撃破できなかった場合のダメージも、このターン中に味方で倒しきれる見込みに応じて価値を持つ
        // 防衛マップでは撃破そのものは目的ではないので、撃破の価値を半分にする(脅威を減らす効果は敵フェイズの予測に入っている)
        const kv = (25 + 30 * thr + (e.boss ? 20 : 0) + (goalBoss ? 300 : 0)) * (st.stage.objective === 'survive' ? 0.5 : 1);
        // 見込み = 数ターン(FEAS_TURNS)で倒しきれるか。敵がいる地形の回復(玉座・砦)を差し引く
        const regen = Math.ceil(e.maxhp * (ctx.g.heal[e.y * ctx.g.W + e.x] || 0));
        const feas = Math.max(0, Math.min(1, (((ctx.potential.get(e) || 0) - regen) * FEAS_TURNS) / e.hp));
        const chip = Math.max(0, r.dealt - r.pKill * e.hp) / e.hp;
        let sc = (r.dealt / e.maxhp) * 8 + r.pKill * kv + chip * kv * feas * feas * 0.8 - pos;
        sc -= r.pDie * deathWeight(st, u);
        if (r.pKill > 0) sc += winsIfKilled(st, e) ? r.pKill * WIN : -r.pKill * predict(ctx, masks, new Map([[u, r.huK]]), new Set([e]));
        if (r.pBoth > 0) sc -= r.pBoth * predict(ctx, masks, new Map([[u, r.huA]]));
        if (r.pDie > 0) sc -= r.pDie * predict(ctx, masks, null, new Set([u]));
        out.push({ score: sc, i, kind: 'attack', target: e });
      }
    }
    u.x = ox; u.y = oy;
    return out;
  }
  function bestFor(ctx, u, refineAll) {
    const { st, g } = ctx, occ = occupancy(st, g), zoc = zocGrid(st, g, 'player');
    const tiles = stopsOf(g, occ, zoc, u), x0 = u.x, y0 = u.y;
    const zocUnit = !!(u.zoc && R().fionaZoc);
    let cands = [];
    for (const i of tiles) cands.push(...evalTile(ctx, u, i, zocUnit || refineAll, x0, y0));
    cands.sort((a, b) => b.score - a.score);
    const cur = y0 * g.W + x0, stay = cands.find((c) => c.i === cur && c.kind === 'wait');
    return { u, cands, best: cands[0], gain: cands[0].score - (stay ? stay.score : cands[0].score), zocUnit };
  }
  // 体で塞ぐ効果を入れて上位候補を再評価する
  function refineChoice(ctx, pick) {
    if (pick.zocUnit) return pick.best;
    const { g } = ctx, u = pick.u, x0 = u.x, y0 = u.y, seen = new Set(), tiles = [];
    for (const c of pick.cands) { if (!seen.has(c.i)) { seen.add(c.i); tiles.push(c.i); } if (tiles.length >= REFINE_K) break; }
    let best = null;
    for (const i of tiles) for (const c of evalTile(ctx, u, i, true, x0, y0)) if (!best || c.score > best.score) best = c;
    return best || pick.best;
  }

  function playerTurn(st) {
    const ctx = makeCtx(st);
    // 膠着対策: 戦闘のないターンが続くほど前進の重みを上げ、被ダメージの重みを下げる(戦闘不能の重みは変えない)
    // 膠着 = 戦闘のないターン数、または敵を倒せていないターン数(2ターンの猶予つき)の大きい方
    const surv = st.stage.objective === 'survive';
    const stall = surv ? 0 : Math.max(st.turn - lastStrikeTurn(st), st.turn - lastKillTurn(st) - 2);
    // 膠着が続くと、主人公以外の戦闘不能の危険を少しずつ受け入れる(撤退した味方は次の章に復帰するため)
    ctx_riskScale = stall >= 2 ? Math.max(0.25, 1 - 0.15 * (stall - 1)) : 1;
    // さらに長く膠着したら(試行の打ち切り=敗北と同じなので)主人公の危険も少しずつ受け入れる
    ctx_loseScale = stall >= 6 ? Math.max(0.15, 1 - 0.1 * (stall - 5)) : 1;
    ctx.aggr = 0.5 * (1 + st.turn / 12) * (stall >= 2 ? stall : 1);
    ctx.hpScale = surv ? 1 : Math.max(0.5, 1 - st.turn / 30) * (stall >= 3 ? 0.5 : 1);
    const pending = (ctx.pending = new Set(C.alive(st, 'player')));
    refresh(ctx);
    while (pending.size && !C.outcome(st)) {
      let pick = null;
      for (const u of pending) { if (!u.alive) continue; const b = bestFor(ctx, u, false); if (!pick || b.gain > pick.gain) pick = b; }
      if (!pick) break;
      const u = pick.u, a = refineChoice(ctx, pick), x0 = u.x, y0 = u.y;
      pending.delete(u);
      u.x = a.i % ctx.g.W; u.y = (a.i / ctx.g.W) | 0;
      const moved = u.x !== x0 || u.y !== y0;
      if (a.kind === 'attack') C.resolveCombat(st, u, a.target);
      else if (a.kind === 'heal') C.doHeal(st, u, a.target);
      else if (a.kind === 'potion') C.usePotion(st, u);
      else if (a.kind === 'seize') st.seized = true;
      C.endAction(st, u, a.kind, moved);
      for (const p of [...pending]) if (!p.alive) pending.delete(p);
      if (C.outcome(st)) break;
      refresh(ctx);
    }
  }

  return {
    id: 'B', name: 'AI-B(敵フェイズ予測つき)', playerTurn,
    _test: { stopsOf, occupancy, zocGrid, grid, pHit }, // 自動テスト用
  };
};
