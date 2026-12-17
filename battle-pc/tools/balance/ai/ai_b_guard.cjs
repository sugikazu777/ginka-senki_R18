// AI-B 大盾版(検証専用。製品のビルドには含めない)。
//
// AI-B(tools/lab/reference/lab-v0.2.0-aiB/tools/ai/ai_b.js)に、大盾の「隣接する味方の守備・魔防」を
// 正しく見積もり、使いに行く手を足したもの。原本のファイルは書き換えない(ai_b_growth.cjs と同じ方式で差分を当てる)。
//
// 原本の AI-B で分かったこと(2026-12-17):
//   - 敵フェイズの予測は共通エンジンの forecast を使うので、隣接の守りも計算には入る。ただし、計算結果の保存(strikeInfo の
//     キャッシュ)のキーに「守りの値」が入っていないので、同じターンの中でフィオナや味方が動いても、最初に計算した値が使い回される。
//     このため「フィオナの隣に入ると軽くなる」「フィオナが離れると隣の味方が守りを失う」が、評価にほとんど反映されない。
//   - 大盾の発動率は、魔法への発動率(magicChance)を見ずに、いつも chance で見積もっている。
//
// 足すもの(opts で切り替える):
//   eval  … 既定 ON。上の2つを直す(キャッシュのキーに守りの値を足す / 魔法には magicChance を使う)
//   first … 既定 ON。大盾(adjDef / adjRes を設定したもの)を持つ味方を、そのターンの最初に動かす。
//           ほかの味方は、フィオナの行き先が決まってから隣に入れる(後でフィオナが離れて守りを失う、が起きない)
//   bonus … 既定 0。大盾を持つ味方の隣のマスに、位置の評価で加点する(posCost から引く。前進の重みは 0.5〜/マス)
//   eval=false, first=false, bonus=0 なら、AI-B と完全に同じ動きになる(テストで確認している)。
//
// 使い方(LAB 形式の AI): require(このファイル)(S, { eval, first, bonus })
//   省いた値は環境変数から: GINKA_AI_GUARD_EVAL(0 で OFF)/ GINKA_AI_GUARD_FIRST(0 で OFF)/ GINKA_AI_GUARD_BONUS(数値)。
//   opts.source に ai_b.js の場所を渡すと、そのファイルを使う(ハッシュ値が原本と同じでなければ中止)。
//
// 注意: AI を変えると、難易度の数値が大きく変わる。AI が違う結果どうしは、同じ表で比べない。
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Module = require('module');

const AI_B_SHA256 = '19b2b7ee5acbf4ed15f921c01705c27639364d4c94d97432504370668ece0724';
const DEFAULT_SOURCE = path.join(__dirname, '../../lab/reference/lab-v0.2.0-aiB/tools/ai/ai_b.js');

// [探す文字列, 置き換える文字列]。どれも原本にちょうど1回だけ現れる(7か所)
const PATCHES = [
  ['module.exports = function makeAiB(S) {',
    'module.exports = function makeAiB(S, opts) {\n' +
    '  const GO = opts || {}, EVAL = !!GO.eval, FIRST = !!GO.first, BONUS = Number(GO.bonus || 0);\n' +
    '  // 大盾の守りを持つ味方か(共通エンジンの guard と同じ条件)\n' +
    "  const isGuard = (g) => !!(g.passive && g.passive.id === 'shield' && (g.passive.adjDef || g.passive.adjRes));\n" +
    '  // u が今の位置で受けている大盾の守り(共通エンジンの guard と同じ規則。本人には付かない。複数いても大きい方だけ)\n' +
    '  function guardOf(st, u, key) {\n' +
    '    let best = 0;\n' +
    '    for (const g of st.units) { if (g === u || !g.alive || g.team !== u.team || !isGuard(g)) continue; const v = g.passive[key] || 0; if (v && Math.abs(u.x - g.x) + Math.abs(u.y - g.y) === 1) best = Math.max(best, v); }\n' +
    '    return best;\n' +
    '  }'],
  ['  function strikeOutcomes(s, target) {', '  function strikeOutcomes(s, target, magic) {'],
  ['const q = sh.chance / 100;', 'const q = (EVAL && magic && sh.magicChance !== undefined ? sh.magicChance : sh.chance) / 100;'],
  ['    const key = ((((st.units.indexOf(e) * 8 + st.units.indexOf(a)) * 16 + g.tIdx[ti]) * 8 + d) * 2) + auraOn(st, a);',
    '    const key0 = ((((st.units.indexOf(e) * 8 + st.units.indexOf(a)) * 16 + g.tIdx[ti]) * 8 + d) * 2) + auraOn(st, a);\n' +
    "    const key = EVAL ? key0 + ':' + guardOf(st, a, 'adjDef') + ':' + guardOf(st, a, 'adjRes') : key0;"],
  ['      const out = strikeOutcomes(f.a, a);', '      const out = strikeOutcomes(f.a, a, e.weapon.magic);'],
  ['      const outs = strikeOutcomes(s, mine ? e : u), next = [];', '      const outs = strikeOutcomes(s, mine ? e : u, (mine ? u : e).weapon.magic), next = [];'],
  ['    // 回復地形\n',
    '    // 大盾を持つ味方の隣\n' +
    '    if (BONUS && !isGuard(u)) for (const h of C.alive(st, \'player\')) if (h !== u && isGuard(h) && C.dist(u.x, u.y, h.x, h.y) === 1) { c -= BONUS; break; }\n' +
    '    // 回復地形\n'],
  ['      for (const u of pending) { if (!u.alive) continue; const b = bestFor(ctx, u, false); if (!pick || b.gain > pick.gain) pick = b; }',
    '      const gu = FIRST ? [...pending].find((p) => p.alive && isGuard(p)) : null;\n' +
    '      if (gu) pick = bestFor(ctx, gu, false);\n' +
    '      else for (const u of pending) { if (!u.alive) continue; const b = bestFor(ctx, u, false); if (!pick || b.gain > pick.gain) pick = b; }'],
];

/** 原本の ai_b.js に差分を当てたソースを返す(原本のハッシュ値と、差分の当たり方を確かめる) */
function patchedSource(file) {
  const raw = fs.readFileSync(file);
  const sha = crypto.createHash('sha256').update(raw).digest('hex');
  if (sha !== AI_B_SHA256) throw new Error(`ai_b_guard: ${file} が AI-B の原本と違う(sha256 ${sha})`);
  const crlf = raw.toString('utf8').includes('\r\n');
  let out = raw.toString('utf8').replace(/\r\n/g, '\n');
  for (const [from, to] of PATCHES) {
    if (out.split(from).length !== 2) throw new Error(`ai_b_guard: 差分を当てる場所が、ちょうど1か所ではない: ${from.slice(0, 40)}…`);
    out = out.replace(from, () => to);
  }
  return crlf ? out.replace(/\n/g, '\r\n') : out;
}

const cache = new Map();
function load(file) {
  if (!cache.has(file)) {
    const m = new Module(file + '#guard', null);
    m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
    m._compile(patchedSource(file), file);
    cache.set(file, m.exports);
  }
  return cache.get(file);
}

const flag = (v, env, d) => (v !== undefined ? !!v : env !== undefined && env !== '' ? env !== '0' : d);
module.exports = function makeAiBGuard(S, opts) {
  const o = opts || {};
  const ev = flag(o.eval, process.env.GINKA_AI_GUARD_EVAL, true);
  const first = flag(o.first, process.env.GINKA_AI_GUARD_FIRST, true);
  const bonus = Number(o.bonus !== undefined ? o.bonus : process.env.GINKA_AI_GUARD_BONUS || 0);
  if (!Number.isFinite(bonus) || bonus < 0) throw new Error('ai_b_guard: bonus は 0 以上の数値');
  const ai = load(path.resolve(o.source || DEFAULT_SOURCE))(S, { eval: ev, first, bonus });
  const on = ev || first || bonus;
  const parts = [ev ? 'eval' : '', first ? 'first' : '', bonus ? `bonus ${bonus}` : ''].filter(Boolean).join('+');
  return Object.assign({}, ai, { id: on ? 'BD' : 'B', name: on ? `AI-B 大盾版(${parts})` : ai.name, eval: ev, first, bonus });
};
module.exports.patchedSource = patchedSource;
module.exports.AI_B_SHA256 = AI_B_SHA256;
module.exports.DEFAULT_SOURCE = DEFAULT_SOURCE;
module.exports.PATCHES = PATCHES; // AI-B 人間版(ai_b_human.cjs)が組み合わせて使う
