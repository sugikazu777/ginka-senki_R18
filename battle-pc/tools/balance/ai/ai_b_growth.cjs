// AI-B 育成版(検証専用。製品のビルドには含めない)。
//
// AI-B(SLG LAB v0.2.0-aiB の tools/ai/ai_b.js。原本は tools/lab/reference/lab-v0.2.0-aiB/ に複製)に、
// 「レベルの遅れている味方に経験値を回す」評価の項を1つ足したもの。原本のファイルは書き換えない。
// 原本を読み込み、決まった3か所へ差分を当ててから実行する(差分がそのままこのファイルに書いてある)。
//
// 足す項(行動の点数へ):
//     growth × (その行動で得る経験値の期待値 ÷ 100) × (味方の平均レベル − その味方のレベル)
//   - 経験値はゲーム本体の式(core.expFor、設定の exp.heal)で求める。100 でレベルが1上がる。
//   - レベルの遅れは −3〜+3 に丸める。遅れている味方は加点、進んでいる味方は減点になる
//     (進んでいる味方がとどめを取りにくくなり、遅れている味方へ回りやすくなる)。
//   - 攻撃: 倒せる確率 × 撃破の経験値 + 双方が生き残る確率 × 命中(または外れ)の経験値。回復: 回復の経験値。
//   - growth = 0 なら何も足さないので、AI-B と完全に同じ動きになる(テストで確認している)。
//
// 使い方(LAB 形式の AI): require(このファイル)(S, { growth: 20 })
//   opts.growth を省くと、環境変数 GINKA_AI_GROWTH の値(無ければ 0)。
//   opts.source に ai_b.js の場所を渡すと、そのファイルを使う(ハッシュ値が原本と同じでなければ中止)。
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Module = require('module');

const AI_B_SHA256 = '19b2b7ee5acbf4ed15f921c01705c27639364d4c94d97432504370668ece0724';
const DEFAULT_SOURCE = path.join(__dirname, '../../lab/reference/lab-v0.2.0-aiB/tools/ai/ai_b.js');

// [探す文字列, 置き換える文字列]。どれも原本にちょうど1回だけ現れる
const PATCHES = [
  ['module.exports = function makeAiB(S) {',
    'module.exports = function makeAiB(S, opts) {\n' +
    '  const GROWTH = Number((opts && opts.growth) || 0);\n' +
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
    '        sc += growthBonus(st, u, r.pKill * C.expFor(u, e, true, true, true) + r.pBoth * C.expFor(u, e, f.a.dmg > 0, false, true));'],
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
  const ai = load(path.resolve(o.source || DEFAULT_SOURCE))(S, { growth });
  return Object.assign({}, ai, { id: growth ? 'BG' : 'B', name: growth ? `AI-B 育成版(growth ${growth})` : ai.name, growth });
};
module.exports.patchedSource = patchedSource;
module.exports.AI_B_SHA256 = AI_B_SHA256;
module.exports.DEFAULT_SOURCE = DEFAULT_SOURCE;
