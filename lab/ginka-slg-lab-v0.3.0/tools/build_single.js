// 画像・CSS・スクリプトをすべて埋め込んだ単一HTMLを作る: node tools/build_single.js
// 出力: dist/ginka-slg-lab.html(このファイル1つを開くだけで遊べる。通信なし)
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const b64 = (p) => fs.readFileSync(path.join(root, p)).toString('base64');

// 追加マップは tiles と objects を使う。
const assets = {};
for (const dir of ['bg', 'maps', 'portraits', 'units', 'tiles', 'objects', 'beasts']) {
  for (const f of fs.readdirSync(path.join(root, 'assets', dir))) if (/\.(webp|png)$/.test(f)) assets[`${dir}/${path.parse(f).name}`] = b64(`assets/${dir}/${f}`);
}

let html = read('index.html');
let css = read('css/style.css').replace('url(../assets/bg/title.webp)', `url(data:image/webp;base64,${assets['bg/title']})`);
if (/url\(\.\.\/assets/.test(css)) throw new Error('CSS に未対応の画像参照があります');
html = html.replace('<link rel="stylesheet" href="css/style.css">', () => `<style>\n${css}\n</style>`);

// 埋め込んだ画像を blob URL にして返す関数。無いものは元のパスのまま(読み込み失敗として扱われる)
const shim = `window.__ASSET_B64 = ${JSON.stringify(assets)};
window.__A = (function () {
  const cache = {};
  return function (key) {
    if (cache[key]) return cache[key];
    const b = window.__ASSET_B64[key]; if (!b) return 'assets/' + key + '.webp';
    const bin = atob(b), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return (cache[key] = URL.createObjectURL(new Blob([u8], { type: b.startsWith('iVBOR') ? 'image/png' : 'image/webp' })));
  };
})();`;

let count = 0;
const scripts = [...html.matchAll(/<script src="js\/([\w.]+)\.js"><\/script>/g)].map(([, n]) => {
  let js = read(`js/${n}.js`);
  // `assets/<dir>/${式}.webp` → `${__A('<dir>/' + (式))}`
  js = js.replace(/assets\/(\w+)\/\$\{([^}]+)\}\.webp/g, (m, dir, expr) => { count++; return '${__A(\'' + dir + '/\' + (' + expr + '))}'; });
  if (n !== 'beasts' && /assets\/\w+\//.test(js.replace(/\/\/.*$/gm, ''))) throw new Error(`js/${n}.js に未対応の画像参照があります`);
  if (js.includes('</script')) throw new Error(`js/${n}.js に </script が含まれています`);
  return `<script>\n${js}\n</script>`;
});
const tags = /<script src="js\/data\.js"><\/script>[\s\S]*<script src="js\/ui\.js"><\/script>/;
if (!tags.test(html)) throw new Error('index.html の script タグが見つかりません');
html = html.replace(tags, () => `<script>\n${shim}\n</script>\n${scripts.join('\n')}`);
html = html.replace('<title>銀花戦記 SLG LAB</title>', '<title>銀花戦記 SLG LAB(単一ファイル版)</title>');

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', 'ginka-slg-lab.html');
fs.writeFileSync(out, html);
console.log(`${out}  ${(fs.statSync(out).size / 1048576).toFixed(1)} MB  画像 ${Object.keys(assets).length} 枚  参照の書き換え ${count} か所`);
