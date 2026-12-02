// v6 の設定を、LAB v5-B の設定から決まった手順で作る: node tools/build_v6.js
//   入力: ../../battle-pc/src/engine/data/lab/ginka_patch_v5_challenge.json(LAB v5-B。原本と同じバイト列。書き換えない)
//   出力: configs/ginka_patch_v6.json(設定の正本) と js/preset_v6.js(画面とツールが読むプリセット)
//
// v5-B からの変更は、次の4つだけ(敵の種類・数・配置、経験値、そのほかのルールは変えない):
//   1. 武器の威力を攻撃力に統合する(rules.weaponMight = 'milestone')
//        - 味方: 1段階目の武器の威力を攻撃力の初期値に足し、2・3段階目との差を「話の節目の加算」(powBonus)にする
//        - 敵の兵種: 1段階目の武器の威力を攻撃力の初期値に足し、2段階目との差を第3話からの加算にする
//        - ボス: 武器の威力を攻撃力に足す
//        - 武器の命中・必殺・射程・攻撃の種類は、話数で切り替わる「攻撃の型」としてそのまま残す
//   2. ミーナ「狙撃」: 自分から攻撃した時、必殺 +15(命中 +15 から変更。味方必中のルールでは命中 +15 に効果が無かった)
//   3. ローザ「見切り」: 敵から攻撃された時、敵の命中 −15(必殺率 +15 から変更)
//   4. キャラクター名: セリア(celia)→ ローザ(rosa)
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const S = require('../js/data.js'); // 敵の武器表(威力)を読むため

const src = path.join(root, '..', '..', 'battle-pc', 'src', 'engine', 'data', 'lab', 'ginka_patch_v5_challenge.json');
const srcText = fs.readFileSync(src, 'utf8');
const sha = require('crypto').createHash('sha256').update(fs.readFileSync(src)).digest('hex');

// 4. 名前の読み替え(キーの順番は保つ)
const rename = (v) => {
  if (typeof v === 'string') return v.replace(/(?<![A-Za-z])celia(?![A-Za-z])/g, 'rosa').replace(/セリア/g, 'ローザ');
  if (Array.isArray(v)) return v.map(rename);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [rename(k), rename(x)]));
  return v;
};
const cfg = rename(JSON.parse(srcText));

// 1. 武器の威力を攻撃力に統合する
cfg.rules.weaponMight = 'milestone';
for (const c of Object.values(cfg.chars)) {
  const mt = c.weapons.map((w) => w.mt);
  c.base[1] += mt[0];
  c.powBonus = mt.map((m) => m - mt[0]);
  c.weapons.forEach((w) => { w.mt = 0; });
}
for (const c of Object.values(cfg.enemyClasses)) {
  const mt = c.weapons.map((k) => S.WEAPONS[k].mt);
  c.base[1] += mt[0];
  c.powBonus = [0, mt[1] - mt[0]];
}
for (const b of Object.values(cfg.bosses)) b.stats[1] += S.WEAPONS[b.weapon].mt;

// 2. 3. 固有スキル
cfg.chars.mina.passive = { id: 'snipeCrit', name: '狙撃', value: 15 };
cfg.chars.rosa.passive = { id: 'evade', name: '見切り', value: 15 };

cfg.preset = 'custom';
cfg.label = '銀花戦記 v6｜武器の統合・固有スキルの変更(難易度は v5-B と同じ)';
cfg.basedOn = 'ginka_patch_v5_challenge';
cfg.derivedFrom = { file: 'ginka_patch_v5_challenge.json', sha256: sha, by: 'tools/build_v6.js' };

fs.mkdirSync(path.join(root, 'configs'), { recursive: true });
const json = JSON.stringify(cfg, null, 2) + '\n';
fs.writeFileSync(path.join(root, 'configs', 'ginka_patch_v6.json'), json);
const js = `// v6 の設定(プリセット ginka_v6)。tools/build_v6.js が作る。手で書き換えない(正本は configs/ginka_patch_v6.json)。
(function (G) {
  G.SRPG.Config.registerPreset('ginka_v6', 'ginka_v6 — 武器の統合・固有スキルの変更(現行)', ${JSON.stringify(cfg)}, true);
})(typeof globalThis !== 'undefined' ? globalThis : window);
`;
fs.writeFileSync(path.join(root, 'js', 'preset_v6.js'), js);
console.log('wrote configs/ginka_patch_v6.json and js/preset_v6.js (from v5-B sha256 ' + sha.slice(0, 12) + ')');
