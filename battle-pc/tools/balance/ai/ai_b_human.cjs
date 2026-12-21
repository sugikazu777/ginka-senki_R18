// AI-B 人間版(検証専用。製品のビルドには含めない)。
//
// 人が遊ぶときにしそうな動きを AI-B に足したもの。原本の ai_b.js は書き換えず、決まった場所に差分を当てて動かす
// (ai_b_growth.cjs・ai_b_guard.cjs と同じ方式。その2つの差分もそのまま使う)。
//
// 入っているもの(どれも opts か環境変数で切り替える。数値の既定は下の DEFAULTS):
//   育成    growth / mode   … AI-B 育成版と同じ(遅れている味方にとどめを譲る)。GINKA_AI_GROWTH / GINKA_AI_GROWTH_MODE
//   大盾    eval / first / bonus … AI-B 大盾版と同じ。GINKA_AI_GUARD_EVAL / GINKA_AI_GUARD_FIRST / GINKA_AI_GUARD_BONUS
//   増援    rein   … 次のターンの初めに出る増援を知っている(2回目以降のプレイで覚えている)。
//                    出現する位置に仮の敵を置き、「その敵も次の敵フェイズに攻撃してくる」として敵フェイズを予測し直し、
//                    増える被害の rein 倍を評価に足す(rein = 0 で知らない。1 で、今いる敵と同じ重さ)。GINKA_AI_REIN
//   待ち構え hold  … 向かってくる敵(charge)が 2ターン以内に届く距離にいるあいだは、前へ出る評価を入れない。
//                    敵の攻撃の届く範囲のすぐ外で待ち、引き込んで迎え撃つ。膠着(戦闘のないターンが2以上)したら、いつもどおり前へ出る。GINKA_AI_HOLD(0/1)
//   ミス    noise  … 毎回「いちばん良い手」ではなく、上位の手から、評価の差に応じた確率で選ぶ(softmax。noise は温度、評価の点数の単位)。
//                    乱数は戦闘の乱数とは別に、盤面(シード・ターン・ログの長さ)から決める。同じ設定・同じシードなら同じ結果。GINKA_AI_NOISE
//   撤退したらやり直す(GINKA_AI_RESET)は、AI ではなくシミュレーター(tools/lab/sim.ts)が受け持つ。
//
//   growth = 0, eval = first = false, bonus = rein = noise = 0, hold = false なら、AI-B と完全に同じ動きになる(テストで確認している)。
//
// 使い方(LAB 形式の AI): require(このファイル)(S, { growth, mode, eval, first, bonus, rein, hold, noise })
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Module = require('module');
const growthAi = require('./ai_b_growth.cjs');
const guardAi = require('./ai_b_guard.cjs');

const AI_B_SHA256 = guardAi.AI_B_SHA256;
const DEFAULT_SOURCE = guardAi.DEFAULT_SOURCE;
const DEFAULTS = { growth: 20, mode: 'yield', eval: true, first: true, bonus: 0, rein: 0.5, hold: true, noise: 3, art: true, artCost: 6 };

// 奥義(rules.art が ON の時だけ働く。OFF なら C.artOf が null を返すので、候補は増えない)。
// 奥義は1戦闘に1回なので、使う候補の評価から ARTCOST を引く(温存の価値)。号令は、行動済みの味方がもう一度動いた時の改善幅で評価する。
// 不落の大盾は「隣の味方は狙われない」として敵フェイズを予測する(大盾が受けるダメージは見込まない。大盾は必ず半減なので軽く見てよいとする近似)。
const ART_CODE = `
  const ART = GO.art === undefined ? true : !!GO.art, ARTCOST = Number(GO.artCost === undefined ? 6 : GO.artCost);
  function rallyGain(ctx, t) {
    if (!ctx.rally) ctx.rally = new Map();
    if (!ctx.rally.has(t)) { const was = ctx.inRally; ctx.inRally = true; try { ctx.rally.set(t, Math.max(0, bestFor(ctx, t, false).gain)); } finally { ctx.inRally = was; } }
    return ctx.rally.get(t);
  }
  function artCands(ctx, u, i, masks, pos) {
    if (!ART || !C.artOf) return [];
    const two = techCands(ctx, u, i, masks, pos); // 改訂版(rules.art2 / combo2)。旧版とは同時に使わない
    if (R().art2) return two;
    const art = C.artOf(u); if (!art) return two;
    const st = ctx.st, o = st.stage.objective, out = [];
    if (art.id === 'sanctuary') {
      const hp = new Map(); let gain = 0;
      for (const t of C.alive(st, 'player')) {
        if (t !== u && C.dist(u.x, u.y, t.x, t.y) > 2) continue;
        const amt = Math.min(Math.ceil(t.maxhp * 0.5), t.maxhp - t.hp);
        if (amt > 0) { hp.set(t, t.hp + amt); gain += amt / t.maxhp; }
      }
      if (gain > 0) out.push({ score: -predict(ctx, masks, hp) - pos + gain * 12 + 1.5 - ARTCOST, i, kind: 'art', target: u });
    } else if (art.id === 'bulwark') {
      const adj = C.alive(st, 'player').filter((t) => t !== u && C.dist(u.x, u.y, t.x, t.y) === 1);
      if (adj.length) out.push({ score: -predict(ctx, masks, null, new Set(adj)) - pos - ARTCOST, i, kind: 'art', target: u });
    } else if (art.id === 'rally') {
      const base = -predict(ctx, masks) - pos;
      for (const t of C.alive(st, 'player')) {
        if (t === u || (ctx.pending && ctx.pending.has(t)) || C.dist(u.x, u.y, t.x, t.y) > 2) continue;
        const g = rallyGain(ctx, t);
        if (g > 0) out.push({ score: base + g - ARTCOST, i, kind: 'art', target: t });
      }
    } else {
      for (const e of C.artTargets(st, u, u.x, u.y)) {
        const f = C.artForecast(st, u, e, u.x, u.y);
        if (f.a.dmg <= 0) continue;
        let sc = attackScore(ctx, u, e, f, masks, pos);
        for (const sp of C.artSplash(st, u, e)) { // 紅蓮で巻き込む敵
          const d = Math.min(C.artForecast(st, u, sp, u.x, u.y).a.dmg, sp.hp);
          sc += (d / sp.maxhp) * 8 + (d >= sp.hp ? 25 + 30 * (ctx.thr.get(sp) || 0) : 0);
        }
        out.push({ score: sc - ARTCOST, i, kind: 'art', target: e });
      }
    }
    // 合体奥義(rules.combo): 隣のまだ動いていない味方と2人で攻撃する。2人ぶんの奥義と、相方の行動(COMBO_PARTNER)を使う
    if (C.comboPartners) for (const p of C.comboPartners(st, u, u.x, u.y)) {
      if (!ctx.pending || !ctx.pending.has(p)) continue;
      for (const e of C.comboTargets(st, u, u.x, u.y)) {
        const fc = C.comboForecast(st, u, p, e, u.x, u.y), dmg = fc.a.dmg + fc.b.dmg;
        if (dmg <= 0) continue;
        const f = { a: { dmg, critDmg: dmg, hit: 100, crit: 0, double: false }, d: null };
        out.push({ score: attackScore(ctx, u, e, f, masks, pos) - 2 * ARTCOST - COMBO_PARTNER, i, kind: 'combo', target: e, partner: p });
      }
    }
    return out.concat(two);
  }
  // ---------- 改訂版の技(rules.art2 / combo2) ----------
  // 技ごとに、エンジンの予測(previewTech。実際の処理を盤面の写しで動かしたもの)から評価する。固定のボーナスは足さない。
  //   攻撃: 与えるダメージ・撃破(撃破した敵は次の敵フェイズの予測から外す)。勝利になる撃破は WIN
  //   回復: 回復した割合 × 12(杖の回復と同じ重み)、回復後の HP で敵フェイズを予測し直す
  //   守り: 白百合(隣の味方)・白銀の誓剣(リリア)・紅椿(ローザ)・椿の見守る庭(エリス)は、守られる人が狙われないとして予測する(近似。特殊反撃の与えるダメージは見込まない)
  //   再行動: 号令と同じく、その味方がもう一度動いた時の改善幅。再移動: 敵の攻撃が届くマスにいて、2マスで届かないマスへ逃げられるなら 6(近似)
  //   温存の価値: 個人奥義は ARTCOST、合体奥義は 2人ぶん(2 × ARTCOST)と相方の行動ぶん(COMBO_PARTNER)
  // AI は行動済みの味方を pending で管理し acted を立てないので、技の条件を調べる間だけ acted を pending に合わせる
  function withActed(ctx, u, fn) {
    const st = ctx.st, saved = [];
    for (const p of C.alive(st, 'player')) { saved.push([p, p.acted]); p.acted = p !== u && !!ctx.pending && !ctx.pending.has(p); }
    try { return fn(); } finally { for (const [p, v] of saved) p.acted = v; }
  }
  // 再行動の改善幅(rallyGain)を見積もる間は、技を候補に入れない(再帰を防ぐ。祈りの剣の後のリリアは奥義を使い切っているので正しい。
  // 号令で再行動する味方が奥義を残している場合は、その奥義のぶんを低く見積もる)
  function techCands(ctx, u, i, masks, pos) {
    if (!C.techOptions || !(R().art2 || R().combo2) || ctx.inRally) return [];
    const st = ctx.st, out = [];
    withActed(ctx, u, () => {
      for (const o of C.techOptions(st, u, u.x, u.y)) {
        if (o.partner && (!ctx.pending || !ctx.pending.has(o.partner))) continue;
        (st._art2opp || (st._art2opp = new Set())).add(o.def.id); // 集計用: この戦闘で一度でも候補になった技(選択率の分母)
        const cost = o.partner ? 2 * ARTCOST + COMBO_PARTNER : ARTCOST;
        for (const pk of o.picks) {
          const r = C.previewTech(st, u, o.def.id, pk, o.partner);
          out.push({ score: techScore(ctx, u, r, masks, pos) - cost, i, kind: 'tech', tech: o.def.id, pick: { x: pk.x, y: pk.y }, partner: o.partner, target: pk.unit });
        }
      }
    });
    return out;
  }
  const PROTECT = { bulwark2: 'adjF', C10: 'adjF', C13: 'adjF', C14: 'adjF', C03: 'lilia', camellia2: 'rosa', C12: 'eris' };
  function techScore(ctx, u, r, masks, pos) {
    const st = ctx.st, o = st.stage.objective, hp = new Map(), gone = new Set(), by = new Map();
    let sc = 0, win = false, healed = 0;
    for (const s of r.steps) if (s.k === 'strike' && s.tgt.team === 'enemy') { const d = by.get(s.tgt) || { dmg: 0, kill: false }; d.dmg += s.dmg; d.kill = d.kill || s.kill; by.set(s.tgt, d); }
    for (const [e, d] of by) {
      const thr = ctx.thr.get(e) || 0, goalBoss = e.boss && (o === 'boss' || o === 'seize');
      const kv = (25 + 30 * thr + (e.boss ? 20 : 0) + (goalBoss ? 300 : 0)) * (o === 'survive' ? 0.5 : 1);
      sc += (Math.min(d.dmg, e.hp) / e.maxhp) * 8;
      if (d.kill) { sc += kv; gone.add(e); if (winsIfKilled(st, e)) win = true; }
      else {
        const regen = Math.ceil(e.maxhp * (ctx.g.heal[e.y * ctx.g.W + e.x] || 0));
        const feas = Math.max(0, Math.min(1, (((ctx.potential.get(e) || 0) - regen) * FEAS_TURNS) / e.hp));
        sc += (d.dmg / e.hp) * kv * feas * feas * 0.8;
      }
    }
    if (o === 'rout' && by.size && !C.pendingReinforce(st) && C.alive(st, 'enemy').every((e) => gone.has(e))) win = true;
    if (win) sc += WIN;
    for (const s of r.steps) if (s.k === 'heal') { hp.set(s.unit, (hp.has(s.unit) ? hp.get(s.unit) : s.unit.hp) + s.amt); healed += s.amt / s.unit.maxhp; }
    if (healed > 0) sc += healed * 12 + 1.5;
    const who = (id) => [u, r.partner].find((x) => x && x.id === id);
    const pr = PROTECT[r.id];
    if (pr === 'adjF') { const F = who('fiona'); if (F) for (const t of C.alive(st, 'player')) if (t !== F && C.dist(t.x, t.y, F.x, F.y) === 1) gone.add(t); }
    else if (pr) { const t = who(pr); if (t) gone.add(t); }
    for (const s of r.steps) if (s.k === 'react' && s.unit !== u) sc += rallyGain(ctx, s.unit);
    if (r.react === u) sc += rallyGain(ctx, u);
    if (r.canto) sc += cantoValue(ctx, r.canto);
    // 踏み込み(銀花流星)で動く人は、動いた先で敵フェイズを予測する
    const moved = [];
    for (const s of r.steps) if (s.k === 'move') { moved.push([s.unit, s.unit.x, s.unit.y]); s.unit.x = s.to.x; s.unit.y = s.to.y; }
    try { sc -= predict(ctx, masks, hp, gone); } finally { for (const [m, x, y] of moved) { m.x = x; m.y = y; } }
    return sc - pos;
  }
  function dangerSet(ctx) { if (!ctx.danger) ctx.danger = C.dangerZone(ctx.st); return ctx.danger; }
  function cantoValue(ctx, m) {
    const dz = dangerSet(ctx);
    if (!dz.has(m.x + ',' + m.y)) return 0;
    const reach = C.reachable(ctx.st, { x: m.x, y: m.y, mov: 2, team: m.team, armor: m.armor });
    for (const n of reach.values()) if (C.canStop(ctx.st, m, n.x, n.y) && !dz.has(n.x + ',' + n.y)) return 6;
    return 0;
  }
  /** 技を実際に使う。相方は pending から外し、再行動する人は pending に戻す。再移動は、敵フェイズの予測がいちばん良いマスへ */
  function runTech(ctx, u, a, pending) {
    const st = ctx.st;
    const r = withActed(ctx, u, () => C.useTech(st, u, a.tech, a.pick, a.partner));
    if (r.partner) pending.delete(r.partner);
    if (r.react && r.react.alive) pending.add(r.react);
    if (r.canto && r.canto.alive && !C.outcome(st)) {
      refresh(ctx); ctx.danger = null;
      const m = r.canto, x0 = m.x, y0 = m.y;
      let best = null;
      for (const p of C.cantoTiles(st, m)) {
        m.x = p.x; m.y = p.y;
        const v = predict(ctx, new Map()) + posCost(ctx, m, p.y * ctx.g.W + p.x);
        if (!best || v < best.v - 1e-9) best = { v, p };
      }
      m.x = x0; m.y = y0;
      C.useCanto(st, m, best ? best.p.x : x0, best ? best.p.y : y0);
    }
    return r;
  }
  const COMBO_PARTNER = 4;
  // 攻撃の評価(AI-B の evalTile の攻撃と同じ式)
  function attackScore(ctx, u, e, f, masks, pos) {
    const st = ctx.st, o = st.stage.objective;
    const r = combat(st, u, e, f), thr = ctx.thr.get(e) || 0;
    const goalBoss = e.boss && (o === 'boss' || o === 'seize');
    const kv = (25 + 30 * thr + (e.boss ? 20 : 0) + (goalBoss ? 300 : 0)) * (o === 'survive' ? 0.5 : 1);
    const regen = Math.ceil(e.maxhp * (ctx.g.heal[e.y * ctx.g.W + e.x] || 0));
    const feas = Math.max(0, Math.min(1, (((ctx.potential.get(e) || 0) - regen) * FEAS_TURNS) / e.hp));
    const chip = Math.max(0, r.dealt - r.pKill * e.hp) / e.hp;
    let sc = (r.dealt / e.maxhp) * 8 + r.pKill * kv + chip * kv * feas * feas * 0.8 - pos;
    sc -= r.pDie * deathWeight(st, u);
    if (r.pKill > 0) sc += winsIfKilled(st, e) ? r.pKill * WIN : -r.pKill * predict(ctx, masks, new Map([[u, r.huK]]), new Set([e]));
    if (r.pBoth > 0) sc -= r.pBoth * predict(ctx, masks, new Map([[u, r.huA]]));
    if (r.pDie > 0) sc -= r.pDie * predict(ctx, masks, null, new Set([u]));
    return sc;
  }`;

const SIG = 'module.exports = function makeAiB(S, opts) {\n';
const strip = (s) => { if (!s.startsWith(SIG)) throw new Error('ai_b_human: 組み合わせる差分の先頭が想定と違う'); return s.slice(SIG.length); };
const HEADER = SIG + strip(guardAi.PATCHES[0][1]) + '\n' + strip(growthAi.PATCHES[0][1]) + '\n' +
  '  const REIN = Number(GO.rein || 0), HOLD = !!GO.hold, NOISE = Number(GO.noise || 0);\n' +
  '  // 次のターンの初めに出る増援を、仮の敵として作る(盤面は元に戻す)\n' +
  '  function phantoms(st) {\n' +
  "    if (!REIN || !(st.stage.reinforce || []).some((r) => r.turn === st.turn + 1)) return [];\n" +
  '    const t = st.turn, n = st.units.length, es = st.eseq, nl = st.log.length;\n' +
  '    st.turn = t + 1; let out;\n' +
  '    try { out = C.spawnReinforcements(st); } finally { st.turn = t; st.units.length = n; st.eseq = es; st.log.length = nl; }\n' +
  '    for (const u of out) { u.phantom = true; u.acted = false; }\n' +
  '    return out;\n' +
  '  }\n' +
  '  // ミス: 盤面から決まる乱数(戦闘の乱数は使わない)\n' +
  '  function boardRand(st, salt) {\n' +
  '    let h = (st.seed ^ Math.imul(st.turn, 0x9e3779b1) ^ Math.imul(st.log.length + 1, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35)) >>> 0;\n' +
  '    h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h = Math.imul(h ^ (h >>> 15), 0x846ca68b); h ^= h >>> 16;\n' +
  '    return (h >>> 0) / 4294967296;\n' +
  '  }\n' +
  '  function noisy(ctx, pick, a) {\n' +
  '    if (!NOISE) return a;\n' +
  '    const seen = new Set(), list = [];\n' +
  "    for (const c of [a, ...pick.cands]) { const k = c.i + ':' + c.kind + ':' + (c.target ? c.target.uid : ''); if (seen.has(k)) continue; seen.add(k); list.push(c); if (list.length >= 8) break; }\n" +
  '    const top = Math.max(...list.map((c) => c.score)), w = list.map((c) => Math.exp((c.score - top) / NOISE)), sum = w.reduce((s, v) => s + v, 0);\n' +
  '    let r = boardRand(ctx.st, ctx.st.units.indexOf(pick.u)) * sum;\n' +
  '    for (let j = 0; j < list.length; j++) { r -= w[j]; if (r <= 0) return list[j]; }\n' +
  '    return list[list.length - 1];\n' +
  '  }';

// 人間版で足す差分(育成版・大盾版の差分を当てた後のソースに当てる)
const HUMAN = [
  // 増援: 敵フェイズの予測に仮の敵を入れた場合との差を、rein 倍して足す
  ['  function predict(ctx, masks, hp, gone) {\n    const { st, g } = ctx;\n',
    '  function predict(ctx, masks, hp, gone) {\n' +
    '    const base = predict0(ctx, masks, hp, gone, ctx.enemies);\n' +
    '    if (!REIN || !ctx.phantoms || !ctx.phantoms.length) return base;\n' +
    '    return base + REIN * (predict0(ctx, masks, hp, gone, ctx.enemies.concat(ctx.phantoms)) - base);\n' +
    '  }\n' +
    '  function predict0(ctx, masks, hp, gone, enemies) {\n    const { st, g } = ctx;\n'],
  ['    for (const e of ctx.enemies) {\n      if (gone && gone.has(e)) continue;\n      const m = masks.get(e) || ctx.masks.get(e);',
    '    for (const e of enemies) {\n      if (gone && gone.has(e)) continue;\n      const m = masks.get(e) || ctx.masks.get(e);'],
  ['      for (const e of ctx.enemies) {\n        if (gone && gone.has(e)) continue;\n        const bits',
    '      for (const e of enemies) {\n        if (gone && gone.has(e)) continue;\n        const bits'],
  ['    for (const e of ctx.enemies) ctx.masks.set(e, enemyMask(g, occ, zoc, e));',
    '    for (const e of ctx.enemies) ctx.masks.set(e, enemyMask(g, occ, zoc, e));\n' +
    '    for (const e of ctx.phantoms || []) ctx.masks.set(e, enemyMask(g, occ, zoc, e));'],
  // 仮の敵は st.units にいないので、計算結果を使い回すキーを別にする
  ["    const key = EVAL ? key0 + ':' + guardOf(st, a, 'adjDef') + ':' + guardOf(st, a, 'adjRes') : key0;",
    "    const key = e.phantom ? e.uid + '@' + st.units.indexOf(a) + ':' + g.tIdx[ti] + ':' + d + ':' + auraOn(st, a) + ':' + guardOf(st, a, 'adjDef') + ':' + guardOf(st, a, 'adjRes')\n" +
    "      : EVAL ? key0 + ':' + guardOf(st, a, 'adjDef') + ':' + guardOf(st, a, 'adjRes') : key0;"],
  ['    const pending = (ctx.pending = new Set(C.alive(st, \'player\')));',
    '    ctx.phantoms = phantoms(st);\n    const pending = (ctx.pending = new Set(C.alive(st, \'player\')));'],
  // 待ち構え
  ['    ctx.aggr = 0.5 * (1 + st.turn / 12) * (stall >= 2 ? stall : 1);',
    '    ctx.aggr = 0.5 * (1 + st.turn / 12) * (stall >= 2 ? stall : 1); ctx.stall = stall;'],
  ['      let dmin = 1e9; for (const e of ctx.enemies) dmin = Math.min(dmin, ff(e.x, e.y));\n      c += ctx.aggr * Math.max(0, dmin - u.weapon.rmax);',
    '      let dmin = 1e9; for (const e of ctx.enemies) dmin = Math.min(dmin, ff(e.x, e.y));\n' +
    "      const hold = HOLD && (ctx.stall || 0) < 2 && ctx.enemies.some((e) => e.ai === 'charge' && ff(e.x, e.y) <= 2 * e.mov + e.weapon.rmax);\n" +
    '      if (!hold) c += ctx.aggr * Math.max(0, dmin - u.weapon.rmax);'],
  // ミス
  ['      const u = pick.u, a = refineChoice(ctx, pick), x0 = u.x, y0 = u.y;',
    '      const u = pick.u, a = noisy(ctx, pick, refineChoice(ctx, pick)), x0 = u.x, y0 = u.y;'],
  // 奥義: 候補に足す・実行する・号令の見積もりを盤面が変わるたびに捨てる
  ['    u.x = ox; u.y = oy;\n    return out;\n  }\n  function bestFor',
    '    out.push(...artCands(ctx, u, i, masks, pos));\n    u.x = ox; u.y = oy;\n    return out;\n  }\n  function bestFor'],
  ["      else if (a.kind === 'seize') st.seized = true;",
    "      else if (a.kind === 'seize') st.seized = true;\n" +
    "      else if (a.kind === 'art') { if (a.target !== u) a.target.acted = true; C.useArt(st, u, a.target); if (a.target !== u && a.target.team === 'player') pending.add(a.target); }\n" +
    "      else if (a.kind === 'combo') { C.useCombo(st, u, a.partner, a.target); pending.delete(a.partner); }\n" +
    "      else if (a.kind === 'tech') runTech(ctx, u, a, pending);"],
  ['      C.endAction(st, u, a.kind, moved);', "      C.endAction(st, u, a.kind === 'combo' || a.kind === 'tech' ? 'art' : a.kind, moved);"],
  ['    ctx.cache.clear(); ctx.masks.clear(); ctx.thr.clear();',
    '    ctx.cache.clear(); ctx.masks.clear(); ctx.thr.clear(); ctx.rally = null; ctx.danger = null;'],
  // 奥義の評価の本体(ほかの差分と文面が重ならないよう、最後に当てる)
  ['  function bestFor(ctx, u, refineAll) {', ART_CODE + '\n  function bestFor(ctx, u, refineAll) {'],
];
const PATCHES = [['module.exports = function makeAiB(S) {', HEADER], ...guardAi.PATCHES.slice(1), ...growthAi.PATCHES.slice(1), ...HUMAN];

/** 原本の ai_b.js に差分を当てたソースを返す(原本のハッシュ値と、差分の当たり方を確かめる) */
function patchedSource(file) {
  const raw = fs.readFileSync(file);
  const sha = crypto.createHash('sha256').update(raw).digest('hex');
  if (sha !== AI_B_SHA256) throw new Error(`ai_b_human: ${file} が AI-B の原本と違う(sha256 ${sha})`);
  const crlf = raw.toString('utf8').includes('\r\n');
  let out = raw.toString('utf8').replace(/\r\n/g, '\n');
  for (const [from, to] of PATCHES) {
    if (out.split(from).length !== 2) throw new Error(`ai_b_human: 差分を当てる場所が、ちょうど1か所ではない: ${from.slice(0, 50)}…`);
    out = out.replace(from, () => to);
  }
  return crlf ? out.replace(/\n/g, '\r\n') : out;
}

const cache = new Map();
function load(file) {
  if (!cache.has(file)) {
    const m = new Module(file + '#human', null);
    m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
    m._compile(patchedSource(file), file);
    cache.set(file, m.exports);
  }
  return cache.get(file);
}

const env = (k) => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : undefined);
const num = (v, e, d) => Number(v !== undefined ? v : env(e) !== undefined ? env(e) : d);
const flag = (v, e, d) => (v !== undefined ? !!v : env(e) !== undefined ? env(e) !== '0' : d);
/** opts と環境変数から設定を決める(省いたものは DEFAULTS) */
function settings(opts) {
  const o = opts || {};
  const s = {
    growth: num(o.growth, 'GINKA_AI_GROWTH', DEFAULTS.growth), mode: o.mode || env('GINKA_AI_GROWTH_MODE') || DEFAULTS.mode,
    eval: flag(o.eval, 'GINKA_AI_GUARD_EVAL', DEFAULTS.eval), first: flag(o.first, 'GINKA_AI_GUARD_FIRST', DEFAULTS.first),
    bonus: num(o.bonus, 'GINKA_AI_GUARD_BONUS', DEFAULTS.bonus), rein: num(o.rein, 'GINKA_AI_REIN', DEFAULTS.rein),
    hold: flag(o.hold, 'GINKA_AI_HOLD', DEFAULTS.hold), noise: num(o.noise, 'GINKA_AI_NOISE', DEFAULTS.noise),
    art: flag(o.art, 'GINKA_AI_ART', DEFAULTS.art), artCost: num(o.artCost, 'GINKA_AI_ART_COST', DEFAULTS.artCost),
  };
  for (const k of ['growth', 'bonus', 'rein', 'noise', 'artCost']) if (!Number.isFinite(s[k]) || s[k] < 0) throw new Error(`ai_b_human: ${k} は 0 以上の数値`);
  if (!['growth', 'killonly', 'yield'].includes(s.mode)) throw new Error('ai_b_human: mode は growth / killonly / yield');
  return s;
}

module.exports = function makeAiBHuman(S, opts) {
  const s = settings(opts);
  const ai = load(path.resolve((opts && opts.source) || DEFAULT_SOURCE))(S, s);
  const parts = [s.growth ? `育成${s.growth}${s.mode === 'yield' ? '' : ' ' + s.mode}` : '', s.eval ? '大盾eval' : '', s.first ? 'first' : '', s.bonus ? `bonus${s.bonus}` : '',
    s.rein ? `増援${s.rein}` : '', s.hold ? '待ち構え' : '', s.noise ? `ミス${s.noise}` : ''].filter(Boolean);
  return Object.assign({}, ai, { id: parts.length ? 'BH' : 'B', name: parts.length ? `AI-B 人間版(${parts.join('・')})` : ai.name, settings: s });
};
module.exports.patchedSource = patchedSource;
module.exports.settings = settings;
module.exports.DEFAULTS = DEFAULTS;
module.exports.PATCHES = PATCHES;
