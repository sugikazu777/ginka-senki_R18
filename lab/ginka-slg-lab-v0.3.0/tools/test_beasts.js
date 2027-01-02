// node tools/test_beasts.js — ブラウザ版と同じ設定で増援を含めて検査する。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
globalThis.window = globalThis;
const reduced = { matches: false };
globalThis.matchMedia = () => reduced;
for (const file of ['data', 'data_ext', 'engine.bundle', 'preset_v6', 'preset_v7', 'preset_v8', 'beasts']) {
  require('../js/' + file + '.js');
}
const { Config, core, beasts } = SRPG;
Config.apply(Config.preset('ginka_v8'));
const loaded = new Set();
const load = async src => {
  const file = path.resolve(__dirname, '..', src);
  assert.ok(fs.statSync(file).size > 1024, '未取得の画像 ' + src);
  loaded.add(src);
  const hd = /-(greta|odile|margit|sieglinde|elvira)\./.test(src);
  return { src, naturalWidth: (src.endsWith('.png') ? 1024 : 1792) * (hd ? 2 : 1) };
};
let drawn;
const ctx = { save() {}, translate() {}, restore() {}, drawImage(img, ...args) {
  drawn = img.src;
  if (args.length === 8) {
    const cols = drawn.endsWith('.png') ? 4 : 8;
    assert.equal(args[2], img.naturalWidth / cols);
    assert.equal(args[3], args[2]);
    assert.ok(args.every(Number.isFinite));
  }
} };
async function check() {
  assert.equal(SRPG.STAGES.length, 15);
  for (const [i, stage] of SRPG.STAGES.entries()) {
    await beasts.prepare(i + 1, stage, load);
    const st = core.createBattle(i, core.standardRoster(i), 42);
    const before = JSON.stringify(st);
    const extra = (stage.reinforce || []).flatMap(w => w.units.map(([id]) => ({ id, team: 'enemy', uid: id + '#99' })));
    for (const unit of [...st.units, ...extra]) {
      if (i < 6 || unit.team !== 'enemy') {
        assert.ok(!beasts.spec(unit));
        assert.equal(beasts.name(unit), unit.name);
        continue;
      }
      const spec = beasts.spec(unit);
      assert.ok(spec, '第' + (i + 1) + '話 ' + unit.id);
      assert.ok(loaded.has(beasts.face(unit)));
      if (unit.id === 'elvira') {
        assert.equal(i + 1, 15);
        assert.deepEqual(beasts.placement(unit, 93.6), { scale: 1.5, dx: 0, w: 258, h: 183 });
        assert.ok(Math.abs(beasts.placement(unit, 48).w - 258 * 48 / 93.6) < 1e-6);
      }
      if (unit.id === 'greta') {
        const p = beasts.placement(unit, 93.6);
        assert.equal(p.w, 100);
        assert.equal(p.dx, -28);
      }
      const kinds = ['idle', 'alert', 'threat', 'attack', 'hit'];
      for (const kind of kinds) {
        if (!spec[kind] && spec.frames) continue;
        if (kind !== 'idle') beasts.cue(unit, kind, false);
        beasts.draw(ctx, unit, performance.now() + 100, 0, 0, 1, false);
        assert.equal(path.parse(drawn).name, kind + '-' + unit.id);
      }
      beasts.draw(ctx, unit, performance.now() + 2000, 0, 0, 1, false);
      assert.equal(path.parse(drawn).name, 'idle-' + unit.id);
      reduced.matches = true;
      beasts.draw(ctx, unit, performance.now(), 0, 0, 1, false);
      assert.equal(path.parse(drawn).name, 'base-' + unit.id);
      reduced.matches = false;
    }
    assert.equal(JSON.stringify(st), before);
  }
  assert.equal(loaded.size, 82);
  console.log('OK 第1〜15話の切り替え、初期配置・増援、82素材、各モーションと静止画、戦闘データの保持');
}
check().catch(e => { console.error(e); process.exitCode = 1; });
