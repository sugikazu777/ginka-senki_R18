/**
 * LAB v0.4.0 の全15話(第7話〜第15話の追加)をエンジンで扱えることの検査。
 *
 *  - エンジンが読む src/engine/data/lab-ext.json が、LAB の js/data_ext.js と同じ中身(会話文を除く)
 *  - 設定 ginka_v8(lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8.json)が検証を通り、15話ぶんの実行時データになる
 *  - 追加の9話の地形・配置が正しい(16×11、進入できるマス、重なりなし、味方から全員・玉座へ届く)
 *  - 6話の設定(v5-B・v6・v7・プリセット)には、追加の話・敵・武器が出てこない
 *  - 簡易AIの通しで第7話より先へ進み、Lv20 を超えて成長し続ける
 *
 * LAB と1文字ずつ同じ結果になることは tests/engine-lab-v03-parity.test.ts(ginka_v8)で確かめている。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { BASE, EXT } from '../src/engine/base-data.ts';
import { createLabBattle } from '../src/engine/battle/lab-rules.ts';
import { NSTAGE_MAX, createEngine, preset, runCampaign, validate, type Config } from '../src/engine/index.ts';
import { createSimpleAi } from '../tools/lab/ai/simple.ts';
import { readLabExt } from '../tools/lab/sync-ext.mjs';

const LAB = new URL('../../lab/ginka-slg-lab-v0.3.0/', import.meta.url);
const readJson = (rel: string) => JSON.parse(fs.readFileSync(fileURLToPath(new URL(rel, LAB)), 'utf8'));
const v7 = (): Config => readJson('configs/ginka_patch_v7.json');
const v8 = (): Config => readJson('configs/ginka_patch_v8.json');
const errorsOf = (cfg: unknown) => validate(cfg).errors;

test('lab-ext.json は LAB の js/data_ext.js と同じ中身(tools/lab/sync-ext.mjs で作り直せる)', () => {
  const json = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../src/engine/data/lab-ext.json', import.meta.url)), 'utf8'));
  assert.deepEqual(json, readLabExt());
  assert.equal(NSTAGE_MAX, 15);
  assert.equal(EXT.STAGES.length, 9);
});

test('ginka_v8 は全15話。第1話〜第6話は勝利条件以外 ginka_v7 と同じで、追加の敵・ボス・武器を使える', () => {
  assert.deepEqual(errorsOf(v8()), []);
  const e = createEngine(v8()), d = e.data;
  assert.equal(d.STAGES.length, 15);
  assert.equal(d.CFG.exp.maxLv, 30);
  assert.deepEqual(d.STAGES.slice(0, 6).map((s) => s.title), BASE.STAGES.map((s) => s.title));
  assert.deepEqual(d.STAGES.slice(6).map((s) => s.title), EXT.STAGES.map((s) => s.title));
  assert.deepEqual(v8().stages.slice(0, 6), v7().stages.map((s,i) => i === 3 || i === 5 ? {...s, objective:'boss'} : s));
  for (const k of Object.keys(EXT.ENEMY_CLASSES)) assert.ok(d.ENEMY_CLASSES[k], k);
  for (const k of Object.keys(EXT.BOSSES)) assert.ok(d.BOSSES[k], k);
  assert.equal(d.WEAPONS.fang.name, '牙');
  // 追加のボスは、既存の絵(sprite)を仮に使う
  const st = e.core.createBattle(14, e.core.standardRoster(14), 3);
  const boss = st.units.find((u) => u.boss);
  assert.equal(boss?.name, 'エルヴィラ');
  assert.equal(boss?.sprite, 'helga');
});

test('追加の9話の地形と配置: 16×11、進入できるマス、重なりなし、味方から敵全員と玉座へ届く', () => {
  const d = createEngine(v8()).data, T = BASE.TERRAIN;
  for (let i = 6; i < 15; i++) {
    const s = d.STAGES[i], where = `第${i + 1}話 ${s.title}`;
    assert.equal(s.map.length, BASE.MAP_H, where);
    for (const row of s.map) { assert.equal(row.length, BASE.MAP_W, where); for (const c of row) assert.ok(T[c], `${where}: 地形 ${c}`); }
    assert.equal(s.paint, false, `${where}: 一枚絵を敷かない`);
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= BASE.MAP_W || y >= BASE.MAP_H ? null : T[s.map[y][x]]);
    // 味方の初期位置から、重装でない味方が歩いて届くマス
    const start = Object.values(s.players)[0];
    const seen = new Set([start.join()]), queue = [start];
    while (queue.length) {
      const [x, y] = queue.shift()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const t = at(x + dx, y + dy), k = `${x + dx},${y + dy}`;
        if (t && t.cost < 99 && !seen.has(k)) { seen.add(k); queue.push([x + dx, y + dy]); }
      }
    }
    for (const p of Object.values(s.players)) assert.ok(seen.has(p.join()), `${where}: 味方 (${p}) が孤立していない`);
    const all = s.enemies.concat(...s.reinforce.map((r) => r.units));
    for (const [cls, , x, y] of all) assert.ok(seen.has(`${x},${y}`), `${where}: ${cls} (${x},${y}) に届く`);
    if (s.map.some(row => row.includes('T'))) assert.ok(s.map.some((row, y) => [...row].some((c, x) => c === 'T' && seen.has(`${x},${y}`))), `${where}: 玉座に届く`);
    if (s.objective === 'boss') assert.ok(all.some((e) => d.BOSSES[e[0]]), `${where}: ボスがいる`);
    if (s.objective === 'survive') assert.ok((s.turns ?? 0) >= 8, `${where}: 防衛は8ターン以上`);
  }
  // 追加の話は4種類の勝利条件をすべて含み、標準レベルは1話ごとに上がる
  const ext = d.STAGES.slice(6);
  assert.deepEqual([...new Set(ext.map((s) => s.objective))].sort(), ['boss', 'rout', 'survive']);
  ext.forEach((s, i) => assert.ok(s.stdLv > (i ? ext[i - 1].stdLv : d.STAGES[5].stdLv), `第${i + 7}話の標準レベル`));
});

test('6話の設定には、追加の話・敵・武器が出てこない。追加の兵種は15話の設定でしか使えない', () => {
  for (const cfg of [preset('orig_fable'), preset('ginka_base'), v7(), readJson('configs/ginka_patch_v6.json')]) {
    const d = createEngine(cfg).data;
    assert.equal(d.STAGES.length, 6);
    assert.equal(d.WEAPONS.fang, undefined);
    for (const k of Object.keys(EXT.ENEMY_CLASSES)) assert.equal(d.ENEMY_CLASSES[k], undefined, k);
    for (const k of Object.keys(EXT.BOSSES)) assert.equal(d.BOSSES[k], undefined, k);
  }
  const withWolf = v7(); withWolf.stages[1].enemies.push(['wolf', 3, 5, 5, 'c']);
  assert.ok(errorsOf(withWolf).some((m) => m.includes('wolf は未定義')), '6話の設定で魔狼は使えない');
  const short = v7(); short.stages.pop();
  assert.deepEqual(errorsOf(short), ['stages は 6 個の配列'], '話が足りない時のメッセージは従来どおり');
  const long = v8(); long.stages.push(structuredClone(long.stages[14])); long.rules.potionCount.push(0);
  assert.ok(errorsOf(long).includes('stages は 15 個までの配列'), '16話以上は拒否');
  const partial = v8(); partial.stages = partial.stages.slice(0, 10); partial.rules.potionCount = partial.rules.potionCount.slice(0, 10);
  assert.deepEqual(errorsOf(partial), [], '途中の話までの設定も使える');
  const pot = v8(); pot.rules.potionCount.pop();
  assert.deepEqual(errorsOf(pot), ['rules.potionCount は 15 個の配列']);
});

test('戦闘API(lab ルールセット)で追加の話を開ける', () => {
  const e = createEngine(v8());
  for (let i = 6; i < 15; i++) {
    const b = createLabBattle(e, { stage: i, roster: e.core.standardRoster(i), seed: 7 });
    const v = b.view();
    assert.equal(v.tiles.length, BASE.MAP_W * BASE.MAP_H, `第${i + 1}話`);
    assert.equal(b.raw().units.filter((u) => u.team === 'player').length, 6, `第${i + 1}話`);
  }
});

test('簡易AIの通し: 第7話より先へ進み、Lv20 を超えて成長し続ける', () => {
  const e = createEngine(v8()), ai = createSimpleAi(e);
  let deepest = 0, maxLv = 0;
  const lvAt: number[][] = Array.from({ length: 15 }, () => []);
  for (let trial = 0; trial < 20; trial++) {
    const run = runCampaign(e, 307, trial, ai.playerTurn);
    deepest = Math.max(deepest, run.battles.length);
    for (const b of run.battles) {
      const ps = b.st.units.filter((u) => u.team === 'player');
      lvAt[b.stage - 1].push(ps.reduce((a, u) => a + u.lv, 0) / ps.length);
      for (const u of ps) maxLv = Math.max(maxLv, u.lv);
    }
  }
  assert.ok(deepest >= 10, `第10話以上まで進んだ試行がある(最深 第${deepest}話)`);
  assert.ok(maxLv > 20, `Lv20 を超えたキャラがいる(最高 Lv${maxLv})`);
  // 話が進むほど、戦闘終了時の平均レベルが上がる(到達した試行の平均)
  const avg = lvAt.map((a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN)).filter((v) => !Number.isNaN(v));
  for (let i = 6; i < avg.length; i++) assert.ok(avg[i] > avg[i - 1], `第${i + 1}話の終了時の平均レベル ${avg[i].toFixed(1)} > 第${i}話 ${avg[i - 1].toFixed(1)}`);
});

test('15話版の旧制圧マップは他の敵や増援を残したまま敵将撃破で勝利する', () => {
  for (const suffix of ['', '_art2', '_teamwork', '_teamwork_wide']) {
    const engine = createEngine(readJson('configs/ginka_patch_v8' + suffix + '.json'));
    for (const stage of [3, 5, 10, 14]) {
      const battle = createLabBattle(engine, {stage, roster:engine.core.standardRoster(stage), seed:101});
      const s = battle.raw(), boss = s.units.find(u => u.boss)!, hero = engine.core.lord(s);
      const where = 'v8' + suffix + ' 第' + (stage + 1) + '話';
      assert.equal(s.stage.objective, 'boss', where);
      assert.equal(engine.core.outcome(s), null, where);
      Object.assign(hero, {x:boss.x, y:boss.y+1, pow:99, skl:99});
      boss.hp = 1;
      const hit = battle.apply({type:'attack', unit:hero.uid, target:boss.uid, to:{x:hero.x, y:hero.y}});
      assert.ok(hit.ok, where);
      assert.equal(s.result, 'win', where);
      assert.ok(engine.core.alive(s, 'enemy').length > 0, where);
      assert.ok(!s.seized, where);
    }
  }
});
