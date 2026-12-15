// LAB の追加データ(lab/ginka-slg-lab-v0.3.0/js/data_ext.js)から、エンジンが読む src/engine/data/lab-ext.json を作る: node tools/lab/sync-ext.mjs
// 会話文(intro / outro / pre / death)は含めない(lab-base.json と同じ扱い)。tests/lab-15-stages.test.ts が中身の一致を確かめる。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, '../../../lab/ginka-slg-lab-v0.3.0/js/data_ext.js');
const out = path.resolve(here, '../../src/engine/data/lab-ext.json');

export function readLabExt(file = src) {
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
  const ext = JSON.parse(JSON.stringify(sandbox.SRPG.EXT));
  for (const b of Object.values(ext.BOSSES)) { delete b.pre; delete b.death; }
  for (const s of ext.STAGES) { delete s.intro; delete s.outro; }
  return { source: 'lab/ginka-slg-lab-v0.3.0/js/data_ext.js(tools/lab/sync-ext.mjs が書き出す。手で書き換えない)', note: '会話文(intro/outro/pre/death)は含めない', ...ext };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // 数・文字列だけの配列は1行にまとめる(地形の行や配置が読みやすいように)
  const text = JSON.stringify(readLabExt(), null, 2).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_, inner) => `[${inner.replace(/\s*\n\s*/g, ' ')}]`);
  fs.writeFileSync(out, text + '\n');
  console.log('wrote ' + path.relative(process.cwd(), out));
}
