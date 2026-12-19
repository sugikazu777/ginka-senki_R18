/**
 * 連携・支援(LAB の実験ルール rules.flank / link / support / combo / guardSwap)の検査。
 *  - どれも OFF(既定)なら、戦闘の結果と乱数の消費は今までと同じ
 *  - ① 挟み撃ち ② 連携攻撃 ③ 支援 ④ 合体奥義 ⑤ 守りの交代 が、それぞれ決めた値どおりに効く
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEngine, validate } from '../src/engine/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const V8 = JSON.parse(readFileSync('../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8.json', 'utf8'));
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));
function battle(rules: Record<string, boolean>, stage = 5, seed = 7) {
  const cfg = json(V8); Object.assign(cfg.rules, rules);
  const C = createEngine(cfg).core as any;
  const st = C.createBattle(stage, C.standardRoster(stage), seed);
  st.stage = { ...st.stage, map: st.stage.map.map((row: string) => '.'.repeat(row.length)) }; // 地形補正を消す
  const unit = (id: string) => st.units.find((u: any) => u.id === id);
  const enemies = () => st.units.filter((u: any) => u.team === 'enemy' && u.alive);
  const only = (keep: any[]) => { for (const u of st.units) if (!keep.includes(u)) { u.alive = false; u.x = -10; u.y = -10; } };
  const at = (u: any, x: number, y: number) => { u.x = x; u.y = y; };
  return { C, st, unit, enemies, only, at };
}

test('設定の検査: 5つとも true / false だけ', () => {
  for (const k of ['flank', 'link', 'support', 'combo', 'guardSwap']) {
    assert.ok(validate({ ...json(V8), rules: { ...V8.rules, [k]: true } }).ok, k);
    assert.ok(!validate({ ...json(V8), rules: { ...V8.rules, [k]: 1 } }).ok, k);
  }
});

test('5つとも OFF なら、戦闘の結果と乱数の消費は項目が無い時と同じ', () => {
  const run = (rules: Record<string, boolean>) => {
    const b = battle(rules), l = b.unit('rosa'), m = b.unit('mina'), e = b.enemies()[0];
    b.at(l, 5, 5); b.at(m, 7, 5); b.at(e, 6, 5); b.only([l, m, e, ...b.enemies().slice(1, 3)]);
    const out = [];
    for (let i = 0; i < 40; i++) { l.hp = l.maxhp; m.hp = m.maxhp; e.hp = e.maxhp; l.alive = m.alive = e.alive = true; out.push(b.C.resolveCombat(b.st, i % 2 ? e : l, l).events.map((v: any) => `${v.role}${v.hit}${v.dmg}`).join()); }
    return out.join('|') + b.st.rng();
  };
  assert.equal(run({ flank: false, link: false, support: false, combo: false, guardSwap: false }), run({}));
});

test('① 挟み撃ち: 相手の隣に味方がもう1人いると、命中+10・ダメージ+2(敵には効かない)', () => {
  const b = battle({ flank: true }), l = b.unit('lilia'), m = b.unit('mina'), e = b.enemies()[0], e2 = b.enemies()[1];
  b.only([l, m, e, e2]); b.at(l, 5, 5); b.at(e, 6, 5); b.at(m, 9, 9); b.at(e2, 12, 9);
  const f0 = b.C.forecast(b.st, l, e).a;
  b.at(m, 7, 5);
  const f1 = b.C.forecast(b.st, l, e).a;
  assert.equal(f1.dmg, f0.dmg + 2); assert.ok(f1.hit === Math.min(100, f0.hit + 10));
  // 敵は、味方の隣に仲間がいても挟み撃ちにならない
  b.at(m, 9, 9); const g0 = b.C.forecast(b.st, e, l).a; b.at(e2, 4, 5); const g1 = b.C.forecast(b.st, e, l).a;
  assert.equal(g1.dmg, g0.dmg); assert.equal(g1.hit, g0.hit);
});

test('② 連携攻撃: 味方の攻撃の後、相手に届く別の味方が必ず当たる追い打ち(通常の半分)。敵の攻撃では起きない', () => {
  const b = battle({ link: true }), l = b.unit('lilia'), m = b.unit('mina'), e = b.enemies()[0];
  b.only([l, m, e]); b.at(l, 5, 5); b.at(e, 6, 5); b.at(m, 8, 5); e.hp = e.maxhp = 200;
  const want = Math.floor(b.C.forecast(b.st, m, e).a.dmg * 0.5);
  const r = b.C.resolveCombat(b.st, l, e), lk = r.events.filter((v: any) => v.role === 'link');
  assert.equal(lk.length, 1); assert.equal(lk[0].att, m); assert.ok(lk[0].hit); assert.equal(lk[0].dmg, want);
  const r2 = b.C.resolveCombat(b.st, e, l);
  assert.equal(r2.events.filter((v: any) => v.role === 'link').length, 0);
  b.at(m, 12, 5); // 届かない
  assert.equal(b.C.resolveCombat(b.st, l, e).events.filter((v: any) => v.role === 'link').length, 0);
});

test('③ 支援: 2マス以内の味方との絆 × 5 だけ命中・回避が上がる。隣で3回戦うと1段階上がる', () => {
  const b = battle({ support: true }, 3), l = b.unit('lilia'), m = b.unit('mina'), e = b.enemies()[0];
  b.only([l, m, e]); b.at(l, 5, 5); b.at(e, 6, 5); b.at(m, 4, 5); e.hp = e.maxhp = 999; e.pow = 0;
  assert.equal(b.C.bondRank(b.st, l, m), 0, '第4話は絆0から');
  for (let i = 0; i < 3; i++) b.C.resolveCombat(b.st, l, e);
  assert.equal(b.C.bondRank(b.st, l, m), 1);
  assert.ok(b.st.log.some((v: any) => v.type === 'support' && v.rank === 1));
  assert.equal(b.C.supportBonus(b.st, l, l.x, l.y), 5);
  b.at(m, 2, 5); assert.equal(b.C.supportBonus(b.st, l, l.x, l.y), 0, '3マス離れると効かない');
  const b2 = battle({ support: true }, 12);
  assert.equal(b2.C.bondRank(b2.st, b2.unit('lilia'), b2.unit('mina')), 2, '第13話は絆2から');
});

test('④ 合体奥義: 隣の未行動の味方と、必ず当たる攻撃を1回ずつ。2人とも奥義を使い、相方の行動も終わる', () => {
  const b = battle({ art: true, combo: true }), l = b.unit('lilia'), f = b.unit('fiona'), e = b.enemies()[0];
  b.only([l, f, e]); b.at(l, 5, 5); b.at(f, 5, 6); b.at(e, 6, 5); e.hp = e.maxhp = 200;
  assert.deepEqual(b.C.comboPartners(b.st, l), [f]);
  assert.deepEqual(b.C.comboTargets(b.st, l), [e]);
  assert.equal(b.C.comboNameOf(l, f), '白銀の誓剣');
  const fc = b.C.comboForecast(b.st, l, f, e), hp = l.hp;
  const r = b.C.useCombo(b.st, l, f, e);
  assert.equal(e.hp, 200 - fc.a.dmg - fc.b.dmg); assert.equal(l.hp, hp, '反撃なし');
  assert.ok(l.artUsed && f.artUsed && f.acted);
  assert.equal(r.events.length, 2);
  assert.equal(battle({ combo: true }).C.comboPartners(b.st, l).length, 0, '奥義が OFF なら使えない');
});

test('⑤ 守りの交代: 敵が味方を攻撃した時、HPの多い隣の味方が約25%で代わりに受ける', () => {
  const b = battle({ guardSwap: true }), m = b.unit('mina'), f = b.unit('fiona'), e = b.enemies()[0];
  b.only([m, f, e]); b.at(m, 5, 5); b.at(f, 5, 6); b.at(e, 6, 5);
  let swaps = 0; const N = 2000;
  for (let i = 0; i < N; i++) {
    m.hp = 10; f.hp = f.maxhp = 999; e.hp = e.maxhp = 999; m.alive = f.alive = e.alive = true;
    if (b.C.resolveCombat(b.st, e, m).defender === f) swaps++;
  }
  assert.ok(Math.abs((100 * swaps) / N - 25) < 3, `交代 ${(100 * swaps) / N}%`);
  b.at(f, 9, 9); m.hp = 10;
  assert.equal(b.C.resolveCombat(b.st, e, m).defender, m, '隣にいなければ交代しない');
});

test('stages[].map: 話ごとに地形を差し替えられる(大きさも変えられる)。座標の検査は差し替えた地形で行う', () => {
  const cfg = json(V8), sc = cfg.stages[4];
  sc.map = Array.from({ length: 11 }, () => '.'.repeat(20));
  sc.enemies.push(['soldier', 5, 19, 5, 'g']); // 原版(横16)ならマップ外
  const v = validate(cfg); assert.ok(v.ok, (v.errors || []).join('\n'));
  const C = createEngine(cfg).core as any, st = C.createBattle(4, C.standardRoster(4), 1);
  assert.equal(st.w, 20); assert.equal(st.h, 11); assert.equal(st.stage.paint, false, '一枚絵は使わない');
  assert.ok(st.units.some((u: any) => u.x === 19 && u.y === 5));
  const bad = json(V8); bad.stages[4].map = ['....', '...'];
  assert.ok(!validate(bad).ok, '長さがそろっていない');
  const bad2 = json(V8); bad2.stages[4].map = Array.from({ length: 11 }, () => '?'.repeat(16));
  assert.ok(!validate(bad2).ok, '知らない地形');
  const bad3 = json(V8); bad3.stages[4].enemies.push(['soldier', 5, 19, 5, 'g']);
  assert.ok(!validate(bad3).ok, '差し替えなければ横16のまま');
});

test('stages[].enemyLvUp: 通常の敵と増援は能力だけレベル+N。経験値は元のレベルで計算する。ボスは変わらない', () => {
  const make = (up?: number) => {
    const cfg = json(V8); if (up !== undefined) cfg.stages[4].enemyLvUp = up;
    assert.ok(validate(cfg).ok);
    const C = createEngine(cfg).core as any, st = C.createBattle(4, C.standardRoster(4), 1);
    return { C, st, enemies: st.units.filter((u: any) => u.team === 'enemy') };
  };
  const a = make(), b = make(2), p = a.st.units.find((u: any) => u.id === 'lilia');
  a.enemies.forEach((e: any, i: number) => {
    const f = b.enemies[i];
    if (e.boss) { assert.equal(f.lv, e.lv); assert.equal(f.maxhp, e.maxhp); return; }
    assert.equal(f.lv, e.lv + 2); assert.ok(f.maxhp >= e.maxhp);
    assert.equal(b.C.expFor(p, f, true, true, true), a.C.expFor(p, e, true, true, true), '経験値は同じ');
  });
  const bad = json(V8); bad.stages[4].enemyLvUp = -1; assert.ok(!validate(bad).ok);
});
