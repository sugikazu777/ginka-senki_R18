// AI-B 育成版(検証専用。製品のビルドには含めない)。
//
// AI-B(SLG LAB v0.2.0-aiB の tools/ai/ai_b.js。原本は tools/lab/reference/lab-v0.2.0-aiB/ に複製)に、
// 「レベルの遅れている味方に経験値を回す」評価の項を足したもの。原本のファイルは書き換えない。
// 原本を読み込み、決まった場所へ差分を当ててから実行する(差分がそのままこのファイルに書いてある)。
//
// 足す項(攻撃と回復の点数へ)。growth は「育成の強さ」:
//   1. 撃破の加点
//        growth ×(倒せる確率 × 撃破の経験値 ÷ 100)×(味方の平均レベル − その味方のレベル。−3〜+3)
//        遅れている味方は加点、進んでいる味方は減点。回復は「回復の経験値」で同じ形。
//   2. とどめを譲る(mode = yield の時。既定)
//        (a) 自分が倒せる敵を、自分よりレベルの低い未行動の味方も倒せるなら、倒す手を減点する
//        (b) 自分が削れば、自分よりレベルの低い未行動の味方が倒せるようになるなら、削る手を加点する
//        加減点 = growth ×(その味方が撃破で得る経験値 ÷ 100)×(レベルの差。最大 3)
//        「倒せる」は、必殺なしのダメージ(追撃を含む)が相手の残り HP 以上、の意味。
//   複数人の手を組み立てる仕組みや、2手以上先の読みは入れていない(AI-B と同じ)。
//
// mode:
//   yield    … 既定。上の 1 と 2
//   killonly … 上の 1 だけ(とどめを譲る規則なし)
//   growth   … 旧版(2026-12-01 の初版)。撃破だけでなく、削りの経験値にも加点する。
//              遅れている味方が先に動いて削ってしまい、とどめを譲る動きが出ないことが分かったので、既定から外した。
//              以前の記録を再現するために残してある。
//   growth = 0 なら、どの mode でも何も足さないので、AI-B と完全に同じ動きになる(テストで確認している)。
//
// 使い方(LAB 形式の AI): require(このファイル)(S, { growth: 20 })
//   opts.growth を省くと、環境変数 GINKA_AI_GROWTH の値(無ければ 0)。
//   opts.mode を省くと、環境変数 GINKA_AI_GROWTH_MODE の値(無ければ yield)。
//   opts.source に ai_b.js の場所を渡すと、そのファイルを使う(ハッシュ値が原本と同じでなければ中止)。
//
// 注意: AI を変えると、難易度の数値が大きく変わる(通し攻略率で 10 ポイント以上)。AI が違う結果どうしは、同じ表で比べない。
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Module = require('module');

const AI_B_SHA256 = '19b2b7ee5acbf4ed15f921c01705c27639364d4c94d97432504370668ece0724';
const DEFAULT_SOURCE = path.join(__dirname, '../../lab/reference/lab-v0.2.0-aiB/tools/ai/ai_b.js');

// [探す文字列, 置き換える文字列]。どれも原本にちょうど1回だけ現れる(5か所)
const PATCHES = [
  ['module.exports = function makeAiB(S) {',
    'module.exports = function makeAiB(S, opts) {\n' +
    '  const GROWTH = Number((opts && opts.growth) || 0), MODE = (opts && opts.mode) || "yield", YIELD = MODE === "yield" ? GROWTH : 0;\n' +
    '  function yieldBonus(ctx, st, u, e, f) {\n' +
    '    const m = YIELD && ctx.reach && ctx.reach.get(e); if (!m) return 0;\n' +
    '    const dmgU = f.a.dmg * (f.a.double ? 2 : 1); let bonus = 0;\n' +
    '    for (const [v, dv] of m) {\n' +
    '      if (v === u || !v.alive || !ctx.pending || !ctx.pending.has(v)) continue;\n' +
    '      const gap = Math.min(3, u.lv - v.lv); if (gap <= 0) continue;\n' +
    '      const w = YIELD * (S.core.expFor(v, e, true, true, true) / 100) * gap;\n' +
    '      if (dmgU >= e.hp) { if (dv >= e.hp) bonus = Math.min(bonus, -w); }\n' +
    '      else if (dmgU > 0 && dv < e.hp && dv >= e.hp - dmgU) bonus = Math.max(bonus, w);\n' +
    '    }\n' +
    '    return bonus;\n' +
    '  }\n' +
    '  // 育成の項: 得られる経験値(レベル換算)× レベルの遅れ(味方の平均 − 自分。−3〜+3)\n' +
    '  function growthBonus(st, u, exp) {\n' +
    '    if (!GROWTH || !exp) return 0;\n' +
    "    const ps = S.core.alive(st, 'player'); let sum = 0; for (const p of ps) sum += p.lv;\n" +
    '    const lag = Math.max(-3, Math.min(3, sum / ps.length - u.lv));\n' +
    '    return GROWTH * (exp / 100) * lag;\n' +
    '  }'],
  ["out.push({ score: -predict(ctx, masks, new Map([[t, t.hp + amt]])) - pos + (amt / t.maxhp) * 12 + 1.5, i, kind: 'heal', target: t });",
    "out.push({ score: -predict(ctx, masks, new Map([[t, t.hp + amt]])) - pos + (amt / t.maxhp) * 12 + 1.5 + growthBonus(st, u, S.CFG.exp.heal), i, kind: 'heal', target: t });"],
  ['let sc = (r.dealt / e.maxhp) * 8 + r.pKill * kv + chip * kv * feas * feas * 0.8 - pos;',
    'let sc = (r.dealt / e.maxhp) * 8 + r.pKill * kv + chip * kv * feas * feas * 0.8 - pos;\n' +
    '        sc += growthBonus(st, u, r.pKill * C.expFor(u, e, true, true, true) + (MODE === "growth" ? r.pBoth * C.expFor(u, e, f.a.dmg > 0, false, true) : 0)) + yieldBonus(ctx, st, u, e, f);'],
  // 未行動の味方それぞれが、このターンに各敵へ与えられるダメージ(必殺なし)を控える(とどめを譲る判断に使う)
  ['    ctx.potential = new Map();', '    ctx.potential = new Map(); ctx.reach = new Map();'],
  ['        ctx.potential.set(e, (ctx.potential.get(e) || 0) + best);',
    '        ctx.potential.set(e, (ctx.potential.get(e) || 0) + best);\n        if (best > 0) { let m = ctx.reach.get(e); if (!m) ctx.reach.set(e, (m = new Map())); m.set(a, best); }'],
];

/** 原本の ai_b.js に差分を当てたソースを返す(原本のハッシュ値と、差分の当たり方を確かめる) */
function patchedSource(file) {
  const src = fs.readFileSync(file, 'utf8');
  const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  if (sha !== AI_B_SHA256) throw new Error(`ai_b_growth: ${file} が AI-B の原本と違う(sha256 ${sha})`);
  let out = src;
  for (const [from, to] of PATCHES) {
    if (out.split(from).length !== 2) throw new Error(`ai_b_growth: 差分を当てる場所が、ちょうど1か所ではない: ${from.slice(0, 40)}…`);
    out = out.replace(from, () => to);
  }
  return out;
}

const cache = new Map();
function load(file) {
  if (!cache.has(file)) {
    const m = new Module(file + '#growth', null);
    m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
    m._compile(patchedSource(file), file);
    cache.set(file, m.exports);
  }
  return cache.get(file);
}

module.exports = function makeAiBGrowth(S, opts) {
  const o = opts || {};
  const growth = Number(o.growth !== undefined ? o.growth : process.env.GINKA_AI_GROWTH || 0);
  if (!Number.isFinite(growth) || growth < 0) throw new Error('ai_b_growth: growth は 0 以上の数値');
  const mode = o.mode || process.env.GINKA_AI_GROWTH_MODE || 'yield';
  if (!['growth', 'killonly', 'yield'].includes(mode)) throw new Error('ai_b_growth: mode は growth / killonly / yield');
  const ai = load(path.resolve(o.source || DEFAULT_SOURCE))(S, { growth, mode });
  return Object.assign({}, ai, { id: growth ? 'BG' : 'B', name: growth ? `AI-B 育成版(${mode === 'yield' ? '' : mode + ' '}growth ${growth})` : ai.name, growth, mode });
};
module.exports.patchedSource = patchedSource;
module.exports.AI_B_SHA256 = AI_B_SHA256;
module.exports.DEFAULT_SOURCE = DEFAULT_SOURCE;
module.exports.PATCHES = PATCHES; // AI-B 人間版(ai_b_human.cjs)が組み合わせて使う
