// v8 の設定を、v7 の設定と追加の話(js/data_ext.js)から決まった手順で作る: node tools/build_v8.js
//   入力: configs/ginka_patch_v7.json(v7 の設定の正本。書き換えない)と js/data_ext.js(第7話〜第15話の地形・配置・追加の敵)
//   出力: configs/ginka_patch_v8.json(設定の正本) と js/preset_v8.js(画面とツールが読むプリセット)
//
// v7 からの変更(第1話〜第6話の配置・敵は v7 のまま):
//   1. 第7話〜第15話を足して全15話にする。地形・初期位置・敵配置・増援・勝利条件・標準レベルは data_ext.js のまま
//      (初期位置は加入順 lilia・mina・eris・fiona・serena・rosa に割り当てる)
//   2. 最大レベルを 20 → 30。第6話の終わりで Lv10〜12 なので、20 のままだと終盤で成長が止まる
//   3. 追加の敵兵種・ボスを、v6 と同じ手順で「武器の威力を攻撃力に統合」した値にする
//        兵種: 1段階目の武器の威力を攻撃力の初期値に足し、2段階目との差を第3話からの加算(powBonus)にする
//        ボス: 武器の威力を攻撃力に足す
//   4. 傷薬: 追加の話のうち、防衛戦(第9話・第14話)と最終話(第15話)だけ1人1個
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
for (const f of ['data', 'data_ext']) require(path.join(root, 'js', f + '.js'));
const S = globalThis.SRPG, EXT = S.EXT;
const W = Object.assign({}, S.WEAPONS, EXT.WEAPONS);

const src = path.join(root, 'configs', 'ginka_patch_v7.json');
const sha = require('crypto').createHash('sha256').update(fs.readFileSync(src)).digest('hex');
const cfg = JSON.parse(fs.readFileSync(src, 'utf8'));
const clone = (o) => JSON.parse(JSON.stringify(o));

// 1. 第7話〜第15話
const ORDER = ['lilia', 'mina', 'eris', 'fiona', 'serena', 'rosa'];
if (JSON.stringify(cfg.order) !== JSON.stringify(ORDER)) throw new Error('v7 の加入順が想定と違う: ' + cfg.order.join(','));
for (const s of EXT.STAGES) {
  const o = { objective: s.objective, players: {}, enemies: clone(s.enemies), reinforce: clone(s.reinforce), stdLv: s.stdLv };
  ORDER.forEach((id, k) => { o.players[id] = s.players[k].slice(); });
  if (s.turns) o.turns = s.turns;
  cfg.stages.push(o);
}

// 2. 最大レベル
cfg.exp.maxLv = 30;

// 3. 追加の敵(武器の威力を攻撃力に統合)
for (const [id, c] of Object.entries(EXT.ENEMY_CLASSES)) {
  const mt = c.weapons.map((k) => W[k].mt);
  const base = c.base.slice(); base[1] += mt[0];
  cfg.enemyClasses[id] = { base, grow: c.grow.slice(), mov: c.mov, weapons: c.weapons.slice(), powBonus: [0, mt[1] - mt[0]] };
}
for (const [id, b] of Object.entries(EXT.BOSSES)) {
  const stats = b.stats.slice(); stats[1] += W[b.weapon].mt;
  cfg.bosses[id] = { lv: b.lv, stats, mov: b.mov, weapon: b.weapon };
}

// 4. 傷薬(第1話〜第6話は v7 のまま)
cfg.rules.potionCount = cfg.rules.potionCount.concat([0, 0, 1, 0, 0, 0, 0, 1, 1]);

// 5. 玉座の地形効果は残し、制圧戦は敵将撃破で勝利とする。
for (const stage of cfg.stages) {
  if (stage.objective === 'seize') stage.objective = 'boss';
}

cfg.preset = 'custom';
cfg.label = '銀花戦記 v8｜v7 + 第7話〜第15話(全15話・最大Lv30)';
cfg.title = '銀花戦記 第一部・第二部';
cfg.basedOn = 'ginka_patch_v7';
cfg.derivedFrom = { file: 'ginka_patch_v7.json', sha256: sha, by: 'tools/build_v8.js' };

const json = JSON.stringify(cfg, null, 2) + '\n';
fs.writeFileSync(path.join(root, 'configs', 'ginka_patch_v8.json'), json);
const js = `// v8 の設定(プリセット ginka_v8)。tools/build_v8.js が作る。手で書き換えない(正本は configs/ginka_patch_v8.json)。
(function (G) {
  G.SRPG.Config.registerPreset('ginka_v8', 'ginka_v8 — v7 + 第7話〜第15話(全15話・現行)', ${JSON.stringify(cfg)}, true);
})(typeof globalThis !== 'undefined' ? globalThis : window);
`;
fs.writeFileSync(path.join(root, 'js', 'preset_v8.js'), js);
console.log('wrote configs/ginka_patch_v8.json and js/preset_v8.js (from v7 sha256 ' + sha.slice(0, 12) + ')');
