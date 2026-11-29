// AI-Claude: 味方プレイヤーAI(設計は ../../../DESIGN.md)
// 手番全体をビーム探索し、各計画の直後の敵フェイズをエンジンの C.planEnemy で仮想盤面上に再生して評価する。
// HP は確率分布で持ち、命中・必殺・大盾は分岐で扱う(くじは引かない)。AI 自身は乱数を使わない。
// 本番盤面に触れるのは実行時だけで、エンジンの公開関数を通し、実行前に人間が選べる手かを確かめる。
'use strict';

module.exports = function makeAiClaude(S, options) {
  const C = S.core;
  const R = () => S.CFG.rules, X = () => S.CFG.exp;
  const key = C.key, dist = C.dist;
  const P = Object.assign({
    beam: 4,           // ビーム幅
    perUnit: 6,        // 1ユニットあたりの候補手の上限
    moveTiles: 3,      // 移動のみの候補マス数(静的評価の上位)
    zocMoveTiles: 5,   // ZOC 持ちの移動候補マス数
    localTiles: 4,     // 局所探索での差し替え候補数
    zocLocalTiles: 8,  // ZOC 持ちの差し替え候補数
    focusSeeds: 3,     // 集中攻撃の種計画を作る敵の数
    growFlat: 0,       // 1 にすると育成係数を全員 1 にする(比較実験用。既定では使わない)
  }, options || {});
  const W = {
    lose: 20000, win: 20000, death: 1000, lordSeize: 300,
    expW: 0.5, chip: 0.35, chipCap: 150, hurt: 100, unblock: 400, next: 0.3, hold: 6,
  };

  // ---------- 確率の基本 ----------
  // 命中判定は ((rng()+rng())/2)*100 < hit。2つの一様乱数の和が 2h/100 未満になる確率
  const pHit = (h) => { if (h <= 0) return 0; if (h >= 100) return 1; const s = (2 * h) / 100; return s <= 1 ? (s * s) / 2 : 1 - ((2 - s) * (2 - s)) / 2; };
  const pAlive = (v) => 1 - v.pd[0];
  const expHpAlive = (v) => { let s = 0, m = 0; for (let h = 1; h < v.pd.length; h++) if (v.pd[h]) { s += h * v.pd[h]; m += v.pd[h]; } return m > 0 ? s / m : 0; };
  // 確率分布から、エンジンに渡す「盤面上の姿」(生死・HP)を作る
  function sync(v) {
    const a = pAlive(v);
    v.alive = a >= 0.5;
    v.hp = a > 0 ? Math.max(1, Math.round(expHpAlive(v))) : 0;
  }
  const noRng = () => { throw new Error('AI-Claude: 仮想盤面で乱数が呼ばれました'); };

  // ---------- 仮想盤面 ----------
  function makeV(st) {
    const units = [];
    for (const u of st.units) {
      if (!u.alive && !u.lord) continue; // 倒れた敵・仲間は盤面に関係しない(主人公は C.lord のため残す)
      const v = Object.assign({}, u);
      v.pd = new Float64Array(u.maxhp + 1);
      v.pd[u.alive ? Math.min(u.hp, u.maxhp) : 0] = 1;
      units.push(v);
    }
    return { stageIdx: st.stageIdx, stage: st.stage, turn: st.turn, phase: st.phase, units, w: st.w, h: st.h, seed: 0, rng: noRng, log: [], eseq: st.eseq, bossDefeated: st.bossDefeated, seized: false, pWin: 0, exp: {} };
  }
  function cloneV(vs) {
    const o = Object.assign({}, vs);
    o.units = vs.units.map((u) => { const v = Object.assign({}, u); v.pd = u.pd.slice(); return v; });
    o.exp = Object.assign({}, vs.exp);
    o.log = [];
    return o;
  }
  const byUid = (vs, uid) => vs.units.find((u) => u.uid === uid);

  // ---------- 確率つきの戦闘 ----------
  // a が (ax,ay) から d を攻撃する。エンジンの resolveCombat と同じ順(攻撃→反撃→追撃)を分岐で計算
  function combatDist(vs, a, d, ax, ay) {
    const f = C.forecast(vs, a, d, ax, ay);
    const r = R();
    const shieldOf = (t) => (r.shieldPassive && t.passive && t.passive.id === 'shield' ? t.passive : null);
    const seq = [[0, f.a]];
    if (f.d) seq.push([1, f.d]);
    if (f.a.double) seq.push([0, f.a]);
    else if (f.d && f.d.double) seq.push([1, f.d]);
    // 状態: [hpA, hpD, dealtA, dealtD, prob]
    let states = [];
    for (let ha = 0; ha < a.pd.length; ha++) {
      const pa = a.pd[ha]; if (!pa) continue;
      for (let hd = 0; hd < d.pd.length; hd++) {
        const pd = d.pd[hd]; if (!pd) continue;
        states.push([ha, hd, 0, 0, pa * pd, ha > 0 && hd > 0 ? 1 : 0]);
      }
    }
    for (const [side, s] of seq) {
      const tgt = side === 0 ? d : a;
      const ph = pHit(s.hit), pc = s.crit / 100, sh = shieldOf(tgt);
      const next = [];
      for (const stt of states) {
        const ah = side === 0 ? stt[0] : stt[1], th = side === 0 ? stt[1] : stt[0];
        if (!stt[5] || ah <= 0 || th <= 0) { next.push(stt); continue; }
        if (ph < 1) next.push([stt[0], stt[1], stt[2], stt[3], stt[4] * (1 - ph), 1]);
        if (ph <= 0) continue;
        const outs = [];
        if (pc < 1) outs.push([s.dmg, 1 - pc]);
        if (pc > 0) outs.push([s.critDmg, pc]);
        for (const [dm, pr] of outs) {
          const sub = sh && dm > 0 ? [[dm, 1 - sh.chance / 100], [Math.floor((dm * (100 - sh.reduce)) / 100), sh.chance / 100]] : [[dm, 1]];
          for (const [dd, p2] of sub) {
            const dmg = Math.min(dd, th), nh = th - dmg, q = stt[4] * ph * pr * p2;
            if (!q) continue;
            if (side === 0) next.push([stt[0], nh, stt[2] || (dmg > 0 ? 1 : 0), stt[3], q, 1]);
            else next.push([nh, stt[1], stt[2], stt[3] || (dmg > 0 ? 1 : 0), q, 1]);
          }
        }
      }
      states = next;
    }
    const na = new Float64Array(a.pd.length), nd = new Float64Array(d.pd.length);
    const p = a.team === 'player' ? a : d.team === 'player' ? d : null;
    let exp = 0, pKill = 0, pDeathA = 0;
    for (const s of states) {
      na[s[0]] += s[4]; nd[s[1]] += s[4];
      if (!s[5]) continue;
      if (s[1] <= 0) pKill += s[4];
      if (s[0] <= 0) pDeathA += s[4];
      if (p) {
        const pa = p === a, ph = pa ? s[0] : s[1], eh = pa ? s[1] : s[0];
        if (ph > 0) exp += s[4] * C.expFor(p, pa ? d : a, !!(pa ? s[2] : s[3]), eh <= 0, pa);
      }
    }
    const fought = states.reduce((t, s) => t + (s[5] ? s[4] : 0), 0);
    return { na, nd, exp, pKill, pDeathA, fought, p, f };
  }
  function applyCombat(vs, a, d, ax, ay) {
    const res = combatDist(vs, a, d, ax, ay);
    a.pd = res.na; d.pd = res.nd; sync(a); sync(d);
    if (res.p && res.exp) vs.exp[res.p.uid] = (vs.exp[res.p.uid] || 0) + res.exp;
    if (d.ai === 'guard' && res.fought > 0) d.ai = 'charge';
    return res;
  }
  function shiftHeal(v, amt) {
    const n = new Float64Array(v.pd.length); n[0] = v.pd[0];
    for (let h = 1; h < v.pd.length; h++) if (v.pd[h]) n[Math.min(v.maxhp, h + amt)] += v.pd[h];
    v.pd = n; sync(v);
  }

  // ---------- 敵フェイズの予測(エンジンの敵AIを仮想盤面で再生) ----------
  function enemyPhase(vs) {
    const terr = (u) => C.terrain(vs, u.x, u.y);
    const enemies = vs.units.filter((u) => u.team === 'enemy' && pAlive(u) > 0.02);
    for (const e of enemies) { const t = terr(e); if (t.heal) shiftHeal(e, Math.ceil(e.maxhp * t.heal)); }
    vs.phase = 'enemy';
    for (const e of enemies) {
      if (pAlive(e) <= 0.02) continue;
      const p = C.planEnemy(vs, e);
      if (e.alive) { e.x = p.x; e.y = p.y; }
      if (p.target) applyCombat(vs, e, p.target, p.x, p.y);
    }
    vs.phase = 'player';
    // 次の自軍フェイズ開始時の地形回復と祈り
    for (const u of vs.units) if (u.team === 'player' && pAlive(u) > 0) { const t = terr(u); if (t.heal) shiftHeal(u, Math.ceil(u.maxhp * t.heal)); }
    if (R().healPassive) {
      const f = vs.units.find((u) => u.team === 'player' && u.alive && u.passive && u.passive.id === 'prayer');
      if (f) for (const u of vs.units) if (u.team === 'player' && u !== f && u.alive && dist(u.x, u.y, f.x, f.y) === 1) shiftHeal(u, f.passive.heal);
    }
  }

  // ---------- 手番ごとの準備(静的な危険度・距離場・育成係数など) ----------
  function makeCtx(st, vs0) {
    const ctx = { st, vs0, obj: st.stage.objective, fields: new Map(), dmgCache: new Map(), threat: new Map(), kval: new Map() };
    const allies = vs0.units.filter((u) => u.team === 'player' && u.alive);
    const enemies = vs0.units.filter((u) => u.team === 'enemy' && u.alive);
    // 育成係数: 出撃中の仲間の平均レベル(端数は経験値)より遅れているほど経験値の価値を上げる
    const deployed = st.units.filter((u) => u.team === 'player');
    const lvOf = (u) => u.lv + u.exp / 100;
    const avg = deployed.reduce((s, u) => s + lvOf(u), 0) / Math.max(1, deployed.length);
    ctx.grow = {};
    for (const u of deployed) ctx.grow[u.uid] = u.lv >= X().maxLv ? 0 : P.growFlat ? 1 : Math.max(0.4, Math.min(2.4, 1 + 0.35 * (avg - lvOf(u))));
    ctx.avgLv = avg;
    // 敵ごとの攻撃範囲と位置(手番開始時)
    ctx.pos0 = new Map();
    for (const e of enemies) { ctx.threat.set(e.uid, C.threatTiles(vs0, e)); ctx.pos0.set(e.uid, key(e.x, e.y)); }
    // 撃破価値 = 40 + 1.5 × その敵が味方に与えうる最大の期待ダメージ(+ 玉座を占める敵は制圧の妨げ)
    for (const e of enemies) {
      let th = 0;
      for (const a of allies) th = Math.max(th, enemyDmg(ctx, e, a, '.').exp);
      let kv = 40 + 1.5 * th;
      if (ctx.obj === 'seize' && C.terrain(vs0, e.x, e.y).id === 'throne') kv += W.unblock;
      ctx.kval.set(e.uid, kv);
    }
    // 膠着: 最後に味方が能動攻撃してからの経過ターン
    let last = 0;
    for (let i = st.log.length - 1; i >= 0; i--) { const l = st.log[i]; if (l.type === 'strike' && l.role === 'active' && st.units.some((u) => u.uid === l.att && u.team === 'player')) { last = l.t; break; } }
    ctx.stall = Math.max(0, st.turn - Math.max(1, last) - 1);
    ctx.kEngage = 1.0 * (1 + 0.5 * ctx.stall) * (1 + Math.max(0, st.turn - 15) / 10);
    // 膠着が続くほど、またターン制限(60)が近づくほど、撃破・削りの価値を上げ、次の手番の危険は軽く見る。戦闘不能の重みは変えない
    ctx.press = (1 + 0.3 * ctx.stall) * (1 + Math.max(0, st.turn - 20) / 10);
    ctx.nextW = W.next / (1 + 0.3 * ctx.stall);
    // 出撃位置(戦闘開始時に記録したもの。なければ章データの配置)
    ctx.start = new Map();
    const rec = starts.get(st);
    for (const u of deployed) { const p = (rec && rec.get(u.uid)) || st.stage.players[u.id]; if (p) ctx.start.set(u.uid, p); }
    // 玉座
    ctx.throne = null;
    for (let y = 0; y < st.h && !ctx.throne; y++) for (let x = 0; x < st.w; x++) if (C.terrain(st, x, y).id === 'throne') { ctx.throne = { x, y }; break; }
    return ctx;
  }
  // 敵 e が地形 tid にいる味方 a を攻撃したときの期待ダメージと最大ダメージ(手番内でキャッシュ)
  function enemyDmg(ctx, e, a, tid) {
    const k = e.uid + '|' + a.uid + '|' + tid;
    let r = ctx.dmgCache.get(k);
    if (r) return r;
    const vs = ctx.vs0;
    // 地形 tid のマスを1つ探して、そこに a を一時的に置いて予測する
    let pos = null;
    for (let y = 0; y < vs.h && !pos; y++) for (let x = 0; x < vs.w; x++) if (C.terrain(vs, x, y) === S.TERRAIN[tid] || (tid === '.' && C.terrain(vs, x, y).id === 'plain')) { pos = [x, y]; break; }
    const ox = a.x, oy = a.y;
    if (pos) { a.x = pos[0]; a.y = pos[1]; }
    const f = C.forecast(vs, e, a, e.x, e.y).a;
    a.x = ox; a.y = oy;
    const hits = f.double ? 2 : 1;
    const sh = R().shieldPassive && a.passive && a.passive.id === 'shield' ? 1 - (a.passive.chance / 100) * (a.passive.reduce / 100) : 1;
    r = { exp: f.dmg * hits * pHit(f.hit) * sh, max: f.dmg * hits };
    ctx.dmgCache.set(k, r);
    return r;
  }
  const tidAt = (vs, x, y) => { const m = vs.stage.map[y]; return m ? m[x] : '#'; };
  // 静的な危険度: そのマスを攻撃できる敵の上位3体のダメージを重み付きで足し、HP と比べる
  function staticRisk(ctx, vs, u, x, y, hp) {
    const k = key(x, y), tid = tidAt(vs, x, y), list = [];
    for (const e of vs.units) {
      if (e.team !== 'enemy' || !e.alive) continue;
      const th = ctx.threat.get(e.uid); if (!th || !th.has(k)) continue;
      const d = enemyDmg(ctx, e, u, tid), w = pAlive(e);
      list.push([d.exp * w, d.max * w]);
    }
    if (!list.length) return 0;
    list.sort((a, b) => b[0] - a[0]);
    const wt = [1, 0.8, 0.6];
    let se = 0, sm = 0;
    for (let i = 0; i < Math.min(3, list.length); i++) { se += list[i][0] * wt[i]; sm += list[i][1] * wt[i]; }
    let v = se;
    if (se >= hp) v += 0.6 * deathW(ctx, u);
    else if (sm >= hp) v += 0.25 * deathW(ctx, u) * (se / hp);
    return v;
  }
  const deathW = (ctx, u) => W.death + (u.lord && ctx.obj === 'seize' ? W.lordSeize : 0);
  const canSeizeUnit = (vs, u) => u.team === 'player' && (u.lord || (R().lose === 'all' && !C.lord(vs).alive));
  function field(ctx, x, y, armor) {
    const k = x + ',' + y + ',' + (armor ? 1 : 0);
    let f = ctx.fields.get(k);
    if (!f) { f = C.reachable(ctx.vs0, { x, y, mov: 999, team: 'player', armor }, { unlimited: true, ignoreUnits: true }); ctx.fields.set(k, f); }
    return f;
  }
  const fcost = (f, x, y) => { const n = f.get(key(x, y)); return n ? n.cost : 40; };
  // 目的への前進と隊列(静的評価と最終評価で共通)
  function progress(ctx, vs, u, x, y) {
    let v = 0;
    const healer = u.weapon.type === 'staff';
    if (healer) {
      // 仲間から離れすぎない。傷の深い仲間には、次の手番で杖が届く距離(移動力+射程)まで寄る
      let dn = 99;
      const reachH = u.mov + u.weapon.rmax;
      for (const a of vs.units) {
        if (a.team !== 'player' || a === u || !a.alive) continue;
        const d = dist(x, y, a.x, a.y);
        if (a.weapon.type !== 'staff') dn = Math.min(dn, d);
        const miss = 1 - a.hp / a.maxhp;
        if (miss > 0.15) v -= 8 * miss * Math.max(0, d - reachH);
      }
      if (dn < 99) v -= 1.5 * Math.max(0, dn - 2);
      return v;
    }
    let dn = 99;
    for (const a of vs.units) if (a.team === 'player' && a !== u && a.alive) dn = Math.min(dn, dist(x, y, a.x, a.y));
    if (dn < 99) v -= 0.4 * Math.max(0, dn - 3);
    // 防衛戦では持ち場(出撃位置の近く)を離れない。敵は向こうから来るので、追って出る理由が薄い
    if (ctx.obj === 'survive') { const s0 = ctx.start.get(u.uid); if (s0) v -= W.hold * Math.max(0, dist(x, y, s0[0], s0[1]) - 2); }
    if (ctx.obj === 'seize' && ctx.throne) {
      if (canSeizeUnit(vs, u)) {
        const occ = vs.units.some((e) => e.team === 'enemy' && e.alive && e.x === ctx.throne.x && e.y === ctx.throne.y);
        v -= (occ ? 3 : 25) * fcost(field(ctx, ctx.throne.x, ctx.throne.y, u.armor), x, y);
      } else if (x === ctx.throne.x && y === ctx.throne.y) v -= 30; // 制圧できない仲間は玉座をふさがない
    }
    if (ctx.obj !== 'survive') {
      let de = 99;
      for (const e of vs.units) if (e.team === 'enemy' && e.alive) de = Math.min(de, fcost(field(ctx, e.x, e.y, u.armor), x, y));
      if (de < 99) v -= ctx.kEngage * Math.max(0, de - 1);
    }
    return v;
  }
  const terrBonus = (vs, x, y) => { const t = C.terrain(vs, x, y); return t.def * 2 + t.avo / 10 + (t.heal ? 4 : 0); };
  function posValue(ctx, vs, u, x, y, hp) { return -staticRisk(ctx, vs, u, x, y, hp) + progress(ctx, vs, u, x, y) + terrBonus(vs, x, y); }

  // ---------- 最終評価(敵フェイズ後の仮想盤面) ----------
  function evaluate(ctx, vsPlayer) {
    const vs = cloneV(vsPlayer);
    const winPP = playerPhaseWin(ctx, vs);
    const allies = vs.units.filter((u) => u.team === 'player' && ctx.st.units.some((x) => x.uid === u.uid && x.alive));
    // 自軍フェイズで勝った場合も、反撃での戦闘不能と得た経験値は数える
    let ppTerm = 0;
    for (const u of allies) ppTerm += -(1 - pAlive(u)) * deathW(ctx, u) + (vs.exp[u.uid] || 0) * W.expW * (ctx.grow[u.uid] || 0);
    enemyPhase(vs);
    let lossP;
    if (R().lose === 'all') lossP = allies.reduce((p, u) => p * (1 - pAlive(u)), 1);
    else { const l = C.lord(vs); lossP = l ? 1 - pAlive(l) : 1; }
    const lastSurvive = ctx.obj === 'survive' && ctx.st.turn >= ctx.st.stage.turns;
    const parts = { lose: -W.lose * lossP, death: 0, exp: 0, hurt: 0, next: 0, prog: 0, kill: 0, chip: 0 };
    const healers = allies.filter((h) => h.weapon.type === 'staff' && pAlive(h) >= 0.5);
    for (const u of allies) {
      const pa = pAlive(u);
      parts.death -= (1 - pa) * deathW(ctx, u);
      parts.exp += (vs.exp[u.uid] || 0) * W.expW * (ctx.grow[u.uid] || 0);
      if (pa > 0) {
        const hp = expHpAlive(u), hurt = Math.max(0, 1 - hp / u.maxhp);
        // 負傷: 深い傷ほど重く、次の手番に杖が届かない(回復の当てがない)ならさらに重く見る
        const healable = healers.some((h) => (h === u ? R().selfHeal : dist(h.x, h.y, u.x, u.y) <= h.mov + h.weapon.rmax));
        parts.hurt -= pa * W.hurt * hurt * hurt * (healable ? 1 : 2.5);
        parts.next -= pa * ctx.nextW * nextDanger(ctx, vs, u, hp) * deathW(ctx, u);
        parts.prog += pa * progress(ctx, vs, u, u.x, u.y);
      }
    }
    for (const e of vs.units) {
      if (e.team !== 'enemy' || !ctx.kval.has(e.uid)) continue;
      const kv = ctx.kval.get(e.uid), pa = pAlive(e);
      parts.kill += (1 - pa) * kv * ctx.press;
      if (pa > 0) parts.chip += pa * (1 - expHpAlive(e) / e.maxhp) * W.chip * Math.min(kv, W.chipCap) * ctx.press;
    }
    const post = Object.values(parts).reduce((a, b) => a + b, 0);
    // 防衛の最終ターンは、敵フェイズを生き延びれば勝ち。そのフェイズでの戦闘不能もそのまま数える
    if (lastSurvive) { const win = Math.max(winPP, 1 - lossP); return { score: W.win * win + post, win, lossP, parts, vsEnd: vs }; }
    return { score: W.win * winPP + (1 - winPP) * post + winPP * ppTerm, win: winPP, lossP, parts, vsEnd: vs };
  }
  // 次の敵フェイズで倒れる見込み(1手番先の危険)。敵フェイズ後の位置で、届きそうな敵の上位3体の期待ダメージを HP と比べる。
  // 自軍フェイズで回復・退避できるので、評価では W.next を掛けて弱めに効かせる
  function nextDanger(ctx, vs, u, hp) {
    const tid = tidAt(vs, u.x, u.y), list = [], k = key(u.x, u.y);
    for (const e of vs.units) {
      if (e.team !== 'enemy' || pAlive(e) < 0.3) continue;
      // 動かなかった敵は手番開始時の攻撃範囲(地形・ZOC・通行止めを反映)で、動いた敵は直線距離で判定する
      const p0 = ctx.pos0.get(e.uid);
      let near;
      if (p0 && p0 === key(e.x, e.y) && ctx.threat.has(e.uid)) near = ctx.threat.get(e.uid).has(k);
      else near = dist(e.x, e.y, u.x, u.y) <= (e.ai === 'boss' ? 0 : e.mov) + e.weapon.rmax;
      if (!near) continue;
      list.push(enemyDmg(ctx, e, u, tid).exp * pAlive(e));
    }
    if (!list.length) return 0;
    list.sort((a, b) => b - a);
    const se = (list[0] || 0) + 0.8 * (list[1] || 0) + 0.6 * (list[2] || 0);
    return 1 / (1 + Math.exp(-(se - hp) / (0.12 * u.maxhp + 2)));
  }
  // 自軍フェイズ中に目的を果たした確率(制圧・敵将撃破・敵全滅)
  function playerPhaseWin(ctx, vs) {
    let p = vs.pWin || 0;
    const enemies = vs.units.filter((u) => u.team === 'enemy');
    if (ctx.obj === 'boss' || ctx.obj === 'survive') {
      const bosses = enemies.filter((e) => e.boss);
      if (bosses.length) p = Math.max(p, 1 - bosses.reduce((q, b) => q * pAlive(b), 1));
    }
    if (ctx.obj === 'rout' && enemies.length) p = Math.max(p, enemies.reduce((q, e) => q * (1 - pAlive(e)), 1));
    return p;
  }

  // ---------- 候補手 ----------
  function candidates(ctx, vs, u) {
    const reach = C.reachable(vs, u);
    const stops = [];
    for (const n of reach.values()) if (C.canStop(vs, u, n.x, n.y)) stops.push(n);
    const hp = u.hp;
    const pos = new Map();
    for (const n of stops) pos.set(key(n.x, n.y), posValue(ctx, vs, u, n.x, n.y, hp));
    const out = [];
    const add = (c) => out.push(c);
    const isZoc = !!(u.zoc && R().fionaZoc);
    // 制圧
    if (ctx.obj === 'seize' && ctx.throne && canSeizeUnit(vs, u) && pos.has(key(ctx.throne.x, ctx.throne.y))) add({ uid: u.uid, kind: 'seize', x: ctx.throne.x, y: ctx.throne.y, sv: W.win, cat: 'seize' });
    // 攻撃
    if (u.weapon.type !== 'staff') {
      for (const e of vs.units) {
        if (e.team !== 'enemy' || pAlive(e) <= 0.02) continue;
        const tiles = [];
        for (const n of stops) {
          if (!C.inRange(u.weapon, dist(n.x, n.y, e.x, e.y))) continue;
          const f = C.forecast(vs, u, e, n.x, n.y);
          const cexp = f.d ? f.d.dmg * (f.d.double ? 2 : 1) * pHit(f.d.hit) : 0;
          tiles.push({ n, pre: pos.get(key(n.x, n.y)) - cexp * 1.5 });
        }
        tiles.sort((a, b) => b.pre - a.pre);
        for (const t of tiles.slice(0, 2)) {
          const c = { uid: u.uid, kind: 'attack', x: t.n.x, y: t.n.y, target: e.uid, cat: 'attack' };
          c.sv = attackValue(ctx, vs, u, e, t.n.x, t.n.y);
          add(c);
        }
      }
    }
    // 回復
    if (u.weapon.type === 'staff') {
      const best = new Map();
      for (const n of stops) {
        const ox = u.x, oy = u.y; u.x = n.x; u.y = n.y; // 自己回復の判定のため一時移動
        const ts = C.healTargets(vs, u, n.x, n.y);
        u.x = ox; u.y = oy;
        for (const t of ts) {
          const l = best.get(t.uid) || []; l.push(n); best.set(t.uid, l);
        }
      }
      for (const [tuid, ns] of best) {
        ns.sort((a, b) => pos.get(key(b.x, b.y)) - pos.get(key(a.x, a.y)));
        for (const n of ns.slice(0, 2)) { const c = { uid: u.uid, kind: 'heal', x: n.x, y: n.y, target: tuid, cat: 'heal' }; c.sv = healValue(ctx, vs, u, byUid(vs, tuid), n.x, n.y); add(c); }
      }
    }
    // 移動のみ・傷薬
    const ranked = stops.slice().sort((a, b) => pos.get(key(b.x, b.y)) - pos.get(key(a.x, a.y)) || a.cost - b.cost);
    const nMove = isZoc ? P.zocMoveTiles : P.moveTiles;
    const seen = new Set();
    for (const n of ranked.slice(0, nMove)) { seen.add(key(n.x, n.y)); add({ uid: u.uid, kind: 'wait', x: n.x, y: n.y, sv: pos.get(key(n.x, n.y)), cat: 'move' }); }
    if (!seen.has(key(u.x, u.y))) { seen.add(key(u.x, u.y)); add({ uid: u.uid, kind: 'wait', x: u.x, y: u.y, sv: pos.get(key(u.x, u.y)), cat: 'move' }); }
    // 前進の候補: 最も目的に近づくマスと、敵1体だけが届くマス(釣り出し)。危険の見積もりは最終評価に任せる
    if (u.weapon.type !== 'staff') {
      const exposure = (n) => { let c = 0; const k = key(n.x, n.y); for (const e of vs.units) if (e.team === 'enemy' && e.alive && ctx.threat.has(e.uid) && ctx.threat.get(e.uid).has(k)) c++; return c; };
      const prog = stops.map((n) => ({ n, p: progress(ctx, vs, u, n.x, n.y) + terrBonus(vs, n.x, n.y) * 0.5, c: exposure(n) })).sort((a, b) => b.p - a.p);
      const picks = [prog.find((o) => o.c === 1), prog.find((o) => o.c === 0), prog[0]];
      for (const o of picks) if (o && !seen.has(key(o.n.x, o.n.y))) { seen.add(key(o.n.x, o.n.y)); add({ uid: u.uid, kind: 'wait', x: o.n.x, y: o.n.y, sv: pos.get(key(o.n.x, o.n.y)), cat: 'advance' }); }
    }
    if (u.potions > 0 && u.hp < u.maxhp) for (const n of ranked.slice(0, 2)) {
      const amt = Math.min(R().potionHeal, u.maxhp - u.hp);
      add({ uid: u.uid, kind: 'potion', x: n.x, y: n.y, sv: posValue(ctx, vs, u, n.x, n.y, u.hp + amt) + hpValue(ctx, vs, u, n.x, n.y, u.hp, u.hp + amt), cat: 'potion' });
    }
    // 種類ごとの最良を残しつつ上限まで
    out.sort((a, b) => b.sv - a.sv);
    const keep = [], cats = new Set();
    for (const c of out) if (!cats.has(c.cat)) { cats.add(c.cat); keep.push(c); }
    for (const c of out) { if (keep.length >= P.perUnit) break; if (!keep.includes(c)) keep.push(c); }
    return { list: keep, ranked, pos };
  }
  // 撃破・削り・経験値・反撃による戦闘不能・攻撃位置の危険度
  function attackValue(ctx, vs, u, e, x, y) {
    const ox = u.x, oy = u.y; u.x = x; u.y = y;
    const r = combatDist(vs, u, e, x, y);
    u.x = ox; u.y = oy;
    const kv = ctx.kval.get(e.uid) || 40;
    const pe0 = pAlive(e);
    const pKill = r.nd[0] - e.pd[0];
    const chipBefore = pe0 > 0 ? (1 - expHpAlive(e) / e.maxhp) : 0;
    const tmp = { pd: r.nd, maxhp: e.maxhp };
    const pe1 = 1 - r.nd[0];
    const chipAfter = pe1 > 0 ? (1 - expHpAlive(tmp) / e.maxhp) : 0;
    let v = pKill * kv + (pe1 * chipAfter - pe0 * chipBefore) * W.chip * Math.min(kv, W.chipCap);
    if (ctx.obj === 'boss' && e.boss) v += pKill * W.win * 0.5;
    v += r.exp * W.expW * (ctx.grow[u.uid] || 0);
    v -= r.pDeathA * deathW(ctx, u);
    const hpAfter = expHpAlive({ pd: r.na, maxhp: u.maxhp }) || 1;
    v += (1 - r.pDeathA) * posValue(ctx, vs, u, x, y, hpAfter);
    // 倒した敵の攻撃範囲から外れる分は静的評価に入らないので、撃破価値の中に含めたとみなす
    return v;
  }
  function hpValue(ctx, vs, t, x, y, h0, h1) {
    const hurt = (h) => W.hurt * Math.pow(Math.max(0, 1 - h / t.maxhp), 2);
    return hurt(h0) - hurt(h1) + staticRisk(ctx, vs, t, x, y, h0) - staticRisk(ctx, vs, t, x, y, h1);
  }
  function healValue(ctx, vs, h, t, x, y) {
    const amt = Math.min(C.healAmount(h), t.maxhp - t.hp);
    const tx = t === h ? x : t.x, ty = t === h ? y : t.y;
    let v = hpValue(ctx, vs, t, tx, ty, t.hp, t.hp + amt);
    v += X().heal * W.expW * (ctx.grow[h.uid] || 0);
    v += posValue(ctx, vs, h, x, y, t === h ? t.hp + amt : h.hp);
    return v;
  }

  // ---------- 行動の適用(仮想盤面) ----------
  // 合法性も確かめる。だめなら false
  function applyV(vs, act) {
    const u = byUid(vs, act.uid);
    if (!u || !u.alive || u.acted) return false;
    if (act.x !== u.x || act.y !== u.y) {
      const n = C.reachable(vs, u).get(key(act.x, act.y));
      if (!n || !C.canStop(vs, u, act.x, act.y)) return false;
    }
    u.x = act.x; u.y = act.y;
    if (act.kind === 'attack') {
      const e = byUid(vs, act.target);
      if (!e || pAlive(e) <= 0 || u.weapon.type === 'staff' || !C.inRange(u.weapon, dist(u.x, u.y, e.x, e.y))) return false;
      act.pred = applyCombat(vs, u, e, u.x, u.y);
    } else if (act.kind === 'heal') {
      const t = byUid(vs, act.target);
      if (!t || !C.healTargets(vs, u, u.x, u.y).includes(t)) return false;
      shiftHeal(t, C.healAmount(u));
      if (u.lv < X().maxLv) vs.exp[u.uid] = (vs.exp[u.uid] || 0) + X().heal;
    } else if (act.kind === 'potion') {
      if (!(u.potions > 0 && u.hp < u.maxhp)) return false;
      u.potions--; shiftHeal(u, R().potionHeal);
    } else if (act.kind === 'seize') {
      if (!C.canSeize(vs, u)) return false;
      vs.pWin = 1;
    }
    u.acted = true;
    return true;
  }
  function replay(vs0, acts) {
    const vs = cloneV(vs0);
    for (const a of acts) { const c = Object.assign({}, a); if (!applyV(vs, c)) return null; }
    return vs;
  }

  // ---------- 手番の計画 ----------
  function planTurn(st, stats) {
    const vs0 = makeV(st);
    for (const u of vs0.units) if (u.team === 'player') u.acted = !!st.units.find((x) => x.uid === u.uid).acted;
    const ctx = makeCtx(st, vs0);
    const pend = vs0.units.filter((u) => u.team === 'player' && u.alive && !u.acted).map((u) => u.uid);
    if (!pend.length) return [];
    // ビーム探索。部分計画は「まだ動いていない仲間はその場で待機」とみなして最終評価で並べる
    let beam = [{ vs: vs0, acts: [], left: pend }];
    const finals = [];
    const sigSeen = new Set();
    for (let step = 0; step < pend.length; step++) {
      const kids = [];
      const seen = new Set();
      for (const b of beam) {
        for (const uid of b.left) {
          const u = byUid(b.vs, uid);
          const cs = candidates(ctx, b.vs, u).list;
          for (const c of cs) {
            const act = { uid: c.uid, kind: c.kind, x: c.x, y: c.y, target: c.target };
            const acts = b.acts.concat([act]);
            // 同じ行動の集合(順序違い)は先に作った方だけ評価する
            const sig = acts.map((a) => `${a.uid}:${a.kind}:${a.x},${a.y}:${a.target || ''}`).sort().join('|');
            if (seen.has(sig)) continue;
            seen.add(sig);
            const vs = cloneV(b.vs);
            if (!applyV(vs, act)) continue;
            const ev = evaluate(ctx, vs); stats.evals++;
            if (P.debugKids && step === 0) P.debugKids({ c, ev });
            kids.push({ vs, acts, score: ev.score, left: b.left.filter((x) => x !== uid) });
          }
        }
      }
      kids.sort((a, b) => b.score - a.score);
      beam = kids.slice(0, P.beam);
      if (!beam.length) break;
      // 勝利が確定した計画はそこで打ち切ってよい(残りは待機)
      if (beam[0].score >= W.win * 0.999) break;
    }
    for (const b of beam) { const sig = b.acts.map((a) => `${a.uid}:${a.kind}:${a.x},${a.y}:${a.target || ''}`).join('|'); if (!sigSeen.has(sig)) { sigSeen.add(sig); finals.push(b.acts); } }
    // 集中攻撃の種計画
    for (const acts of focusPlans(ctx, vs0, pend)) { const sig = acts.map((a) => `${a.uid}:${a.kind}:${a.x},${a.y}:${a.target || ''}`).join('|'); if (!sigSeen.has(sig)) { sigSeen.add(sig); finals.push(acts); } }
    // 最終評価
    let best = null;
    for (const acts of finals) {
      const vs = replay(vs0, acts); if (!vs) continue;
      const ev = evaluate(ctx, vs); stats.evals++;
      if (P.debug) P.debug({ acts, ev, ctx });
      if (!best || ev.score > best.score) best = { acts, score: ev.score, ev };
    }
    if (!best) return [];
    best = localSearch(ctx, vs0, best, stats);
    stats.plans++;
    return best.acts.map((a) => Object.assign({}, a));
  }

  // 脅威度・目的上の価値が高い敵に攻撃を集め、とどめは経験値の価値が高い仲間に回す
  function focusPlans(ctx, vs0, pend) {
    const enemies = vs0.units.filter((e) => e.team === 'enemy' && e.alive).sort((a, b) => focusVal(ctx, b) - focusVal(ctx, a) || (a.uid < b.uid ? -1 : 1));
    const plans = [];
    for (const e of enemies.slice(0, P.focusSeeds)) {
      // 攻撃役ごとに攻撃位置の候補(反撃が軽く、位置のよい順に5つ)を作り、位置が重ならない組み合わせを全探索する
      const opts = [];
      for (const uid of pend) {
        const u = byUid(vs0, uid);
        if (!u || u.weapon.type === 'staff') continue;
        const tiles = [];
        for (const n of C.reachable(vs0, u).values()) {
          if (!C.canStop(vs0, u, n.x, n.y) || !C.inRange(u.weapon, dist(n.x, n.y, e.x, e.y))) continue;
          const f = C.forecast(vs0, u, e, n.x, n.y);
          const dmg = f.a.dmg * (f.a.double ? 2 : 1) * pHit(f.a.hit);
          const cMax = f.d ? f.d.dmg * (f.d.double ? 2 : 1) : 0, cExp = f.d ? cMax * pHit(f.d.hit) : 0;
          const cost = (cExp / Math.max(1, u.hp)) * 10 + (cMax >= u.hp ? 60 : 0);
          tiles.push({ x: n.x, y: n.y, dmg, cost, pre: posValue(ctx, vs0, u, n.x, n.y, Math.max(1, u.hp - cExp)) - cost * 3 });
        }
        if (!tiles.length) continue;
        tiles.sort((a, b) => b.pre - a.pre);
        opts.push({ uid, tiles: tiles.slice(0, 5) });
      }
      const need = e.hp;
      let bestCombo = null;
      const chosen = [], used = new Set();
      (function dfs(i, dmg, cost) {
        if (dmg >= need) { const sc = -cost - 3 * chosen.length; if (!bestCombo || sc > bestCombo.sc) bestCombo = { sc, list: chosen.slice() }; return; }
        if (i >= opts.length) return;
        dfs(i + 1, dmg, cost);
        for (const t of opts[i].tiles) {
          const k = key(t.x, t.y); if (used.has(k)) continue;
          used.add(k); chosen.push({ uid: opts[i].uid, t });
          dfs(i + 1, dmg + t.dmg, cost + t.cost);
          chosen.pop(); used.delete(k);
        }
      })(0, 0, 0);
      if (!bestCombo) continue;
      // 並び: 与ダメージの大きい順に削り、とどめは「その一撃が必要な仲間」のうち経験値の価値が最も高い者
      const list = bestCombo.list.slice().sort((a, b) => b.t.dmg - a.t.dmg);
      const total = list.reduce((s, c) => s + c.t.dmg, 0);
      let fin = null;
      for (const c of list) if (total - c.t.dmg < need && (!fin || (ctx.grow[c.uid] || 0) > (ctx.grow[fin.uid] || 0))) fin = c;
      const order = fin ? list.filter((c) => c !== fin).concat([fin]) : list;
      let vs = cloneV(vs0); const acts = []; let left = pend.slice();
      for (const c of order) {
        const act = { uid: c.uid, kind: 'attack', x: c.t.x, y: c.t.y, target: e.uid };
        const t = cloneV(vs);
        if (!applyV(t, act)) continue;
        acts.push(act); vs = t; left = left.filter((x) => x !== c.uid);
        if (pAlive(byUid(vs, e.uid)) < 0.02) break;
      }
      if (!acts.length) continue;
      // 残りは静的価値の高い手で貪欲に埋める
      for (const uid of left.slice()) {
        const u = byUid(vs, uid); if (!u || !u.alive) continue;
        const cs = candidates(ctx, vs, u).list;
        for (const c of cs) { const t = cloneV(vs); const act = { uid, kind: c.kind, x: c.x, y: c.y, target: c.target }; if (applyV(t, act)) { acts.push(act); vs = t; break; } }
      }
      plans.push(acts);
    }
    return plans;
  }
  const focusVal = (ctx, e) => (ctx.kval.get(e.uid) || 0) + (ctx.obj === 'boss' && e.boss ? 1000 : 0);

  // 移動のみの行動と攻撃位置を1つずつ差し替えて、最終評価が上がれば採用する
  function localSearch(ctx, vs0, best, stats) {
    for (let i = 0; i < best.acts.length; i++) {
      const a = best.acts[i];
      if (a.kind === 'seize') continue;
      const pre = replay(vs0, best.acts.slice(0, i)); if (!pre) continue;
      const u = byUid(pre, a.uid); if (!u) continue;
      const cand = candidates(ctx, pre, u);
      const n = u.zoc && R().fionaZoc ? P.zocLocalTiles : P.localTiles;
      let tiles;
      if (a.kind === 'attack') {
        const e = byUid(pre, a.target);
        tiles = cand.ranked.filter((t) => e && C.inRange(u.weapon, dist(t.x, t.y, e.x, e.y))).slice(0, n);
      } else if (a.kind === 'heal') {
        const t0 = byUid(pre, a.target);
        tiles = cand.ranked.filter((t) => { const ox = u.x, oy = u.y; u.x = t.x; u.y = t.y; const ok = C.healTargets(pre, u, t.x, t.y).includes(t0); u.x = ox; u.y = oy; return ok; }).slice(0, n);
      } else tiles = cand.ranked.slice(0, n);
      for (const t of tiles) {
        if (t.x === a.x && t.y === a.y) continue;
        const acts = best.acts.slice(); acts[i] = Object.assign({}, a, { x: t.x, y: t.y });
        const vs = replay(vs0, acts); if (!vs) continue;
        const ev = evaluate(ctx, vs); stats.evals++;
        if (ev.score > best.score + 1e-9) best = { acts, score: ev.score, ev };
      }
    }
    return best;
  }

  // ---------- 本番盤面での実行 ----------
  // 人間がブラウザで選べる手かを確かめてから、エンジンの関数で行う。成功すれば結果を返す
  function execute(st, act, stats) {
    const u = st.units.find((x) => x.uid === act.uid);
    if (!u || !u.alive || u.acted || u.team !== 'player' || st.phase !== 'player') { stats.rejected++; return null; }
    const x0 = u.x, y0 = u.y;
    const reach = C.reachable(st, u);
    if (!reach.has(key(act.x, act.y)) || !C.canStop(st, u, act.x, act.y)) { stats.rejected++; return null; }
    u.x = act.x; u.y = act.y;
    const back = () => { u.x = x0; u.y = y0; stats.rejected++; return null; };
    let res = { kind: act.kind };
    if (act.kind === 'attack') {
      const e = st.units.find((x) => x.uid === act.target && x.alive && x.team === 'enemy');
      if (!e || u.weapon.type === 'staff' || !C.inRange(u.weapon, dist(u.x, u.y, e.x, e.y))) return back();
      const r = C.resolveCombat(st, u, e);
      res = { kind: 'attack', killed: !e.alive, attackerDead: !u.alive, hp: u.hp, crit: r.events.some((ev) => ev.crit) };
    } else if (act.kind === 'heal') {
      const t = st.units.find((x) => x.uid === act.target && x.alive && x.team === 'player');
      if (!t || !C.healTargets(st, u).includes(t)) return back();
      C.doHeal(st, u, t);
    } else if (act.kind === 'potion') {
      if (!(u.potions > 0 && u.hp < u.maxhp)) return back();
      C.usePotion(st, u);
    } else if (act.kind === 'seize') {
      if (!C.canSeize(st, u)) return back();
      st.seized = true;
    } else if (act.kind !== 'wait') return back();
    C.endAction(st, u, act.kind, u.x !== x0 || u.y !== y0);
    if (u.alive) u.acted = true;
    stats.actions[act.kind] = (stats.actions[act.kind] || 0) + 1;
    return res;
  }
  // 実際の結果が計画の前提から外れたか
  function diverged(st, act, res) {
    if (!res || act.kind !== 'attack' || !act.pred) return false;
    const pk = act.pred.pKill, pdA = act.pred.pDeathA;
    if (res.killed !== (pk >= 0.5)) return true;
    if (res.attackerDead && pdA < 0.5) return true;
    const u = st.units.find((x) => x.uid === act.uid);
    const ehp = expHpAlive({ pd: act.pred.na, maxhp: u.maxhp });
    if (u.alive && res.hp < ehp - 0.25 * u.maxhp) return true;
    return false;
  }

  const stats = { evals: 0, plans: 0, rejected: 0, replans: 0, thinkMs: 0, turns: 0, actions: {} };
  const starts = new WeakMap(); // 戦闘ごとの出撃位置
  function playerTurn(st) {
    stats.turns++;
    if (!starts.has(st)) starts.set(st, new Map(st.units.filter((u) => u.team === 'player').map((u) => [u.uid, [u.x, u.y]])));
    for (let guard = 0; guard < 20; guard++) {
      if (C.outcome(st)) return;
      if (!C.alive(st, 'player').some((u) => !u.acted)) return;
      const t0 = Date.now();
      // 計画には本番盤面の複製だけを使う。乱数を呼んでいないことも確かめる
      const rng = st.rng; let calls = 0; st.rng = function () { calls++; return rng(); };
      const plan = planTurn(st, stats);
      st.rng = rng;
      if (calls) throw new Error('AI-Claude: 思考中に戦闘乱数が呼ばれました');
      stats.thinkMs += Date.now() - t0;
      if (!plan.length) break;
      let replan = false;
      for (const act of plan) {
        if (C.outcome(st)) return;
        const res = execute(st, act, stats);
        if (!res) { replan = true; break; }
        if (diverged(st, act, res)) { replan = true; stats.replans++; break; }
      }
      if (!replan) break;
    }
    // 計画が尽きても未行動の仲間がいれば待機させる(ブラウザでの「待機」に相当)
    for (const u of C.alive(st, 'player')) if (!u.acted && !C.outcome(st)) { C.endAction(st, u, 'wait', false); u.acted = true; stats.actions.wait = (stats.actions.wait || 0) + 1; }
  }

  return { id: 'claude', name: 'AI-Claude(手番ビーム探索+敵AI再生)', playerTurn, stats, _test: { pHit, makeV, cloneV, combatDist, enemyPhase, planTurn, execute, applyV } };
};
