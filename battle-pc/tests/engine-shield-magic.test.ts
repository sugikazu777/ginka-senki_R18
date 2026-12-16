/**
 * 大盾(shield)の「魔法を受けた時の発動率」(passive.magicChance)の検査。
 *  - 設定しなければ、今までどおり(物理も魔法も chance)
 *  - 設定すると、魔法の攻撃にだけ magicChance を使う(物理は chance のまま)
 *  - 設定画面の説明文と、設定の入力検査
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEngine, passiveDesc, validate } from '../src/engine/index.ts';

const V8 = JSON.parse(readFileSync('../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8.json', 'utf8'));
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/* eslint-disable @typescript-eslint/no-explicit-any */
// 第6話の盤面でフィオナを、魔法(または物理)の敵に何度も攻撃させ、大盾の発動率を数える
function shieldRate(shield: Record<string, number>, magic: boolean): number {
  const cfg = json(V8); Object.assign(cfg.chars.fiona.passive, shield);
  const C = createEngine(cfg).core as any;
  const roster = C.standardRoster(5), st = C.createBattle(5, roster, 7);
  const f = st.units.find((u: any) => u.id === 'fiona'), e = st.units.find((u: any) => u.team === 'enemy');
  e.weapon = { ...e.weapon, magic, hit: 300 }; e.pow = 99; f.spd = 0; // 必ず当たり、必ずダメージが出る
  e.x = f.x; e.y = f.y + 1; if (C.terrain(st, e.x, e.y).cost >= 99) e.y = f.y - 1;
  let hits = 0, shields = 0;
  for (let i = 0; i < 2000; i++) {
    f.hp = f.maxhp = 999; e.hp = e.maxhp = 999; f.alive = e.alive = true;
    for (const ev of C.resolveCombat(st, e, f).events) if (ev.tgt === f && ev.hit) { hits++; if (ev.shield) shields++; }
  }
  return (100 * shields) / hits;
}

test('magicChance を設定しなければ、大盾は物理にも魔法にも同じ確率(今までどおり)', () => {
  const phys = shieldRate({}, false), mag = shieldRate({}, true);
  assert.ok(Math.abs(phys - 30) < 4, `物理 ${phys}`); assert.ok(Math.abs(mag - 30) < 4, `魔法 ${mag}`);
});

test('magicChance を設定すると、魔法の攻撃にだけその確率を使う', () => {
  assert.ok(Math.abs(shieldRate({ magicChance: 80 }, true) - 80) < 4);
  assert.ok(Math.abs(shieldRate({ magicChance: 80 }, false) - 30) < 4);
  assert.equal(shieldRate({ chance: 0, magicChance: 100 }, true), 100);
  assert.equal(shieldRate({ chance: 0, magicChance: 100 }, false), 0);
});

test('説明文と入力検査', () => {
  assert.equal(passiveDesc({ id: 'shield', chance: 30, reduce: 50 }), '30%の確率で受けるダメージを50%軽減');
  assert.equal(passiveDesc({ id: 'shield', chance: 30, magicChance: 80, reduce: 50 }), '30%の確率(魔法は80%)で受けるダメージを50%軽減');
  const ok = json(V8); ok.chars.fiona.passive.magicChance = 80;
  assert.equal(validate(ok).ok, true);
  const bad = json(V8); bad.chars.fiona.passive.magicChance = 120;
  const v = validate(bad); assert.equal(v.ok, false); assert.match(v.errors.join('\n'), /magicChance/);
});
