// v7 の設定を、v6 の設定から決まった手順で作る: node tools/build_v7.js
//   入力: configs/ginka_patch_v6.json(v6 の設定の正本。書き換えない)
//   出力: configs/ginka_patch_v7.json(設定の正本) と js/preset_v7.js(画面とツールが読むプリセット)
//
// v6 からの変更は2つ。
//
// 1. (2026-12-02 に制作者が採用)
//   リリア・ミーナの低いレベルの能力値を、表(levelStats)で決める。
//   固定成長の式では、リリアの Lv2、ミーナの Lv2・Lv4 のレベルアップで、何も上がらなかった。
//   最初のレベルアップをきちんと見せるため、次のレベルで上がるはずだった能力の一部を前倒しする。
//   Lv5 の能力値は式どおりなので、Lv5 から先は v6 と同じ。
//
//   リリア  Lv1 24 11 7 8 8 3 / Lv2 25 11 8 8 8 3(HP・技 +1)/ Lv3 25 12 8 9 8 3(力・速 +1)/ Lv4 26 12 8 9 9 3(HP・守 +1)/ Lv5 27 13 9 10 9 4
//   ミーナ  Lv1 19 11 8 7 4 2 / Lv2 20 11 8 8 4 2(HP・速 +1)/ Lv3 20 12 9 8 4 2(力・技 +1)/ Lv4 21 12 9 9 4 2(HP・速 +1)/ Lv5 21 13 10 9 5 3
//   (並びは HP・攻撃・技・速さ・防御・魔防。攻撃には、1段階目の武器の威力を含む)
//
// 2. (2026-12-16 に制作者が採用。仕様書の決定 SLG-20261216-001)
//   フィオナが魔法で倒されやすかったので、魔法への守りを上げ、大盾で周りの味方も守れるようにする。
//   魔防: 初期値 1 → 4、成長率 20 → 30%
//   大盾: 物理は今までどおり 30%、魔法は 80% の確率で受けるダメージを 50% 軽減(magicChance)
//         上下左右に隣接する味方は、物理を受ける時に守備 +3(adjDef)、魔法を受ける時に魔防 +3(adjRes)。フィオナ本人には付かない
//   検証: AI-B・シード11・各100試行(v8・全15話)で通し攻略率 57% → 63%、章別のフィオナ撤退率 20% → 8%
//         (ginka-balance-data の experiments/shield1〜shield3。採用したのは shield3 の guard-r4)
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const src = path.join(root, 'configs', 'ginka_patch_v6.json');
const sha = require('crypto').createHash('sha256').update(fs.readFileSync(src)).digest('hex');
const cfg = JSON.parse(fs.readFileSync(src, 'utf8'));

cfg.chars.lilia.levelStats = { 2: [25, 11, 8, 8, 8, 3], 3: [25, 12, 8, 9, 8, 3], 4: [26, 12, 8, 9, 9, 3], 5: [27, 13, 9, 10, 9, 4] };
cfg.chars.mina.levelStats = { 2: [20, 11, 8, 8, 4, 2], 3: [20, 12, 9, 8, 4, 2], 4: [21, 12, 9, 9, 4, 2], 5: [21, 13, 10, 9, 5, 3] };

const fiona = cfg.chars.fiona;
if (fiona.base[5] !== 1 || fiona.grow[5] !== 20 || fiona.passive.id !== 'shield' || fiona.passive.chance !== 30) throw new Error('v6 のフィオナが想定と違う');
fiona.base[5] = 4;
fiona.grow[5] = 30;
Object.assign(fiona.passive, { magicChance: 80, adjDef: 3, adjRes: 3 });

cfg.label = '銀花戦記 v7｜v6 + 最初のレベルアップの見直し(リリア・ミーナ)・フィオナの魔法への守り';
cfg.basedOn = 'ginka_patch_v6';
cfg.derivedFrom = { file: 'ginka_patch_v6.json', sha256: sha, by: 'tools/build_v7.js' };

const json = JSON.stringify(cfg, null, 2) + '\n';
fs.writeFileSync(path.join(root, 'configs', 'ginka_patch_v7.json'), json);
const js = `// v7 の設定(プリセット ginka_v7)。tools/build_v7.js が作る。手で書き換えない(正本は configs/ginka_patch_v7.json)。
(function (G) {
  G.SRPG.Config.registerPreset('ginka_v7', 'ginka_v7 — v6 + 最初のレベルアップの見直し・フィオナの大盾(6話)', ${JSON.stringify(cfg)});
})(typeof globalThis !== 'undefined' ? globalThis : window);
`;
fs.writeFileSync(path.join(root, 'js', 'preset_v7.js'), js);
console.log('wrote configs/ginka_patch_v7.json and js/preset_v7.js (from v6 sha256 ' + sha.slice(0, 12) + ')');
