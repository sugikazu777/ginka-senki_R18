// orig_fable プリセットが Fable版原本と同じ初期状態・戦闘計算になるかを確認する。
// 使い方: node tools/check_orig_parity.js <原本のフォルダ>   例: node tools/check_orig_parity.js ..
// 原本と LAB を別プロセスで読み込み、全6章の全ユニット(能力値・武器・位置)と、味方×敵の全組み合わせの戦闘予測を比べる。
const path = require('path');
const { execFileSync } = require('child_process');
if (process.argv[2] === '--dump') {
  const dir = process.argv[3], lab = process.argv[4] === 'lab';
  for (const f of lab ? ['data', 'config', 'core'] : ['data', 'core']) require(path.join(dir, 'js', f + '.js'));
  const S = globalThis.SRPG, C = S.core;
  if (lab) S.Config.apply(S.Config.preset('orig_fable'));
  const out = []; const roster = [];
  S.STAGES.forEach((stage, idx) => {
    if (lab) C.joinRoster(roster, idx); else for (const id of stage.join) roster.push(C.newRosterEntry(id));
    const st = C.createBattle(idx, roster, 1);
    const units = st.units.map((u) => [u.team, u.name, u.cls, u.lv, u.maxhp, u.pow, u.skl, u.spd, u.def, u.res, u.mov, u.x, u.y, u.weapon.name, u.weapon.mt, u.weapon.hit, u.weapon.crit, u.weapon.rmin, u.weapon.rmax, u.potions || 0, u.ai || '', !!u.armor, !!u.lord]);
    const fc = [];
    for (const p of C.alive(st, 'player')) for (const e of C.alive(st, 'enemy')) for (const [a, d] of [[p, e], [e, p]]) for (let r = a.weapon.rmin; r <= a.weapon.rmax; r++) {
      const f = C.forecast(st, a, d, d.x - r, d.y);
      fc.push([a.name, d.name, r, f.a.dmg, f.a.hit, f.a.crit, f.a.double, f.d ? [f.d.dmg, f.d.hit, f.d.crit, f.d.double] : null]);
    }
    out.push({ objective: stage.objective, turns: stage.turns || 0, reinforce: stage.reinforce, units, fc, text: C.objectiveText(st) });
  });
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}
const orig = path.resolve(process.argv[2] || '..'), lab = path.join(__dirname, '..');
const run = (dir, tag) => JSON.parse(execFileSync(process.execPath, [__filename, '--dump', dir, tag], { maxBuffer: 1 << 28 }).toString());
const A = run(orig, 'orig'), B = run(lab, 'lab');
let diff = 0, units = 0, fcs = 0;
A.forEach((a, i) => {
  const b = B[i];
  for (const k of ['objective', 'turns', 'reinforce', 'text']) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) { diff++; console.log(`第${i + 1}章 ${k} が違う`, a[k], b[k]); }
  const key = (u) => JSON.stringify(u), sa = a.units.map(key).sort(), sb = b.units.map(key).sort();
  units += sa.length;
  sa.forEach((u, k) => { if (u !== sb[k]) { diff++; console.log(`第${i + 1}章 ユニットが違う\n  原本 ${u}\n  LAB  ${sb[k]}`); } });
  if (sa.length !== sb.length) { diff++; console.log(`第${i + 1}章 ユニット数 ${sa.length} / ${sb.length}`); }
  const fa = a.fc.map(key).sort(), fb = b.fc.map(key).sort(); fcs += fa.length;
  fa.forEach((f, k) => { if (f !== fb[k]) { diff++; if (diff < 20) console.log(`第${i + 1}章 戦闘予測が違う\n  原本 ${f}\n  LAB  ${fb[k]}`); } });
});
console.log(diff ? `不一致 ${diff} 件` : `一致: 全${A.length}章・ユニット ${units} 体・戦闘予測 ${fcs} 通りが原本と同じ`);
process.exit(diff ? 1 : 0);
