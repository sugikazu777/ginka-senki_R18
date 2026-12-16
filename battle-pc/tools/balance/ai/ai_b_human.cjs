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
const DEFAULTS = { growth: 20, mode: 'yield', eval: true, first: true, bonus: 0, rein: 0.5, hold: true, noise: 3 };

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
  };
  for (const k of ['growth', 'bonus', 'rein', 'noise']) if (!Number.isFinite(s[k]) || s[k] < 0) throw new Error(`ai_b_human: ${k} は 0 以上の数値`);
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
