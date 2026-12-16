// SLG LAB の画面用に、共通戦闘エンジンを1つのファイルへまとめる(npm run lab:bundle)。
// 出力: lab/ginka-slg-lab-v0.3.0/js/engine.bundle.js(手で書き換えない。エンジンを変えたら作り直す)。
// tests/lab-engine-bundle.test.ts が、出力がいまのエンジンから作ったものと同じであることを確かめる。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
export const OUT = path.resolve(here, '../../../../lab/ginka-slg-lab-v0.3.0/js/engine.bundle.js');
const BANNER = '// 共通戦闘エンジン(battle-pc/src/engine)を SLG LAB の画面用にまとめたもの。battle-pc で npm run lab:bundle が作る。手で書き換えない。\n';

export async function bundle() {
  const res = await build({
    configFile: false, logLevel: 'warn', root: path.resolve(here, '../../..'),
    build: {
      write: false, minify: false, target: 'es2019', sourcemap: false,
      lib: { entry: path.join(here, 'lab-engine.ts'), formats: ['iife'], name: 'GinkaLabEngine', fileName: () => 'engine.bundle.js' },
    },
  });
  const out = (Array.isArray(res) ? res[0] : res).output.find((o) => o.type === 'chunk');
  return BANNER + out.code.replace(/\r\n/g, '\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const code = await bundle();
  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') : '';
    if (cur !== code) { console.error(`${path.relative(process.cwd(), OUT)} がいまのエンジンと違います。npm run lab:bundle で作り直してください`); process.exit(1); }
    console.log('engine.bundle.js は最新です');
  } else {
    fs.writeFileSync(OUT, code);
    console.log(`wrote ${path.relative(process.cwd(), OUT)}(${(code.length / 1024).toFixed(0)} KB)`);
  }
}
