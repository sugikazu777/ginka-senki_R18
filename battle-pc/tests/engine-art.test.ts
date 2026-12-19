/**
 * 奥義(LAB の実験ルール rules.art)の検査。
 *  - ルールが OFF(既定)なら使えず、戦闘の乱数の消費も今までと同じ
 *  - 6人の奥義がそれぞれ設計どおりに効く(乱数を使わない・1戦闘に1回)
 *  - 不落の大盾は、隣の味方への敵の攻撃を代わりに受け、大盾が必ず発動し、次の味方フェイズで切れる
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEngine, validate } from '../src/engine/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const V8 = JSON.parse(readFileSync('../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8.json', 'utf8'));
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));
function battle(art: boolean | undefined, stage = 5, seed = 7) {
  const cfg = json(V8); if (art !== undefined) cfg.rules.art = art;
  const C = createEngine(cfg).core as any;
  const st = C.createBattle(stage, C.standardRoster(stage), seed);
  const unit = (id: string) => st.units.find((u: any) => u.id === id);
  const enemies = () => st.units.filter((u: any) => u.team === 'enemy' && u.alive);
  return { C, st, unit, enemies };
}
// 盤面を空けて、ユニットを好きな場所に置く(地形は平地を探す)
function place(b: ReturnType<typeof battle>, u: any, x: number, y: number) { u.x = x; u.y = y; }
// 地形補正が入らないよう、この盤面だけマップを全部平地にする
function plainSpot(b: ReturnType<typeof battle>): [number, number] {
  b.st.stage = { ...b.st.stage, map: b.st.stage.map.map((row: string) => '.'.repeat(row.length)) };
  return [2, 2];
}
function clearBoard(b: ReturnType<typeof battle>, keep: any[]) { for (const u of b.st.units) if (!keep.includes(u)) { u.alive = false; u.x = -10; u.y = -10; } }

test('rules.art が無い・false なら奥義は使えない', () => {
  for (const v of [undefined, false]) { const b = battle(v); for (const u of b.st.units) assert.equal(b.C.artOf(u), null); }
  assert.ok(validate(Object.assign(json(V8), { rules: { ...V8.rules, art: true } })).ok);
  assert.ok(!validate(Object.assign(json(V8), { rules: { ...V8.rules, art: 'yes' } })).ok);
});

test('奥義を使わなければ、戦闘の結果と乱数の消費はルール OFF と同じ', () => {
  const run = (art: boolean | undefined) => {
    const b = battle(art), l = b.unit('rosa'), e = b.enemies()[0];
    place(b, l, e.x + 1, e.y); if (b.C.terrain(b.st, l.x, l.y).cost >= 99) place(b, l, e.x - 1, e.y);
    const out = [];
    for (let i = 0; i < 50; i++) { l.hp = l.maxhp; e.hp = e.maxhp; l.alive = e.alive = true; out.push(b.C.resolveCombat(b.st, l, e).events.map((v: any) => `${v.hit}${v.crit}${v.dmg}`).join()); }
    return out.join('|') + b.st.rng();
  };
  assert.equal(run(true), run(undefined));
});

test('6人それぞれの奥義の名前', () => {
  const b = battle(true);
  const names = Object.fromEntries(['lilia', 'mina', 'eris', 'fiona', 'serena', 'rosa'].map((id) => [id, b.C.artOf(b.unit(id))?.name]));
  assert.deepEqual(names, { lilia: '銀花の号令', mina: '流星の矢', eris: '聖域の祈り', fiona: '不落の大盾', serena: '紅蓮', rosa: '紅椿' });
  for (const e of b.enemies()) assert.equal(b.C.artOf(e), null, '敵は使わない');
});

test('銀花の号令: 2マス以内の行動済みの味方をもう一度行動させる。1戦闘に1回', () => {
  const b = battle(true), l = b.unit('lilia'), m = b.unit('mina'), [x, y] = plainSpot(b);
  clearBoard(b, [l, m, ...b.enemies().slice(0, 1)]);
  place(b, l, x, y); place(b, m, x + 3, y); m.acted = true;
  assert.deepEqual(b.C.artTargets(b.st, l), [], '3マス先は届かない');
  place(b, m, x + 2, y);
  assert.deepEqual(b.C.artTargets(b.st, l), [m]);
  m.acted = false; assert.deepEqual(b.C.artTargets(b.st, l), [], '未行動の味方は選べない'); m.acted = true;
  b.C.useArt(b.st, l, m);
  assert.equal(m.acted, false); assert.equal(l.artUsed, true); assert.equal(b.C.artOf(l), null, '2回目は使えない');
  assert.ok(b.st.log.some((e: any) => e.type === 'art' && e.art === 'rally' && e.tgt === m.uid));
});

test('聖域の祈り: 2マス以内の味方(自分を含む)を最大HPの半分回復。乱数を使わない', () => {
  const b = battle(true), er = b.unit('eris'), l = b.unit('lilia'), m = b.unit('mina'), [x, y] = plainSpot(b);
  clearBoard(b, [er, l, m]);
  place(b, er, x, y); place(b, l, x + 2, y); place(b, m, x + 3, y);
  assert.deepEqual(b.C.artTargets(b.st, er), [], '誰も減っていなければ使えない');
  er.hp = 1; l.hp = 1; m.hp = 1;
  const r = b.C.useArt(b.st, er, er);
  assert.equal(er.hp, 1 + Math.ceil(er.maxhp / 2)); assert.equal(l.hp, 1 + Math.ceil(l.maxhp / 2)); assert.equal(m.hp, 1, '3マス先は届かない');
  assert.equal(r.heals.length, 2);
});

test('流星の矢: 射程1〜4、必ず当たり、反撃を受けない', () => {
  const b = battle(true), m = b.unit('mina'), e = b.enemies()[0], [x, y] = plainSpot(b);
  clearBoard(b, [m, e]);
  place(b, m, x, y); place(b, e, x + 4, y); e.hp = e.maxhp = 99; e.spd = 99; e.ai = 'charge';
  assert.deepEqual(b.C.artTargets(b.st, m), [e]);
  const f = b.C.artForecast(b.st, m, e), n = b.C.forecast(b.st, m, e);
  assert.equal(f.a.hit, 100); assert.equal(f.a.crit, 0); assert.equal(f.d, null); assert.equal(f.a.dmg, n.a.dmg);
  const hp = m.hp, r = b.C.useArt(b.st, m, e);
  assert.equal(r.events.length, 1); assert.ok(r.events[0].hit); assert.equal(e.hp, 99 - n.a.dmg); assert.equal(m.hp, hp);
});

test('紅蓮: 狙った敵と上下左右の敵に、通常の7割のダメージ', () => {
  const b = battle(true), s = b.unit('serena'), es = b.enemies().slice(0, 3), [x, y] = plainSpot(b);
  clearBoard(b, [s, ...es]);
  place(b, s, x, y); place(b, es[0], x + 2, y); place(b, es[1], x + 3, y); place(b, es[2], x + 2, y + 1);
  for (const e of es) { e.hp = e.maxhp = 99; }
  const want = es.map((e: any) => Math.floor(b.C.forecast(b.st, s, e).a.dmg * 0.7));
  assert.deepEqual(b.C.artSplash(b.st, s, es[0]).map((e: any) => e.uid).sort(), [es[1].uid, es[2].uid].sort());
  const r = b.C.useArt(b.st, s, es[0]);
  assert.equal(r.events.length, 3);
  es.forEach((e: any, i: number) => assert.equal(e.hp, 99 - want[i]));
});

test('紅椿: 必ず当たり必ず必殺。反撃は受ける', () => {
  const b = battle(true), ro = b.unit('rosa'), e = b.enemies()[0], [x, y] = plainSpot(b);
  clearBoard(b, [ro, e]);
  place(b, ro, x, y); place(b, e, x + 1, y); e.hp = e.maxhp = 200; e.weapon = { ...e.weapon, rmin: 1, rmax: 1, crmin: 1, crmax: 1 };
  const n = b.C.forecast(b.st, ro, e), f = b.C.artForecast(b.st, ro, e);
  assert.equal(f.a.hit, 100); assert.equal(f.a.crit, 100); assert.equal(f.a.dmg, n.a.critDmg); assert.ok(f.d, '反撃あり');
  const r = b.C.useArt(b.st, ro, e);
  assert.ok(r.events[0].crit); assert.equal(r.events[0].dmg, n.a.critDmg); assert.equal(r.events[1].role, 'counter');
});

test('不落の大盾: 隣の味方への攻撃を代わりに受け、大盾が必ず発動。次の味方フェイズで切れる', () => {
  const b = battle(true), fi = b.unit('fiona'), m = b.unit('mina'), e = b.enemies()[0], [x, y] = plainSpot(b);
  clearBoard(b, [fi, m, e]);
  place(b, fi, x, y); place(b, m, x + 1, y); place(b, e, x + 2, y);
  e.weapon = { ...e.weapon, hit: 300 }; e.pow = 60; fi.hp = fi.maxhp = 999; m.hp = m.maxhp;
  b.C.useArt(b.st, fi, fi);
  b.C.startPhase(b.st, 'enemy');
  const r = b.C.resolveCombat(b.st, e, m);
  assert.equal(m.hp, m.maxhp, 'ミーナは無傷'); assert.ok(r.events[0].tgt === fi && r.events[0].shield, 'フィオナが受けて大盾が出る');
  assert.ok(b.st.log.some((v: any) => v.type === 'cover' && v.unit === fi.uid && v.for === m.uid));
  b.st.turn++; b.C.startPhase(b.st, 'player');
  assert.equal(fi.bulwark, false);
  m.hp = m.maxhp; b.C.resolveCombat(b.st, e, m);
  assert.ok(m.hp < m.maxhp, '効果が切れたら、ミーナが受ける');
});
