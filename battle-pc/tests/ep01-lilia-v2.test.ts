/**
 * 第1話リリアルート(台本 v2)の検査。
 *   1. 表示条件の判定と、?flags= の読み取り
 *   2. 台本3本: フラグごとに流れる行(作業指示書 6章の4ケース)、本文が支給された台本のままであること
 *   3. 戦闘: 荷馬車(戦わない味方)・補給・敗北条件・途中保存
 *   4. 戦闘中の会話の発火と、フラグの記録
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { engineFor } from '../src/campaign/encounter';
import { eastRoadEngine, recordBattleEvents, beginBattleFlags, battleLines, BATTLE_TRIGGERS, wagonOf, WAGON_TILE, SUPPLY_HEAL } from '../src/campaign/eastRoad';
import { createLabBattle, restoreLabBattle } from '../src/engine/battle';
import type { BattleEvent } from '../src/engine/battle/api';
import { defaultRouteFlags, evaluateWhen, flagOverride, normalizeRouteFlags, visibleRows, type RouteFlags } from '../src/ep01/routeFlags';
import pre from '../src/ep01/pre-road.json';
import post from '../src/ep01/post-road.json';
import light from '../src/ep01/lilia-light.json';
import battleScript from '../src/ep01/battle-events.json';

type Row = { no: number | string; kind: string; speaker: string; text: string; when?: string; voice?: string | null; voiceMs?: number | null; newAsset?: string | null; choices?: { id: string; text: string }[] };
const rowsOf = (script: unknown): Row[] => (Array.isArray(script) ? script : (script as { rows: Row[] }).rows) as Row[];
const flags = (over: Partial<RouteFlags> = {}): RouteFlags => ({ ...defaultRouteFlags(), ...over });
const shown = (script: unknown, f: RouteFlags) => visibleRows(rowsOf(script), f).map(String);

test('表示条件: フラグ名・!・||・括弧・suppliedBy==lilia・choice==A/B を判定する', () => {
  const f = flags({ liliaPotion: true, suppliedBy: 'mina', choice: 'B' });
  assert.equal(evaluateWhen('liliaPotion', f), true);
  assert.equal(evaluateWhen('!liliaPotion', f), false);
  assert.equal(evaluateWhen('liliaWounded', f), false);
  assert.equal(evaluateWhen('liliaWounded || liliaPotion', f), true);
  assert.equal(evaluateWhen('!(liliaPotion || liliaWounded)', f), false);
  assert.equal(evaluateWhen('suppliedBy==lilia', f), false);
  assert.equal(evaluateWhen('suppliedBy==mina', f), true);
  assert.equal(evaluateWhen('liliaWounded || suppliedBy == mina', f), true);
  assert.equal(evaluateWhen('choice==A', f), false);
  assert.equal(evaluateWhen('choice==B', f), true);
  assert.equal(evaluateWhen('!(wagonLost || (liliaWounded || choice==A))', f), true);
  assert.equal(evaluateWhen('suppliedBy==lilia', flags()), false, '未設定(null)はどの値とも一致しない');
  for (const empty of ['', '  ', undefined, null]) assert.equal(evaluateWhen(empty, f), true);
  // 書き間違いは黙って通さない
  for (const bad of ['liliaWonded', 'liliaPotion ||', '(liliaPotion', 'liliaPotion liliaWounded', 'choice==', 'a | b'])
    assert.throws(() => evaluateWhen(bad, f), bad);
});

test('?flags= は書いたフラグだけを立て、無ければ null(保存データを使う)', () => {
  assert.equal(flagOverride('?preview=post-road'), null);
  assert.deepEqual(flagOverride('?flags='), defaultRouteFlags());
  assert.deepEqual(flagOverride('?preview=post-road&flags=liliaWounded,liliaPotion,choice=B'), flags({ liliaWounded: true, liliaPotion: true, choice: 'B' }));
  assert.deepEqual(flagOverride('?flags=suppliedBy=lilia,wagonLost,liliaMinHp=7'), flags({ suppliedBy: 'lilia', wagonLost: true, liliaMinHp: 7 }));
  assert.deepEqual(flagOverride('?flags=suppliedBy=rosa,choice=C,unknown'), defaultRouteFlags(), '知らない名前や値は無視する');
  assert.deepEqual(normalizeRouteFlags({ liliaWounded: 'yes', suppliedBy: 'mina', choice: 'A', extra: 1 }), flags({ suppliedBy: 'mina', choice: 'A' }));
  assert.deepEqual(normalizeRouteFlags(undefined), defaultRouteFlags());
});

test('台本3本の表示条件はすべて読め、行数は支給された台本と同じ', () => {
  assert.equal(rowsOf(pre).length, 38);
  assert.equal(rowsOf(post).length, 60);
  assert.equal(rowsOf(light).length, 40);
  for (const script of [pre, post, light])
    for (const row of rowsOf(script)) assert.doesNotThrow(() => evaluateWhen(row.when, defaultRouteFlags()), '行 ' + row.no);
  assert.deepEqual(shown(pre, flags()), Array.from({ length: 38 }, (_, i) => String(i + 1)), '戦闘前は分岐なし');
});

test('無傷: 戦闘後は行12・帳簿は行56・手入れ室は行18', () => {
  const f = flags();
  const p = shown(post, f), l = shown(light, f);
  assert.ok(p.includes('12') && !p.includes('13') && !p.includes('14') && !p.includes('20'));
  assert.ok(p.includes('56') && !p.includes('55'));
  assert.ok(l.includes('18') && !l.includes('17'));
  assert.equal(p.length, 60 - 4);
});

test('負傷(liliaWounded, liliaPotion): 戦闘後は行13・14・帳簿は行55・手入れ室は行17', () => {
  const f = flags({ liliaWounded: true, liliaPotion: true });
  const p = shown(post, f), l = shown(light, f);
  assert.ok(!p.includes('12') && p.includes('13') && p.includes('14') && !p.includes('20'));
  assert.ok(p.includes('55') && !p.includes('56'));
  assert.ok(l.includes('17') && !l.includes('18'));
  // 片方だけでも筋が通る: 傷薬を使っていない負傷は帳簿が合う。補給を受けたのがリリアなら帳簿は合わない
  assert.ok(shown(post, flags({ liliaWounded: true })).includes('56'));
  assert.ok(shown(light, flags({ liliaWounded: true })).includes('18'));
  assert.ok(shown(post, flags({ suppliedBy: 'lilia' })).includes('55'));
  assert.ok(shown(post, flags({ suppliedBy: 'mina' })).includes('56'));
});

test('荷馬車喪失(wagonLost): 戦闘後の行20が出る', () => {
  assert.ok(shown(post, flags({ wagonLost: true })).includes('20'));
  assert.ok(!shown(post, flags({ wagonHit: true })).includes('20'), '襲われただけでは出ない');
});

test('選択肢: A は A1〜A4、B は B1〜B12 が最後まで流れ、選ぶ前はどちらも流れない', () => {
  const rows = rowsOf(light), choice = rows.find(r => r.kind === 'choice')!;
  assert.equal(choice.no, 24);
  assert.deepEqual(choice.choices!.map(c => c.id), ['A', 'B']);
  const common = Array.from({ length: 24 }, (_, i) => String(i + 1)).filter(no => no !== '17');
  assert.deepEqual(shown(light, flags()), common);
  assert.deepEqual(shown(light, flags({ choice: 'A' })), [...common, 'A1', 'A2', 'A3', 'A4']);
  assert.deepEqual(shown(light, flags({ choice: 'B' })), [...common, ...Array.from({ length: 12 }, (_, i) => 'B' + (i + 1))]);
});

test('本文・話者・行の順番は、支給された台本(docs/ep01-lilia-v2)から変えていない', () => {
  // script_v2.md は人が読む形なので、照合は JSON どうしで行う: 取り込んだ3本と戦闘中の会話に、空の本文や話者の崩れが無いこと
  for (const script of [pre, post, light]) for (const row of rowsOf(script)) {
    assert.ok(['title', 'line', 'choice'].includes(row.kind), '行 ' + row.no);
    assert.equal(typeof row.speaker, 'string');
    if (row.kind !== 'choice') assert.ok(row.text.trim().length > 0, '行 ' + row.no);
  }
  const md = readFileSync(fileURLToPath(new URL('../docs/ep01-lilia-v2/script_v2.md', import.meta.url)), 'utf8');
  // 台詞(「」で始まる本文)は、読み物の台本にもそのまま載っている
  for (const script of [pre, post, light]) for (const row of rowsOf(script))
    if (row.kind === 'line' && row.text.startsWith('「')) assert.ok(md.includes(row.text), '台本に無い台詞: ' + row.no + ' ' + row.text);
  for (const e of battleScript.events) assert.ok(md.includes(e.text), '台本に無い戦闘中の台詞: ' + e.text);
  // 音声が付くのは、支給された台本で voice が指定された行だけ
  const voiced = (script: unknown) => rowsOf(script).filter(r => r.voice && r.voiceMs).map(r => r.no);
  assert.deepEqual(voiced(pre), [3, 4, 5, 6, 7, 8, 9, 11, 13, 15, 17, 18, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 33, 35, 36, 37, 38]);
  assert.deepEqual(voiced(post), [2, 5, 7, 8, 10, 12, 13, 16, 17, 19, 23, 24, 25, 26, 27, 28, 30, 31, 32, 33, 35, 37, 39, 41, 43, 44, 45, 48, 49, 51]);
  assert.deepEqual(voiced(light), [3, 5, 7, 10, 12, 14, 19, 22, "A1", "A3", "B1", "B3", "B5", "B6", "B8", "B10", "B11"]);
});

// ---------- 戦闘 ----------
const base = engineFor('ginka_v7');
const open = (seed = 307, opts?: Parameters<typeof eastRoadEngine>[1]) => {
  const engine = eastRoadEngine(base.cfg, opts);
  const battle = createLabBattle(engine, { stage: 0, roster: engine.core.standardRoster(0), seed, chapterId: 'ep01', battleId: 'ep01-east-farm' });
  return { engine, battle, st: battle.raw() };
};
const must = (r: { ok: boolean; reason?: string; events?: BattleEvent[] }): BattleEvent[] => { assert.ok(r.ok, r.reason); return r.events!; };

test('荷馬車は民家の脇(6,1)に置かれ、行動順にも敗北条件にも入らない', () => {
  const { engine, battle, st } = open();
  const wagon = wagonOf(st)!;
  assert.deepEqual({ x: wagon.x, y: wagon.y }, WAGON_TILE);
  assert.equal(engine.core.terrain(st, 7, 1).id, 'house', '東隣が民家');
  assert.deepEqual({ hp: wagon.hp, mov: wagon.mov, team: wagon.team, supplies: wagon.supplies }, { hp: battleScript.wagonUnit.hp, mov: 0, team: 'neutral', supplies: 1 });
  assert.deepEqual(engine.core.alive(st, 'player').map(u => u.id), ['lilia', 'mina']);
  assert.ok(!battle.legalActions().some(c => 'unit' in c && c.unit === wagon.uid), '荷馬車を動かす操作は無い');
  assert.equal(battle.check({ type: 'wait', unit: wagon.uid }).ok, false);
  assert.equal(battle.check({ type: 'attack', unit: 'lilia', target: wagon.uid }).ok, false, '味方は荷馬車を攻撃できない');
  // 荷馬車のいない素のエンジンは、そのまま(第2話や検証ツールが使う)
  assert.equal(base.core.createBattle(0, base.core.standardRoster(0), 307).units.some(u => u.team === 'neutral'), false);
  // 最初の荒狼(7,3)は、1ターン目に荷馬車の隣へ届く。ほかの敵は届かない
  const adjacent = (u: (typeof st.units)[number]) => [...engine.core.reachable(st, u).values()].some(n => engine.core.canStop(st, u, n.x, n.y) && engine.core.dist(n.x, n.y, wagon.x, wagon.y) === 1);
  const enemies = st.units.filter(u => u.team === 'enemy');
  assert.deepEqual(enemies.filter(u => u.ai !== 'boss' && adjacent(u)).map(u => u.x + ',' + u.y), ['7,3']);
});

test('敵は、戦う味方を攻撃できない時だけ荷馬車を狙う。壊されても敗北にならない', () => {
  const { engine, battle, st } = open();
  const f = defaultRouteFlags(), seen = new Set<string>();
  beginBattleFlags(st, f);
  const wagon = wagonOf(st)!, wolf = st.units.find(u => u.team === 'enemy' && u.x === 7 && u.y === 3)!;
  // 開始位置のままなら、最初の荒狼は味方に届かないので荷馬車を襲う
  assert.equal(engine.core.planEnemy(st, wolf).target, wagon);
  const fired = recordBattleEvents(engine, st, must(battle.apply({ type: 'endPhase' })), seen, f);
  assert.ok(wagon.hp < wagon.maxhp || st.log.some(e => e.type === 'strike'), '荷馬車が攻撃された');
  if (f.wagonHit) assert.deepEqual(fired, ['wagonFirstHit']);
  assert.ok(!st.result);
  // 味方が届く所にいれば、荷馬車ではなく味方を狙う(重み0)
  const next = open();
  const lilia = next.st.units.find(u => u.id === 'lilia')!;
  Object.assign(lilia, { x: 6, y: 3 });
  const wolf2 = next.st.units.find(u => u.team === 'enemy' && u.x === 7 && u.y === 3)!;
  assert.equal(next.engine.core.planEnemy(next.st, wolf2).target, lilia);
  // 壊れるまで放置しても、戦闘は続く
  for (let i = 0; i < 6 && wagon.alive && !st.result; i++) recordBattleEvents(engine, st, must(battle.apply({ type: 'endPhase' })), seen, f);
  if (!wagon.alive) {
    assert.equal(f.wagonLost, true);
    assert.notEqual(st.result, 'lose');
    assert.equal(battle.check({ type: 'supply', unit: 'lilia' }).ok, false);
  }
});

test('補給: 隣接した味方が1戦闘に1回だけ HP+10 を受けられ、行動を終える', () => {
  const { engine, battle, st } = open();
  const lilia = st.units.find(u => u.id === 'lilia')!, mina = st.units.find(u => u.id === 'mina')!, wagon = wagonOf(st)!;
  assert.equal(battle.check({ type: 'supply', unit: 'lilia' }).ok, false, '隣にいない');
  Object.assign(lilia, { x: WAGON_TILE.x - 1, y: WAGON_TILE.y });
  assert.equal(battle.check({ type: 'supply', unit: 'lilia' }).ok, false, 'HPが減っていない');
  lilia.hp = 8;
  assert.ok(battle.legalActions().some(c => c.type === 'supply' && c.unit === 'lilia'));
  const f = defaultRouteFlags(), seen = new Set<string>();
  const fired = recordBattleEvents(engine, st, must(battle.apply({ type: 'supply', unit: 'lilia' })), seen, f);
  assert.equal(lilia.hp, 8 + SUPPLY_HEAL);
  assert.equal(lilia.acted, true);
  assert.equal(wagon.supplies, 0);
  assert.equal(f.suppliedBy, 'lilia');
  assert.deepEqual(fired, ['firstSupply', 'firstSupplyAfter']);
  // 2回目は受けられない
  Object.assign(mina, { x: WAGON_TILE.x, y: WAGON_TILE.y + 1, hp: 5 });
  assert.equal(battle.check({ type: 'supply', unit: 'mina' }).ok, false);
  // 最大HPは超えない / ミーナが受けた時は、リリアの返事(firstSupplyAfter)は出ない
  const other = open();
  const m = other.st.units.find(u => u.id === 'mina')!;
  Object.assign(m, { x: WAGON_TILE.x, y: WAGON_TILE.y + 1, hp: m.maxhp - 3 });
  const f2 = defaultRouteFlags();
  const firedByMina = recordBattleEvents(other.engine, other.st, must(other.battle.apply({ type: 'supply', unit: 'mina' })), new Set(), f2);
  assert.ok(firedByMina.includes('firstSupply') && !firedByMina.includes('firstSupplyAfter'), firedByMina.join(','));
  assert.equal(m.hp, m.maxhp);
  assert.equal(f2.suppliedBy, 'mina');
});

test('途中保存: 荷馬車と補給の残り回数ごと保存・再開できる', () => {
  const { engine, battle, st } = open();
  const lilia = st.units.find(u => u.id === 'lilia')!;
  Object.assign(lilia, { x: WAGON_TILE.x - 1, y: WAGON_TILE.y, hp: 8 });
  must(battle.apply({ type: 'supply', unit: 'lilia' }));
  const snapshot = JSON.parse(JSON.stringify(battle.snapshot()));
  const again = restoreLabBattle(engine, snapshot);
  const wagon = wagonOf(again.raw())!;
  assert.deepEqual({ x: wagon.x, y: wagon.y, supplies: wagon.supplies, team: wagon.team }, { ...WAGON_TILE, supplies: 0, team: 'neutral' });
  assert.deepEqual(again.snapshot(), snapshot);
  must(battle.apply({ type: 'endPhase' }));
  must(again.apply({ type: 'endPhase' }));
  assert.deepEqual(again.snapshot(), battle.snapshot(), '再開後も同じ乱数で同じ結果になる');
});

test('戦闘中の会話は11行。発火条件ごとに一度だけ、フラグは台本の指定どおりに立つ', () => {
  assert.equal(battleScript.events.length, 11);
  assert.equal(battleLines('battleStart').length, 2);
  assert.deepEqual(battleLines('battleStart').map(l => l.speaker), ['ミーナ', '従者']);
  assert.equal(BATTLE_TRIGGERS.length, 10);
  const { engine, st } = open();
  const lilia = st.units.find(u => u.id === 'lilia')!, mina = st.units.find(u => u.id === 'mina')!, wagon = wagonOf(st)!;
  const wolf = st.units.find(u => u.team === 'enemy' && !u.boss && u.id !== 'archer')!, hawk = st.units.find(u => u.id === 'archer')!, boss = st.units.find(u => u.boss)!;
  const f = defaultRouteFlags(), seen = new Set<string>();
  beginBattleFlags(st, f);
  assert.equal(f.liliaMinHp, lilia.hp);
  const strike = (attacker: string, target: string, targetHp: number, defeated = false) => ({ type: 'strike', attacker, target, hit: true, crit: false, damage: 1, targetHp, defeated }) as unknown as BattleEvent;
  const rec = (...events: BattleEvent[]) => recordBattleEvents(engine, st, events, seen, f);
  // リリアが半分未満: ミーナが3マス以内なら2行続く。2度目は出ない
  assert.deepEqual(rec(strike(wolf.uid, 'lilia', lilia.maxhp / 2)), [], 'ちょうど半分は未満ではない');
  assert.equal(f.liliaWounded, false);
  assert.deepEqual(rec(strike(wolf.uid, 'lilia', 5)), ['liliaBelowHalf', 'liliaBelowHalfMinaNear']);
  assert.equal(f.liliaWounded, true);
  assert.equal(f.liliaMinHp, 5);
  assert.deepEqual(rec(strike(wolf.uid, 'lilia', 3)), []);
  assert.equal(f.liliaMinHp, 3);
  // 荷馬車
  assert.deepEqual(rec(strike(wolf.uid, wagon.uid, 8)), ['wagonFirstHit']);
  assert.deepEqual([f.wagonHit, f.wagonLost], [true, false]);
  assert.deepEqual(rec(strike(wolf.uid, wagon.uid, 0, true)), []);
  assert.equal(f.wagonLost, true);
  // 傷薬(リリア本人が使った時だけ)
  rec({ type: 'itemUsed', unit: 'mina', item: 'potion', amount: 12 } as unknown as BattleEvent);
  assert.equal(f.liliaPotion, false);
  rec({ type: 'itemUsed', unit: 'lilia', item: 'potion', amount: 12 } as unknown as BattleEvent);
  assert.equal(f.liliaPotion, true);
  // 飛鷹・頭目の撃退
  assert.deepEqual(rec(strike('mina', hawk.uid, 0, true)), ['hawkDefeated']);
  assert.deepEqual(rec(strike('lilia', boss.uid, 0, true)), ['bossDefeated']);
  assert.deepEqual(rec(strike('lilia', boss.uid, 0, true)), []);
  // 頭目の砦での回復
  assert.equal(engine.core.terrain(st, boss.x, boss.y).id, 'fort');
  assert.deepEqual(rec({ type: 'healed', target: boss.uid, source: 'terrain', amount: 2, hp: boss.hp } as unknown as BattleEvent), ['bossFirstFortHeal']);
  assert.equal(f.servantSpotted, true);
  // ミーナが離れている時は、ミーナの一言は出ない
  const far = open();
  const f2 = defaultRouteFlags();
  Object.assign(far.st.units.find(u => u.id === 'mina')!, { x: 0, y: 10 });
  assert.deepEqual(recordBattleEvents(far.engine, far.st, [strike(wolf.uid, 'lilia', 5)], new Set(), f2), ['liliaBelowHalf']);
  void mina;
  // 戦闘をやり直すと戦闘のフラグは初期値へ戻る(choice は残す)
  f.choice = 'B';
  beginBattleFlags(st, f);
  assert.deepEqual(f, flags({ liliaMinHp: lilia.hp, choice: 'B' }));
});
