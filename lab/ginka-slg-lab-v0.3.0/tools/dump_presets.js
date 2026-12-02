// 内蔵プリセットを presets/*.json に書き出す(js/config.js を変えたら実行する): node tools/dump_presets.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
for (const f of ['data', 'config']) require(path.join(root, 'js', f + '.js'));
const K = globalThis.SRPG.Config;
fs.mkdirSync(path.join(root, 'presets'), { recursive: true });
for (const name of Object.keys(K.PRESETS)) {
  const v = K.validate(K.preset(name));
  if (!v.ok) throw new Error(name + ': ' + v.errors.join(' / '));
  // 読みやすさのため、数値だけの配列は1行にまとめる
  const text = JSON.stringify(v.cfg, null, 2).replace(/\[\s+([^\[\]{}]*?)\s+\]/g, (m, inner) => '[' + inner.replace(/\s*\n\s*/g, ' ') + ']');
  fs.writeFileSync(path.join(root, 'presets', name + '.json'), text + '\n');
  console.log('presets/' + name + '.json');
}
