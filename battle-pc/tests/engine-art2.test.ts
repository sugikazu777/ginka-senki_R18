/**
 * 奥義・合体奥義の改訂版(ART2。LAB の実験ルール rules.art2 / combo2 / camelliaCap)の検査。
 *  - 改訂版が OFF(項目なし・false)なら、戦闘の結果と乱数の消費は今までと同じ
 *  - 個人奥義6種・合体奥義15種が、決めた値どおりに効く。使えない条件では選べない
 *  - 予測(previewTech)と実際の結果(useTech)が一致する
 *  - かばう・反撃の優先順位、確定回避の回数、敵フェイズの終わりで効果が消える、再移動のルール
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEngine, validate } from '../src/engine/index.ts';
import { COMBO2, TECH2 } from '../src/engine/arts2.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const V8 = JSON.parse(readFileSync('../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8.json', 'utf8'));
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const NEW = { art: true, art2: true, combo: true, combo2: true };
function battle(rules: Record<string, unknown> = NEW, stage = 5, seed = 7) {
  const cfg = json(V8); Object.assign(cfg.rules, rules);
  const C = createEngine(cfg).core as any;
  const st = C.createBattle(stage, C.standardRoster(stage), seed);
  st.stage = { ...st.stage, map: st.stage.map.map((row: string) => '.'.repeat(row.length)), reinforce: [] }; // 地形補正と増援を消す
  const unit = (id: string) => st.units.find((u: any) => u.id === id);
  const enemies = () => st.units.filter((u: any) => u.team === 'enemy' && u.alive);
  const only = (keep: any[]) => { for (const u of st.units) if (!keep.includes(u)) { u.alive = false; u.x = -10; u.y = -10; } };
  const at = (u: any, x: number, y: number) => { u.x = x; u.y = y; };
  const big = (e: any, hp = 300) => { e.hp = e.maxhp = hp; };
  const opt = (u: any, id: string, x?: number, y?: number) => C.techOptions(st, u, x, y).find((o: any) => o.def.id === id);
  return { C, st, unit, enemies, only, at, big, opt };
}
const sureDmg = (b: any, a: any, t: any, rate: number) => Math.floor(b.C.forecast(b.st, a, t).a.dmg * rate);

test('設定の検査: art2・combo2 は true / false、camelliaCap は 0〜9 の整数', () => {
  for (const k of ['art2', 'combo2']) {
    assert.ok(validate({ ...json(V8), rules: { ...V8.rules, [k]: true } }).ok, k);
    assert.ok(!validate({ ...json(V8), rules: { ...V8.rules, [k]: 1 } }).ok, k);
  }
  assert.ok(validate({ ...json(V8), rules: { ...V8.rules, camelliaCap: 2 } }).ok);
  assert.ok(!validate({ ...json(V8), rules: { ...V8.rules, camelliaCap: -1 } }).ok);
  assert.ok(!validate({ ...json(V8), rules: { ...V8.rules, camelliaCap: 1.5 } }).ok);
});

test('改訂版が OFF なら、戦闘の結果と乱数の消費は項目が無い時と同じ(旧版の奥義・合体奥義も同じ)', () => {
  const run = (rules: Record<string, unknown>) => {
    const b = battle({ art: true, combo: true, flank: true, link: true, support: true, guardSwap: true, ...rules });
    const l = b.unit('rosa'), m = b.unit('mina'), f = b.unit('fiona'), e = b.enemies()[0];
    b.at(l, 5, 5); b.at(m, 7, 5); b.at(f, 5, 6); b.at(e, 6, 5); b.only([l, m, f, e, ...b.enemies().slice(1, 3)]);
    const out = [];
    b.C.useArt(b.st, f, f);
    for (let i = 0; i < 40; i++) { l.hp = l.maxhp; m.hp = m.maxhp; e.hp = e.maxhp; l.alive = m.alive = e.alive = true; out.push(b.C.resolveCombat(b.st, i % 2 ? e : l, l).events.map((v: any) => `${v.role}${v.hit}${v.dmg}`).join()); }
    return out.join('|') + JSON.stringify(b.st.log) + b.st.rng();
  };
  const base = run({});
  assert.equal(run({ art2: false, combo2: false }), base);
  assert.equal(run({ camelliaCap: 2 }), base); // 改訂版が OFF なら紅椿の上限も効かない
});

test('改訂版が ON の時は、旧版の奥義・合体奥義の選び方は出ない(使えるのは techOptions)', () => {
  const b = battle(), l = b.unit('lilia'), f = b.unit('fiona'), e = b.enemies()[0];
  b.only([l, f, e]); b.at(l, 5, 5); b.at(f, 5, 6); b.at(e, 6, 5);
  assert.deepEqual(b.C.artTargets(b.st, f), []);
  assert.deepEqual(b.C.comboPartners(b.st, l), []);
  assert.ok(b.opt(f, 'bulwark2'));
  assert.ok(b.opt(l, 'C03'));
});

test('合体奥義15組: 6人の全ての組み合わせに、固有の名前が1つずつある', () => {
  const ids = ['lilia', 'mina', 'eris', 'fiona', 'serena', 'rosa'], seen = new Set();
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const d = COMBO2.find((c) => c.pair!.includes(ids[i]) && c.pair!.includes(ids[j]));
    assert.ok(d, ids[i] + ids[j]); assert.ok(!seen.has(d!.name)); seen.add(d!.name);
  }
  assert.equal(COMBO2.length, 15);
});

test('銀花の号令: 2マス以内の行動済みの味方を再行動。自分は対象外、相手の奥義は戻らない', () => {
  const b = battle(), l = b.unit('lilia'), m = b.unit('mina'), e = b.enemies()[0];
  b.only([l, m, e]); b.at(l, 5, 5); b.at(m, 7, 5); b.at(e, 12, 9);
  assert.ok(!b.opt(l, 'rally')); // 行動済みの味方がいない
  m.acted = true; m.artUsed = true;
  const o = b.opt(l, 'rally'); assert.deepEqual(o.picks.map((p: any) => p.unit), [m]);
  const r = b.C.useTech(b.st, l, 'rally', { x: 7, y: 5 });
  assert.equal(m.acted, false); assert.equal(m.artUsed, true); assert.equal(r.react, m); assert.equal(l.artUsed, true);
  b.at(m, 8, 5); m.acted = true; l.artUsed = false; assert.ok(!b.opt(l, 'rally')); // 3マスは届かない
});

test('流星一閃: 射程1〜4で必ず当たり必ず必殺・反撃なし。攻撃後に移動力2の再移動(ZOC・占有に従う)', () => {
  const b = battle(), m = b.unit('mina'), e = b.enemies()[0], e2 = b.enemies()[1];
  b.only([m, e, e2]); b.at(m, 5, 5); b.at(e, 9, 5); b.at(e2, 5, 8); b.big(e);
  const want = b.C.forecast(b.st, m, e).a.critDmg, hp0 = m.hp;
  assert.ok(want > sureDmg(b, m, e, 1));
  const pv = b.C.previewTech(b.st, m, 'meteor2', { x: 9, y: 5 });
  const r = b.C.useTech(b.st, m, 'meteor2', { x: 9, y: 5 });
  assert.equal(e.hp, 300 - want); assert.equal(m.hp, hp0);
  assert.ok(r.events.length === 1 && r.events.every((v: any) => v.att === m && v.hit && v.crit));
  assert.deepEqual(pv.steps.map((s: any) => [s.k, s.dmg]), r.steps.map((s: any) => [s.k, s.dmg]));
  assert.equal(r.canto, m); assert.equal(m.canto, 2);
  const tiles = b.C.cantoTiles(b.st, m);
  assert.ok(tiles.every((p: any) => Math.abs(p.x - 5) + Math.abs(p.y - 5) <= 2));
  assert.ok(!tiles.some((p: any) => p.x === 5 && p.y === 8)); // 敵のいるマスには止まれない
  assert.throws(() => b.C.useCanto(b.st, m, 5, 2)); // 3マスは遠い
  b.C.useCanto(b.st, m, 4, 4); assert.equal(m.x, 4); assert.equal(m.canto, undefined);
  assert.throws(() => b.C.useCanto(b.st, m, 4, 5)); // 2回はできない
  // 5マスは届かない
  const b2 = battle(), m2 = b2.unit('mina'), f2 = b2.enemies()[0];
  b2.only([m2, f2]); b2.at(m2, 5, 5); b2.at(f2, 10, 5); assert.ok(!b2.opt(m2, 'meteor2'));
});

test('聖域の祈り: 自分を含む2マス以内を最大HPの50%回復(上限まで)。負傷者がいなければ使えない', () => {
  const b = battle(), er = b.unit('eris'), l = b.unit('lilia'), m = b.unit('mina'), e = b.enemies()[0];
  b.only([er, l, m, e]); b.at(er, 5, 5); b.at(l, 6, 6); b.at(m, 8, 5); b.at(e, 12, 9);
  assert.ok(!b.opt(er, 'sanctuary'));
  l.hp = 1; m.hp = 1; er.hp = er.maxhp - 1;
  b.C.useTech(b.st, er, 'sanctuary', { x: 5, y: 5 });
  assert.equal(l.hp, 1 + Math.ceil(l.maxhp * 0.5)); assert.equal(m.hp, 1); assert.equal(er.hp, er.maxhp);
});

test('不落の白百合: 隣の味方への攻撃を代わりに受け、大盾が必ず発動。守りの交代より先。味方フェイズの始めに消える', () => {
  const b = battle({ ...NEW, guardSwap: true }), f = b.unit('fiona'), l = b.unit('lilia'), e = b.enemies()[0];
  b.only([f, l, e]); b.at(f, 5, 5); b.at(l, 6, 5); b.at(e, 7, 5); b.big(e);
  b.C.useTech(b.st, f, 'bulwark2', { x: 5, y: 5 });
  b.st.phase = 'enemy';
  const r = b.C.resolveCombat(b.st, e, l);
  assert.equal(r.defender, f); assert.ok(r.events.filter((v: any) => v.att === e && v.hit).every((v: any) => v.shield));
  const cover = b.st.log.find((x: any) => x.type === 'cover'); assert.equal(cover.art, '不落の白百合'); assert.ok(!cover.swap);
  b.C.startPhase(b.st, 'player'); assert.equal(f.bulwark, false);
});

test('紅蓮の魔方陣: 敵のいないマスも中心にでき、十字の5マスの敵に70%。中心だけ射程内なら外周は射程の外でもよい', () => {
  const b = battle(), s = b.unit('serena'), e1 = b.enemies()[0], e2 = b.enemies()[1], e3 = b.enemies()[2];
  b.only([s, e1, e2, e3]); b.at(s, 5, 5); [e1, e2, e3].forEach((e: any) => b.big(e));
  // 中心(7,5)は空き。(8,5) は射程(1〜2)の外だが範囲に入る
  b.at(e1, 7, 4); b.at(e2, 8, 5); b.at(e3, 7, 7);
  const o = b.opt(s, 'inferno2');
  const pk = o.picks.find((p: any) => p.x === 7 && p.y === 5); assert.ok(pk && !pk.unit);
  const w1 = sureDmg(b, s, e1, 0.7), w2 = sureDmg(b, s, e2, 0.7);
  b.C.useTech(b.st, s, 'inferno2', { x: 7, y: 5 });
  assert.equal(e1.hp, 300 - w1); assert.equal(e2.hp, 300 - w2); assert.equal(e3.hp, 300);
  // 範囲に敵がいなければ選べない。マップの端も指定できる
  const b2 = battle(), s2 = b2.unit('serena'), f2 = b2.enemies()[0];
  b2.only([s2, f2]); b2.at(s2, 1, 0); b2.at(f2, 0, 1); b2.big(f2);
  const o2 = b2.opt(s2, 'inferno2');
  assert.ok(o2.picks.some((p: any) => p.x === 0 && p.y === 0));
  assert.ok(!o2.picks.some((p: any) => p.x === 3 && p.y === 0));
});

test('紅椿(構え): 反撃できる距離からの攻撃を必ず回避し、最初の反撃は必ず必殺。射程の外からは通常の判定', () => {
  const b = battle(), ro = b.unit('rosa'), e = b.enemies()[0], arc = b.enemies().find((u: any) => u.weapon.rmin >= 2);
  b.only([ro, e, ...(arc ? [arc] : [])]); b.at(ro, 5, 5); b.at(e, 6, 5); b.big(e, 999);
  b.C.useTech(b.st, ro, 'camellia2', { x: 5, y: 5 });
  b.st.phase = 'enemy';
  const hp0 = ro.hp, r1 = b.C.resolveCombat(b.st, e, ro);
  assert.equal(ro.hp, hp0);
  assert.ok(r1.events.filter((v: any) => v.att === e).every((v: any) => !v.hit));
  const c1 = r1.events.find((v: any) => v.att === ro && v.role === 'counter'); assert.ok(c1.crit);
  const r2 = b.C.resolveCombat(b.st, e, ro);
  const c2 = r2.events.find((v: any) => v.att === ro && v.role === 'counter');
  assert.equal(c2.crit, b.C.forecast(b.st, e, ro).d.crit >= 100); // 2回目は通常の判定
  assert.ok(b.st.log.some((x: any) => x.type === 'evade' && x.why === 'stance'));
  if (arc) { // 射程の外(弓の2マス)からは確定回避しない(味方の回避判定はある)
    b.at(e, 12, 9); b.at(arc, 7, 5);
    const r3 = b.C.resolveCombat(b.st, arc, ro), n = b.st.log.filter((x: any) => x.type === 'evade').length;
    assert.ok(r3.events.length > 0); assert.equal(n, b.st.log.filter((x: any) => x.type === 'evade').length);
  }
  b.C.startPhase(b.st, 'player'); assert.equal(ro.stance, undefined);
});

test('紅椿の上限: R1 は確定回避1回(追撃の2打目は通常)、R3(0)は無制限', () => {
  for (const [cap, want] of [[1, 1], [0, 99]] as const) {
    const b = battle({ ...NEW, camelliaCap: cap }), ro = b.unit('rosa'), e = b.enemies()[0];
    b.only([ro, e]); b.at(ro, 5, 5); b.at(e, 6, 5); b.big(e, 999); e.spd = 99; // 敵が追撃する
    b.C.useTech(b.st, ro, 'camellia2', { x: 5, y: 5 }); b.st.phase = 'enemy';
    for (let i = 0; i < 3; i++) { ro.hp = ro.maxhp; ro.alive = true; b.C.resolveCombat(b.st, e, ro); }
    const n = b.st.log.filter((x: any) => x.type === 'evade').length;
    assert.equal(n, Math.min(want, 6), `cap ${cap}`);
  }
});

test('合体奥義の条件: 隣・未行動・奥義を残している2人。どちらから操作しても起点と効果は同じ', () => {
  const b = battle(), l = b.unit('lilia'), m = b.unit('mina'), e = b.enemies()[0];
  b.only([l, m, e]); b.at(l, 5, 5); b.at(m, 5, 6); b.at(e, 8, 6); b.big(e);
  const a = b.opt(l, 'C01'), c = b.opt(m, 'C01');
  assert.ok(a && c); assert.deepEqual(a.picks.map((p: any) => [p.x, p.y]), c.picks.map((p: any) => [p.x, p.y]));
  const pa = b.C.previewTech(b.st, l, 'C01', { x: 8, y: 6 }, m), pc = b.C.previewTech(b.st, m, 'C01', { x: 8, y: 6 }, l);
  assert.deepEqual(pa.steps.map((s: any) => [s.k, s.dmg, s.att && s.att.id]), pc.steps.map((s: any) => [s.k, s.dmg, s.att && s.att.id]));
  m.acted = true; assert.ok(!b.opt(l, 'C01'));
  m.acted = false; m.artUsed = true; assert.ok(!b.opt(l, 'C01'));
  m.artUsed = false; b.at(m, 5, 7); assert.ok(!b.opt(l, 'C01'));
  // 移動して隣になった直後(仮の位置)でも選べる
  assert.ok(b.opt(l, 'C01', 5, 6));
});

test('銀花流星: ミーナ100%→リリアが相手の隣へ踏み込み150%。着地点が無ければ使えない。倒したら残りは省く', () => {
  const b = battle(), l = b.unit('lilia'), m = b.unit('mina'), e = b.enemies()[0];
  b.only([l, m, e]); b.at(l, 5, 5); b.at(m, 5, 6); b.at(e, 8, 6); b.big(e);
  const land = b.C.leapTile(b.st, l, e); assert.ok(land);
  const w1 = sureDmg(b, m, e, 1);
  const pv = b.C.previewTech(b.st, m, 'C01', { x: 8, y: 6 }, l);
  const r = b.C.useTech(b.st, m, 'C01', { x: 8, y: 6 }, l);
  assert.deepEqual(r.steps.map((s: any) => s.k), ['strike', 'move', 'strike']);
  assert.equal(r.steps[0].dmg, w1); assert.deepEqual([l.x, l.y], [land.x, land.y]);
  assert.equal(r.steps[2].dmg, sureDmg(b, l, e, 1.5));
  assert.deepEqual(pv.steps.map((s: any) => [s.k, s.dmg]), r.steps.map((s: any) => [s.k, s.dmg]));
  assert.equal(m.acted, false); assert.equal(l.acted, true); assert.ok(l.artUsed && m.artUsed); // 操作した人の acted は呼ぶ側
  // 着地点が無い(相手の周りが埋まっている)
  const b2 = battle(), l2 = b2.unit('lilia'), m2 = b2.unit('mina'), es = b2.enemies();
  b2.only([l2, m2, ...es.slice(0, 5)]); b2.at(l2, 1, 1); b2.at(m2, 1, 2); b2.at(es[0], 4, 4);
  b2.at(es[1], 3, 4); b2.at(es[2], 5, 4); b2.at(es[3], 4, 3); b2.at(es[4], 4, 5);
  assert.ok(!(b2.opt(m2, 'C01') || { picks: [] }).picks.some((p: any) => p.unit === es[0]));
  // ミーナの射撃で倒したら、リリアは踏み込まず攻撃もしない
  const b3 = battle(), l3 = b3.unit('lilia'), m3 = b3.unit('mina'), e3 = b3.enemies()[0];
  b3.only([l3, m3, e3]); b3.at(l3, 5, 5); b3.at(m3, 5, 6); b3.at(e3, 8, 6); e3.hp = 1;
  const r3 = b3.C.useTech(b3.st, m3, 'C01', { x: 8, y: 6 }, l3);
  assert.deepEqual(r3.steps.map((s: any) => s.k), ['strike']); assert.deepEqual([l3.x, l3.y], [5, 5]);
});

test('祈りの剣: リリア150%→エリスがリリアを全回復→リリアは再行動。全快でも使え、再行動しても奥義は戻らない', () => {
  const b = battle(), l = b.unit('lilia'), er = b.unit('eris'), e = b.enemies()[0];
  b.only([l, er, e]); b.at(l, 5, 5); b.at(er, 4, 5); b.at(e, 6, 5); b.big(e);
  assert.ok(b.opt(er, 'C02')); // エリスからも発動できる(起点はリリア)
  l.hp = 3;
  const r = b.C.useTech(b.st, er, 'C02', { x: 6, y: 5 }, l);
  assert.equal(r.steps[0].dmg, sureDmg(b, l, e, 1.5)); assert.equal(l.hp, l.maxhp);
  assert.equal(r.react, l); assert.equal(l.acted, false); assert.ok(l.artUsed && er.artUsed);
  assert.equal(b.C.techOptions(b.st, l).length, 0);
});

test('白銀の誓剣: リリア150%・フィオナ100%。フィオナはリリアだけをかばう', () => {
  const b = battle(), l = b.unit('lilia'), f = b.unit('fiona'), m = b.unit('mina'), e = b.enemies()[0];
  b.only([l, f, m, e]); b.at(l, 5, 5); b.at(f, 5, 6); b.at(m, 4, 6); b.at(e, 6, 5); b.big(e, 999);
  const r = b.C.useTech(b.st, l, 'C03', { x: 6, y: 5 }, f);
  assert.deepEqual(r.steps.filter((s: any) => s.k === 'strike').map((s: any) => s.att), [l, f]);
  b.st.phase = 'enemy';
  assert.equal(b.C.resolveCombat(b.st, e, l).defender, f);
  b.at(e, 3, 6); assert.equal(b.C.resolveCombat(b.st, e, m).defender, m); // ミーナはかばわない
});

test('紅銀の閃光・紅蓮椿: 相手が倒れても中心のマスで十字の範囲攻撃を行う', () => {
  const b = battle(), l = b.unit('lilia'), s = b.unit('serena'), e1 = b.enemies()[0], e2 = b.enemies()[1];
  b.only([l, s, e1, e2]); b.at(l, 5, 5); b.at(s, 4, 5); b.at(e1, 6, 5); b.at(e2, 6, 4); e1.hp = 1; b.big(e2);
  const w2 = sureDmg(b, s, e2, 0.8);
  const r = b.C.useTech(b.st, l, 'C04', { x: 6, y: 5 }, s);
  assert.equal(e1.alive, false); assert.equal(e2.hp, 300 - w2);
  assert.deepEqual(r.area.map((p: any) => [p.x, p.y]).sort(), [[5, 5], [6, 4], [6, 5], [6, 6], [7, 5]].sort());
  const b2 = battle(), ro = b2.unit('rosa'), s2 = b2.unit('serena'), f1 = b2.enemies()[0], f2 = b2.enemies()[1];
  b2.only([ro, s2, f1, f2]); b2.at(ro, 5, 5); b2.at(s2, 4, 5); b2.at(f1, 6, 5); b2.at(f2, 7, 5); b2.big(f1); b2.big(f2);
  const want = b2.C.forecast(b2.st, ro, f1).a.critDmg;
  const r2 = b2.C.useTech(b2.st, s2, 'C15', { x: 6, y: 5 }, ro);
  assert.ok(r2.steps[0].crit); assert.equal(r2.steps[0].dmg, want); assert.equal(r2.steps[0].att, ro);
  assert.equal(f2.hp, 300 - sureDmg(b2, s2, f2, 1));
});

test('双花の剣舞: 2人が交互に2回ずつ75%。倒れたら残りを省く', () => {
  const b = battle(), l = b.unit('lilia'), ro = b.unit('rosa'), e = b.enemies()[0];
  b.only([l, ro, e]); b.at(l, 5, 5); b.at(ro, 5, 6); b.at(e, 6, 5); b.big(e);
  const r = b.C.useTech(b.st, l, 'C05', { x: 6, y: 5 }, ro);
  assert.deepEqual(r.steps.map((s: any) => s.att), [l, ro, l, ro]);
  assert.equal(r.steps[0].dmg, sureDmg(b, l, e, 0.75));
  const b2 = battle(), l2 = b2.unit('lilia'), r2 = b2.unit('rosa'), e2 = b2.enemies()[0];
  b2.only([l2, r2, e2]); b2.at(l2, 5, 5); b2.at(r2, 5, 6); b2.at(e2, 6, 5); e2.hp = sureDmg(b2, l2, e2, 0.75) + 1;
  assert.equal(b2.C.useTech(b2.st, l2, 'C05', { x: 6, y: 5 }, r2).steps.length, 2);
});

test('花露の便り・春風の花園: 回復量と範囲。負傷者がいなければ使えない', () => {
  const b = battle(), m = b.unit('mina'), er = b.unit('eris'), l = b.unit('lilia'), f = b.unit('fiona'), e = b.enemies()[0];
  b.only([m, er, l, f, e]); b.at(m, 5, 5); b.at(er, 5, 6); b.at(l, 9, 5); b.at(f, 9, 6); b.at(e, 14, 9);
  assert.ok(!b.opt(m, 'C06')); assert.ok(!b.opt(er, 'C11', 5, 6) || true);
  l.hp = 1; f.hp = 1;
  const r = b.C.useTech(b.st, er, 'C06', { x: 9, y: 5 }, m);
  assert.equal(l.hp, l.maxhp); assert.equal(f.hp, 1 + Math.ceil(f.maxhp * 0.5));
  assert.ok(r.exp && r.exp.unit === er); // 経験値は操作した人
  const b2 = battle(), er2 = b2.unit('eris'), s2 = b2.unit('serena'), l2 = b2.unit('lilia'), g = b2.enemies()[0];
  b2.only([er2, s2, l2, g]); b2.at(er2, 5, 5); b2.at(s2, 5, 6); b2.at(l2, 9, 5); b2.at(g, 14, 9);
  assert.ok(!b2.opt(er2, 'C11')); l2.hp = 1;
  b2.C.useTech(b2.st, s2, 'C11', { x: 5, y: 5 }, er2); assert.equal(l2.hp, 1 + Math.ceil(l2.maxhp * 0.6));
});

test('盾越しの流星・星火の雨: 射程と倍率、空きマスを中心にした3×3', () => {
  const b = battle(), m = b.unit('mina'), f = b.unit('fiona'), e = b.enemies()[0];
  b.only([m, f, e]); b.at(m, 5, 5); b.at(f, 5, 6); b.at(e, 11, 5); b.big(e);
  const r = b.C.useTech(b.st, f, 'C07', { x: 11, y: 5 }, m); assert.equal(r.steps[0].att, m); assert.equal(r.steps[0].dmg, sureDmg(b, m, e, 1.8));
  b.at(e, 6, 5); m.artUsed = f.artUsed = false; assert.ok(!b.opt(m, 'C07')); // 1マスは届かない
  const b2 = battle(), m2 = b2.unit('mina'), s2 = b2.unit('serena'), es = b2.enemies();
  b2.only([m2, s2, es[0], es[1]]); b2.at(m2, 5, 5); b2.at(s2, 5, 6); b2.at(es[0], 8, 4); b2.at(es[1], 10, 6); b2.big(es[0]); b2.big(es[1]);
  const pk = b2.opt(m2, 'C08').picks.find((p: any) => p.x === 8 && p.y === 5); assert.ok(pk && !pk.unit);
  const w = sureDmg(b2, m2, es[0], 0.5) + sureDmg(b2, s2, es[0], 0.5);
  b2.C.useTech(b2.st, m2, 'C08', { x: 8, y: 5 }, s2);
  assert.equal(es[0].hp, 300 - w); assert.equal(es[1].hp, 300); // (10,6) は3×3の外
});

test('風舞う紅椿: ミーナ100%とローザの必ず必殺。攻撃後にローザが再移動', () => {
  const b = battle(), m = b.unit('mina'), ro = b.unit('rosa'), e = b.enemies()[0];
  b.only([m, ro, e]); b.at(m, 5, 6); b.at(ro, 5, 5); b.at(e, 6, 5); b.big(e);
  const r = b.C.useTech(b.st, m, 'C09', { x: 6, y: 5 }, ro);
  assert.ok(r.steps[1].crit); assert.equal(r.canto, ro); assert.equal(ro.canto, 2);
  b.C.useCanto(b.st, ro, 5, 5); assert.equal(ro.canto, undefined);
});

test('白百合の聖域・椿の見守る庭: 回復と守り。負傷者がいなくても使える。ローザはエリスへの攻撃を必ず回避', () => {
  const b = battle(), er = b.unit('eris'), f = b.unit('fiona'), e = b.enemies()[0];
  b.only([er, f, e]); b.at(er, 5, 5); b.at(f, 5, 6); b.at(e, 12, 9);
  assert.ok(b.opt(er, 'C10')); b.C.useTech(b.st, er, 'C10', { x: 5, y: 5 }, f); assert.equal(f.bulwark, true);
  const b2 = battle(), er2 = b2.unit('eris'), ro = b2.unit('rosa'), g = b2.enemies()[0];
  b2.only([er2, ro, g]); b2.at(er2, 5, 5); b2.at(ro, 5, 6); b2.at(g, 4, 5); b2.big(g, 999);
  b2.C.useTech(b2.st, ro, 'C12', { x: 5, y: 5 }, er2);
  b2.st.phase = 'enemy';
  const hp0 = ro.hp, r = b2.C.resolveCombat(b2.st, g, er2);
  assert.equal(r.defender, ro); assert.equal(ro.hp, hp0);
  assert.ok(b2.st.log.some((x: any) => x.type === 'cover' && x.art === '椿の見守る庭'));
  // ローザは自分の反撃射程の内でだけ反撃する(ここは2マス)
  assert.ok(!r.events.some((v: any) => v.att === ro));
});

test('紅蓮の城壁・白百合と紅椿: 特殊反撃はフィオナの反撃と置き換え、1回の攻撃に1回。担当者が倒れたらフィオナが反撃', () => {
  const b = battle(), f = b.unit('fiona'), s = b.unit('serena'), l = b.unit('lilia'), e = b.enemies()[0];
  b.only([f, s, l, e]); b.at(f, 5, 5); b.at(s, 5, 6); b.at(l, 4, 5); b.at(e, 6, 5); b.big(e, 999);
  b.C.useTech(b.st, f, 'C13', { x: 5, y: 5 }, s);
  b.st.phase = 'enemy';
  const r = b.C.resolveCombat(b.st, e, l); // リリアへの攻撃をフィオナがかばい、セレナが反撃
  assert.equal(r.defender, f);
  const cs = r.events.filter((v: any) => v.role === 'counter' || v.role === 'counterFollow');
  assert.equal(cs.length, 1); assert.equal(cs[0].att, s); assert.ok(cs[0].hit);
  assert.ok(b.st.log.some((x: any) => x.type === 'artCounter'));
  s.alive = false;
  const r2 = b.C.resolveCombat(b.st, e, f);
  assert.ok(r2.events.some((v: any) => v.att === f && v.role === 'counter'));
  // 白百合と紅椿: ローザ(反撃射程1)の隣にいる敵だけに特殊反撃が届く。ここではリリアを狙った敵(ローザの隣)を、フィオナがかばう
  const b2 = battle(), f2 = b2.unit('fiona'), ro = b2.unit('rosa'), l2 = b2.unit('lilia'), g = b2.enemies()[0];
  b2.only([f2, ro, l2, g]); b2.at(f2, 5, 5); b2.at(ro, 5, 6); b2.at(l2, 4, 5); b2.at(g, 4, 6); b2.big(g, 999);
  b2.C.useTech(b2.st, ro, 'C14', { x: 5, y: 5 }, f2); b2.st.phase = 'enemy';
  const r3 = b2.C.resolveCombat(b2.st, g, l2), c = r3.events.find((v: any) => v.role === 'counter');
  assert.equal(r3.defender, f2); assert.equal(c.att, ro); assert.ok(c.crit);
  // フィオナの正面(ローザから2マス)の敵には届かず、フィオナの通常の反撃になる
  b2.at(g, 6, 5); const r4 = b2.C.resolveCombat(b2.st, g, f2);
  assert.equal(r4.events.find((v: any) => v.role === 'counter').att, f2);
});

test('合体奥義の防御は守りの交代より先。かばった人からさらにかばうことはない', () => {
  const b = battle({ ...NEW, guardSwap: true }), er = b.unit('eris'), ro = b.unit('rosa'), f = b.unit('fiona'), e = b.enemies()[0];
  b.only([er, ro, f, e]); b.at(er, 5, 5); b.at(ro, 5, 6); b.at(f, 5, 7); b.at(e, 4, 5); b.big(e, 999);
  b.C.useTech(b.st, er, 'C12', { x: 5, y: 5 }, ro);
  f.bulwark = true; // フィオナ(ローザの隣)が白百合の効果中でも、ローザへ回ってきた攻撃を、さらにフィオナがかばうことはない
  b.st.phase = 'enemy';
  for (let i = 0; i < 20; i++) { const r = b.C.resolveCombat(b.st, e, er); assert.equal(r.defender, ro); }
  assert.ok(!b.st.log.some((x: any) => x.type === 'cover' && x.swap));
});

test('予測と実際の結果が一致する(全ての技)', () => {
  const tried = new Set<string>();
  const perms: string[][] = [], ids0 = ['lilia', 'mina', 'eris', 'fiona', 'serena', 'rosa'];
  const permute = (a: string[], k: number) => { if (k === a.length) { perms.push([...a]); return; } for (let i = k; i < a.length; i++) { [a[k], a[i]] = [a[i], a[k]]; permute(a, k + 1); [a[k], a[i]] = [a[i], a[k]]; } };
  permute(ids0, 0);
  for (let seed = 1; seed <= 30; seed++) {
    // 味方は 3×2 のかたまり(並びを変えて15組の隣り合いを作る)、敵はその周り
    const b = battle(NEW, 5, seed), us = perms[(seed * 23) % perms.length].map(b.unit), es = b.enemies().slice(0, 6);
    b.only([...us, ...es]);
    us.forEach((u: any, i: number) => { b.at(u, 3 + (i % 3), 4 + Math.floor(i / 3)); u.hp = Math.max(1, u.maxhp - 5 - (seed % 7)); });
    [[6, 4], [6, 5], [2, 4], [2, 5], [4, 3], [4, 6]].forEach(([x, y], i) => { if (es[i]) { b.at(es[i], x, y); es[i].hp = es[i].maxhp; } });
    us[3].acted = true; // 号令の相手
    for (const u of us) for (const o of b.C.techOptions(b.st, u)) for (const pk of o.picks.slice(0, 3)) {
      const snap = JSON.stringify(b.st.units.map((x: any) => [x.hp, x.x, x.y, x.acted, x.artUsed, x.alive]));
      const pv = b.C.previewTech(b.st, u, o.def.id, pk, o.partner);
      assert.equal(JSON.stringify(b.st.units.map((x: any) => [x.hp, x.x, x.y, x.acted, x.artUsed, x.alive])), snap, '予測で盤面が変わらない');
      const save = b.st.units.map((x: any) => ({ ...x })), rs = b.st.rng.getState(), ll = b.st.log.length;
      const r = b.C.useTech(b.st, u, o.def.id, pk, o.partner);
      assert.deepEqual(pv.steps.map((s: any) => [s.k, s.dmg, s.amt, s.kill, s.att && s.att.uid, (s.tgt || s.unit) && (s.tgt || s.unit).uid]),
        r.steps.map((s: any) => [s.k, s.dmg, s.amt, s.kill, s.att && s.att.uid, (s.tgt || s.unit) && (s.tgt || s.unit).uid]), o.def.id);
      tried.add(o.def.id);
      b.st.units.forEach((x: any, i: number) => { for (const k of Object.keys(x)) delete x[k]; Object.assign(x, save[i]); }); b.st.rng.setState(rs); b.st.log.length = ll;
    }
  }
  assert.ok(tried.size >= 15, [...tried].join());
  assert.ok(Object.keys(TECH2).length === 21);
});

// ---------- 1戦闘を通しで(AI-B 人間版) ----------
import { createRequire } from 'node:module';
import path from 'node:path';
import { runStage, validate as validate2 } from '../src/engine/index.ts';
import { createLegacyGlobal } from '../tools/lab/compat/legacy-global.ts';
const TW = JSON.parse(readFileSync('../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8_teamwork.json', 'utf8'));
const ART2CFG = JSON.parse(readFileSync('../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8_art2.json', 'utf8'));
const HUMAN = path.resolve(import.meta.dirname, '../tools/balance/ai/ai_b_human.cjs');
function aiBattle(cfg: any, stage: number, seed: number) {
  const S = createLegacyGlobal() as any; S.Config.apply(validate2(json(cfg)).cfg);
  const engine = S.engine(), ai = createRequire(import.meta.url)(HUMAN)(S, {});
  const st = runStage(engine, stage, engine.core.standardRoster(stage), seed, 'chapter', ai.playerTurn) as any;
  return { st, sig: JSON.stringify([st.result, st.turn, st.units.map((u: any) => [u.id, u.hp, u.x, u.y, u.alive, u.lv, u.exp]), st.log.length, st.rng()]) };
}

test('通しの戦闘: 改訂版が OFF(false)なら、項目が無い設定と結果・乱数が同じ(AI-B 人間版)', () => {
  for (const stage of [4, 8]) {
    const off = json(TW); Object.assign(off.rules, { art2: false, combo2: false });
    assert.equal(aiBattle(off, stage, 11).sig, aiBattle(TW, stage, 11).sig, `第${stage + 1}話`);
  }
});

test('通しの戦闘: 改訂版 ON でも同じシードなら同じ結果。技を使い、使った回数は1人1回まで', () => {
  let used = 0;
  for (const stage of [5, 9, 13]) {
    const a = aiBattle(ART2CFG, stage, 11), b = aiBattle(ART2CFG, stage, 11);
    assert.equal(a.sig, b.sig);
    const techs = a.st.log.filter((l: any) => l.type === 'tech');
    used += techs.length;
    const per = new Map<number, number>();
    for (const t of techs) for (const uid of [t.unit, t.partner].filter((v: any) => v !== undefined)) per.set(uid, (per.get(uid) || 0) + 1);
    for (const [uid, n] of per) assert.ok(n <= 1, `uid ${uid} が ${n} 回`);
    // 旧版の奥義・合体奥義は使われない
    assert.ok(!a.st.log.some((l: any) => l.type === 'art' || l.type === 'combo'));
  }
  assert.ok(used > 0, 'AI が改訂版の技を使う');
});

test('保存して戻す: 技の効果(構え・かばう・特殊反撃)は JSON で写しても同じ結果になる', () => {
  const b = battle(), ro = b.unit('rosa'), er = b.unit('eris'), f = b.unit('fiona'), s = b.unit('serena'), e = b.enemies()[0];
  b.only([ro, er, f, s, e]); b.at(er, 5, 5); b.at(ro, 5, 6); b.at(f, 8, 8); b.at(s, 8, 9); b.at(e, 4, 5); b.big(e, 999);
  b.C.useTech(b.st, ro, 'C12', { x: 5, y: 5 }, er);
  const save = JSON.stringify({ units: b.st.units, rng: b.st.rng.getState() });
  b.st.phase = 'enemy';
  const r1 = b.C.resolveCombat(b.st, e, er).events.map((v: any) => [v.att.uid, v.hit, v.dmg]);
  const d = JSON.parse(save); b.st.units = d.units; b.st.rng.setState(d.rng);
  const e2 = b.st.units.find((u: any) => u.uid === e.uid), er2 = b.st.units.find((u: any) => u.uid === er.uid);
  const r2 = b.C.resolveCombat(b.st, e2, er2).events.map((v: any) => [v.att.uid, v.hit, v.dmg]);
  assert.deepEqual(r2, r1);
});

test('技で敵将を倒すと、その場で勝ちになる。技の後は同じ人も相方も技を選べない', () => {
  const b = battle(NEW, 4), m = b.unit('mina'), ro = b.unit('rosa'), boss = b.st.units.find((u: any) => u.boss); // 第5話は敵将の撃破で勝ち
  b.only([m, ro, boss]); b.at(m, 5, 5); b.at(ro, 5, 6); b.at(boss, 6, 6); boss.hp = 1;
  b.C.useTech(b.st, m, 'C09', { x: 6, y: 6 }, ro);
  assert.equal(boss.alive, false); assert.equal(b.C.outcome(b.st), 'win');
  assert.equal(b.C.techOptions(b.st, m).length, 0); assert.equal(b.C.techOptions(b.st, ro).length, 0);
  assert.throws(() => b.C.useTech(b.st, m, 'meteor2', { x: 6, y: 6 }));
});

test('効果は次の味方フェイズの始めに消え、再移動の権利も残らない', () => {
  const b = battle(), f = b.unit('fiona'), s = b.unit('serena'), m = b.unit('mina'), e = b.enemies()[0];
  b.only([f, s, m, e]); b.at(f, 5, 5); b.at(s, 5, 6); b.at(m, 4, 8); b.at(e, 5, 9); b.big(e);
  b.C.useTech(b.st, f, 'C13', { x: 5, y: 5 }, s);
  b.C.useTech(b.st, m, 'meteor2', { x: 5, y: 9 }); // 再移動しないまま
  assert.equal(m.canto, 2);
  b.C.startPhase(b.st, 'player');
  assert.equal(f.bulwark, false); assert.equal(f.bulwarkCounter, undefined); assert.equal(m.canto, undefined);
  assert.throws(() => b.C.useCanto(b.st, m, 4, 7));
});

test('再移動は行動の終わり(endAction)で消える。地形の移動コスト・進入不可に従う', () => {
  const b = battle(), m = b.unit('mina'), e = b.enemies()[0];
  b.only([m, e]); b.at(m, 5, 5); b.at(e, 8, 5); b.big(e);
  b.st.stage = { ...b.st.stage, map: b.st.stage.map.map((row: string, y: number) => (y === 4 ? row.slice(0, 5) + '#' + row.slice(6) : row)) };
  b.C.useTech(b.st, m, 'meteor2', { x: 8, y: 5 });
  const t = b.C.cantoTiles(b.st, m);
  assert.ok(!t.some((p: any) => p.x === 5 && p.y === 4), '進入不可のマスには行けない');
  b.C.endAction(b.st, m, 'art'); assert.equal(m.canto, undefined);
});
