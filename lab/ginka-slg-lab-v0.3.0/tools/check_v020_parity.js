// v0.2.0 までの設定が、v0.3.0 でも同じ結果になることを確かめる: node tools/check_v020_parity.js [v0.2.0 のフォルダ] [試行数]
//   既定の v0.2.0: ../../battle-pc/tools/lab/reference/lab-v0.2.0(リポジトリにある原本の複製。書き換えない)
// v0.2.0 と v0.3.0 の tools/sim.js を同じ設定・同じシードで動かし、trials.csv と chars.csv を1バイトずつ比べる。
// v0.3.0 で足したルール(weaponMight)と固有スキルは、指定の無い設定では働かないので、結果は変わらないはず。
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const here = path.join(__dirname, '..');
const ref = path.resolve(process.argv[2] || path.join(here, '..', '..', 'battle-pc', 'tools', 'lab', 'reference', 'lab-v0.2.0'));
const n = String(Number(process.argv[3] || 20));
const cfg = (f) => path.join(ref, 'configs', f);
const cases = [
  ['preset orig_fable', ['--preset', 'orig_fable', '--seed', '5']],
  ['preset ginka_base', ['--preset', 'ginka_base', '--seed', '11']],
  ['preset ginka_patch_v1', ['--preset', 'ginka_patch_v1', '--seed', '17']],
  ['ginka_patch_v3_fable_020.json', ['--config', cfg('ginka_patch_v3_fable_020.json'), '--seed', '307']],
  ['ginka_patch_v5_challenge.json', ['--config', cfg('ginka_patch_v5_challenge.json'), '--seed', '619']],
  ['ginka_patch_v5_challenge.json 第4話だけ', ['--config', cfg('ginka_patch_v5_challenge.json'), '--stage', '4', '--seed', '3']],
];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-v020-parity-'));
let bad = 0;
cases.forEach(([name, args], i) => {
  const out = (tag) => path.join(tmp, tag + i);
  execFileSync(process.execPath, [path.join(ref, 'tools', 'sim.js'), ...args, '--n', n, '--out', out('old')], { stdio: 'pipe', maxBuffer: 1 << 28 });
  execFileSync(process.execPath, [path.join(here, 'tools', 'sim.js'), ...args, '--ai', 'A', '--n', n, '--out', out('new')], { stdio: 'pipe', maxBuffer: 1 << 28 });
  const same = ['trials.csv', 'chars.csv'].every((f) => fs.readFileSync(path.join(out('old'), f)).equals(fs.readFileSync(path.join(out('new'), f))));
  if (!same) bad++;
  console.log(`  ${same ? '一致' : '不一致'}  ${name}(${n} 試行)`);
});
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `不一致 ${bad} 件` : `一致: ${cases.length} 条件すべてで、v0.2.0 と同じ結果`);
process.exit(bad ? 1 : 0);
