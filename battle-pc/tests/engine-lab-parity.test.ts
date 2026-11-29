/**
 * 共通エンジン(src/engine)が SLG LAB v0.2.0 の戦闘挙動を再現していることの検査。
 * 原本(tools/lab/reference/lab-v0.2.0)と移植の両方を同じ手順で動かし、ログ・盤面・乱数の進み方・集計を突き合わせる。
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CONFIG_FILES, ENGINE_DATA_DIR, REF_DIR, dataDump, firstDiff, loadPort, loadReference, playCampaign, playChapter, readConfig } from '../tools/lab/parity/harness.ts';

const sha = (file: string) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const same = (a: string, b: string, what: string) => { const d = firstDiff(a, b); assert.equal(d, null, `${what}\n${d}`); };

/** 検査する設定: 評価に使った JSON 2つと、LAB の3プリセット(原版ルール=ランダム成長・三すくみ・主人公敗北 を含む) */
const CASES: { name: string; get: (S: any) => any }[] = [ // eslint-disable-line @typescript-eslint/no-explicit-any
  ...CONFIG_FILES.map((f) => ({ name: f, get: () => readConfig(f) })),
  ...['orig_fable', 'ginka_base', 'ginka_patch_v1'].map((p) => ({ name: 'preset ' + p, get: (S: any) => S.Config.preset(p) })), // eslint-disable-line @typescript-eslint/no-explicit-any
];

test('原本ファイルと評価用 JSON が SHA256SUMS と一致する(原本を書き換えていない)', () => {
  const sums = fs.readFileSync(path.join(REF_DIR, 'SHA256SUMS.txt'), 'utf8').trim().split(/\r?\n/).filter((l) => l && !l.startsWith('#')).map((l) => l.trim().split(/\s+/));
  assert.ok(sums.length >= 9);
  for (const [hash, rel] of sums) assert.equal(sha(path.join(REF_DIR, rel)), hash, rel);
  // エンジンが読む JSON は、評価に使った原本と同じバイト列
  for (const f of CONFIG_FILES) assert.equal(sha(path.join(ENGINE_DATA_DIR, f)), sha(path.join(REF_DIR, 'configs', f)), f);
});

test('プリセットと検証結果が原本と一致する', () => {
  const ref = loadReference(), port = loadPort();
  for (const p of Object.keys(ref.Config.PRESETS)) same(JSON.stringify(ref.Config.preset(p)), JSON.stringify(port.Config.preset(p)), `preset ${p}`);
  assert.deepEqual(Object.keys(port.Config.PRESETS), Object.keys(ref.Config.PRESETS));
  same(JSON.stringify(ref.Config.DEFAULT_RULES), JSON.stringify(port.Config.DEFAULT_RULES), 'DEFAULT_RULES');
  same(JSON.stringify(ref.Config.DEFAULT_EXP), JSON.stringify(port.Config.DEFAULT_EXP), 'DEFAULT_EXP');
  // 壊した設定に対するエラーメッセージも同じ
  const broken: ((c: any) => any)[] = [ // eslint-disable-line @typescript-eslint/no-explicit-any
    (c) => { c.schema = 99; return c; }, (c) => { delete c.schema; return c; }, (c) => { c.chars.mina.range = [3, 2]; return c; },
    (c) => { c.stages[0].players.mina = c.stages[0].players.lilia; return c; }, (c) => { c.stages[3].players.lilia = [6, 0]; return c; },
    (c) => { c.rules.fionaZoc = 'yes'; c.rules.critMult = 99; c.exp.killMin = 500; return c; }, (c) => { c.chars.lilia.lord = false; return c; },
    (c) => { c.stages[1].enemies.push(['dragon', 3, 99, 0, 'x']); c.bosses.vera.weapon = 'none'; return c; }, (c) => { c.stages.pop(); return c; },
    (c) => { delete c.rules.fionaZoc; delete c.rules.selfHeal; for (const id of Object.keys(c.chars)) delete c.chars[id].zoc; return c; },
    (c) => { c.chars.eris.passive = { id: 'nothing' }; c.chars.fiona.weapons.pop(); c.chars.celia.base = [1, 2]; return c; }, () => null, () => [],
  ];
  for (const [i, edit] of broken.entries()) {
    const a = ref.Config.validate(edit(ref.Config.preset('ginka_base'))), b = port.Config.validate(edit(port.Config.preset('ginka_base')));
    same(JSON.stringify(a), JSON.stringify(b), `壊した設定 #${i}`);
  }
});

for (const c of CASES) {
  test(`実行時データが原本と一致する: ${c.name}`, () => {
    const ref = loadReference(), port = loadPort();
    const va = ref.Config.validate(c.get(ref)), vb = port.Config.validate(c.get(port));
    same(JSON.stringify(va), JSON.stringify(vb), '検証結果');
    ref.Config.apply(c.get(ref)); port.Config.apply(c.get(port));
    same(dataDump(ref), dataDump(port), '実行時データ');
  });

  test(`章別(標準ロスター)の戦闘が原本と一致する: ${c.name}`, () => {
    const ref = loadReference(), port = loadPort();
    ref.Config.apply(c.get(ref)); port.Config.apply(c.get(port));
    const results: Record<string, number> = {};
    for (let stage = 0; stage < 6; stage++) for (let k = 0; k < 6; k++) {
      const seed = 1000 + stage * 97 + k * 13, pick = 7000 + stage * 31 + k;
      const a = playChapter(ref, stage, seed, pick), b = playChapter(port, stage, seed, pick);
      same(a.text, b.text, `第${stage + 1}話 seed ${seed}`);
      results[a.result] = (results[a.result] || 0) + 1;
    }
    assert.ok(Object.values(results).reduce((x, y) => x + y, 0) === 36);
  });

  test(`通し(引き継ぎあり)の戦闘が原本と一致する: ${c.name}`, () => {
    const ref = loadReference(), port = loadPort();
    ref.Config.apply(c.get(ref)); port.Config.apply(c.get(port));
    for (const base of [307, 619, 20261130]) for (let trial = 0; trial < 4; trial++) same(playCampaign(ref, base, trial), playCampaign(port, base, trial), `seed ${base} 試行 ${trial}`);
  });
}

test('設定を差し替えても前の設定のエンジンに影響しない(グローバル状態を持たない)', async () => {
  const { createEngine, preset } = await import('../src/engine/index.ts');
  const a = createEngine(preset('ginka_base')), b = createEngine(preset('orig_fable'));
  assert.equal(a.data.CHARS.lilia.name, 'リリア'); assert.equal(b.data.CHARS.liese.name, 'リーゼ');
  assert.equal(a.cfg.rules.fionaZoc, true); assert.equal(b.cfg.rules.fionaZoc, false);
  const st = a.core.createBattle(2, a.core.standardRoster(2), 1);
  assert.equal(a.core.zocTiles(st, 'enemy').size > 0, true);
  const cfg = preset('ginka_base'); cfg.rules.fionaZoc = false;
  const c = createEngine(cfg);
  assert.equal(c.core.zocTiles(c.core.createBattle(2, c.core.standardRoster(2), 1), 'enemy').size, 0);
  assert.equal(a.core.zocTiles(st, 'enemy').size > 0, true, '先に作ったエンジンは変わらない');
  assert.throws(() => createEngine({ schema: 99, chars: {} }), /設定に問題があります/);
});
