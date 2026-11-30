/**
 * 戦闘API(Phase 2)の検査:
 *  - lab ルールセット: 戦闘API経由で進めた結果が、Phase 1 の進行(campaign.ts の runStage)と同じログになる
 *  - 乱数状態を含む保存・復元
 *  - マップの大きさ・戦闘数・章と戦闘の対応の一般化
 *  - 戦闘規模の拡張(増援・同時出現数・防衛ターン・経験値)を派生定義で個別に変えられること
 *  - 読み取り専用の盤面、戦闘定義の検査、ADV へ渡す出来事とフラグ
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  BATTLES, CAMPAIGNS, applyVariant, battleOrder, checkCampaigns, createBattle, legacyParty, nextBattle, restoreBattle, validateBattleDef, validateCampaign,
  type BattleDef, type BattleEvent, type BattleVariant, type CampaignDef, type Command,
} from '../src/engine/battle/index.ts';
import { createLabBattle, restoreLabBattle, type LabBattle } from '../src/engine/battle/lab-rules.ts';
import { createCore, createEngine, createLab, makeRng, preset, runStage, seedFor, type BattleState, type Engine, type RosterEntry, type StageDef } from '../src/engine/index.ts';
import { createSimpleAi } from '../tools/lab/ai/simple.ts';
import { aggressivePolicy, autoplay, randomPolicy } from '../tools/battle/autoplay.ts';

const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const v3 = JSON.parse(readFileSync('src/engine/data/lab/ginka_patch_v3_fable_020.json', 'utf8'));
const variants: BattleVariant[] = JSON.parse(readFileSync('tools/battle/variants/scale-candidates.json', 'utf8')).variants;
const variant = (id: string) => variants.find((v) => v.id === id)!;
const strip = (st: BattleState) => ({ result: st.result, turn: st.turn, log: st.log, rng: st.rng.getState(), units: st.units.map((u) => ({ ...u, acted: false })), meta: { ...st.meta, startedAt: '', mode: '' } });

// ---------- lab ルールセット ----------
test('lab: 簡易AIを戦闘API経由で動かしても、Phase 1 の進行(runStage)と同じログ・乱数状態・結果になる(途中の保存→復元をはさむ)', () => {
  const engine = createEngine(v3), C = engine.core;
  const direct = createSimpleAi(engine);
  let current: LabBattle, applied = 0, checkedLegal = 0, restores = 0, healsSeen = 0, upsSeen = 0;
  const rnd = makeRng(99);
  const viaApi = createSimpleAi(engine, (_st, u, kind, to, target) => {
    const cmd: Command = { type: kind === 'heal' ? 'skill' : kind === 'potion' ? 'item' : kind, unit: u.uid, ...(to ? { to: { x: to.x, y: to.y } } : {}), ...(target ? { target: target.uid } : {}) };
    if (rnd() < 0.05) { // AIが選んだ操作は合法手の一覧に入っている
      const full = { ...cmd, to: cmd.to ?? { x: u.x, y: u.y } };
      assert.ok(current.legalActions().some((c) => JSON.stringify(c) === JSON.stringify(full)), '合法手の一覧にない: ' + JSON.stringify(full));
      checkedLegal++;
    }
    const r = current.apply(cmd);
    assert.ok(r.ok, JSON.stringify(cmd) + (r.ok ? '' : ' ' + r.reason));
    applied++;
    // 出来事の値: 回復直後のHPが入っている。レベルアップの上昇量は能力値の名前で引ける
    const leveled = r.events.some((e) => e.type === 'levelUp');
    for (const e of r.events) {
      if (e.type === 'healed') { const t = current.view().units.find((x) => x.id === e.target)!; assert.ok(e.targetHp >= e.amount && e.targetHp <= t.maxHp, JSON.stringify(e)); if (!leveled) assert.equal(e.targetHp, t.hp); healsSeen++; }
      if (e.type === 'levelUp') { assert.deepEqual(Object.keys(e.gains), ['maxhp', 'pow', 'skl', 'spd', 'def', 'res']); assert.ok(Object.values(e.gains).every((g) => Number.isInteger(g) && g >= 0)); upsSeen++; }
    }
  });
  const results: Record<string, number> = {};
  for (let trial = 0; trial < 8; trial++) {
    const rosterA: RosterEntry[] = [], rosterB: RosterEntry[] = [];
    for (let idx = 0; idx < engine.data.STAGES.length; idx++) {
      C.joinRoster(rosterA, idx); C.joinRoster(rosterB, idx);
      const seed = seedFor(307, trial, idx);
      const a = runStage(engine, idx, rosterA, seed, 'sim', direct.playerTurn);
      current = createLabBattle(engine, { stage: idx, roster: rosterB, seed });
      while (current.view().result === null) {
        viaApi.playerTurn(current.raw());
        if (rnd() < 0.3) { current = restoreLabBattle(engine, json(current.snapshot())); restores++; }
        if (current.view().result === null) assert.ok(current.apply({ type: 'endPhase' }).ok);
      }
      const b = current.raw();
      assert.deepEqual(json(strip(b)), json(strip(a)), `trial ${trial} stage ${idx + 1}`);
      results[a.result!] = (results[a.result!] || 0) + 1;
      if (a.result !== 'win') break;
      C.syncRoster(a, rosterA); C.syncRoster(b, rosterB);
      assert.deepEqual(rosterB, rosterA);
    }
  }
  assert.ok(results.win > 20 && applied > 1000 && checkedLegal > 30 && restores > 30 && healsSeen > 20 && upsSeen > 20, JSON.stringify({ results, applied, checkedLegal, restores, healsSeen, upsSeen }));
});

test('lab: 何もせずフェイズだけ送っても Phase 1 の進行と同じ(時間切れを含む)', () => {
  const engine = createEngine(v3), C = engine.core, seen = new Set<string>();
  for (let idx = 0; idx < engine.data.STAGES.length; idx++) {
    const roster = C.standardRoster(idx), seed = 4242 + idx;
    const a = runStage(engine, idx, json(roster), seed, 'sim', () => { });
    const b = createLabBattle(engine, { stage: idx, roster: json(roster), seed });
    const events: BattleEvent[] = [];
    while (b.view().result === null) { const r = b.apply({ type: 'endPhase' }); assert.ok(r.ok); events.push(...r.events); }
    assert.deepEqual(json(strip(b.raw())), json(strip(a)), `stage ${idx + 1}`);
    assert.equal(events.filter((e) => e.type === 'battleEnded').length, 1);
    assert.equal(b.apply({ type: 'endPhase' }).ok, false, '終了後の操作は拒否する');
    assert.deepEqual(b.legalActions(), []);
    seen.add(a.result!);
  }
  assert.ok(seen.has('timeout') && seen.size >= 2, [...seen].join());
});

test('lab: 途中状態を保存して復元すると、乱数の続きも同じになる', () => {
  const engine = createEngine(v3), C = engine.core;
  const a = createLabBattle(engine, { stage: 2, roster: C.standardRoster(2), seed: 777 });
  const rnd = makeRng(5);
  for (let i = 0; i < 12 && a.view().result === null; i++) a.apply(randomPolicy(a, a.view(), a.legalActions(), rnd));
  const snap = json(a.snapshot());
  assert.equal(typeof snap.rng.state, 'number');
  const b = restoreLabBattle(engine, snap);
  assert.deepEqual(b.snapshot(), a.snapshot());
  const r1 = makeRng(6), r2 = makeRng(6);
  const ra = autoplay(a, randomPolicy, r1, 400), rb = autoplay(b, randomPolicy, r2, 400);
  assert.deepEqual(rb.events, ra.events);
  assert.deepEqual(json(b.snapshot()), json(a.snapshot()));
  assert.ok(ra.events.some((e) => e.type === 'strike' && !e.hit) || ra.events.some((e) => e.type === 'strike'), '戦闘が起きている');
  assert.throws(() => restoreLabBattle(createEngine(preset('ginka_base')), snap), /設定が現在の設定と違/);
});

test('lab: 16×11・全6戦以外の構成(9×5 のマップ、2戦)でも動く', () => {
  const base = createEngine(v3);
  const data = structuredClone(base.data);
  const stage = (over: Partial<StageDef>): StageDef => ({ ...structuredClone(base.data.STAGES[0]), reinforce: [], testRoster: undefined, ...over });
  data.STAGES = [
    stage({ title: '小さな戦場1', objective: 'rout', map: ['.........', '..F...O..', '.........', '...M.....', '.........'], players: { lilia: [0, 2], mina: [0, 3] }, enemies: [['bandit', 1, 7, 1, 'c'], ['archer', 1, 8, 3, 'c']] }),
    stage({ title: '小さな戦場2', objective: 'survive', turns: 3, map: ['....#....', '....#....', '.........', '....#....', '....#....'], players: { lilia: [1, 2], mina: [0, 2], eris: [0, 1] }, enemies: [['soldier', 2, 8, 2, 'c']], reinforce: [{ turn: 2, units: [['bandit', 1, 8, 0, 'c']] }] }),
  ];
  const core = createCore(data), engine: Engine = { cfg: data.CFG, data, core, lab: createLab(data, core) };
  const roster: RosterEntry[] = [];
  for (let idx = 0; idx < 2; idx++) {
    core.joinRoster(roster, idx);
    for (let k = 0; k < 6; k++) {
      const b = createLabBattle(engine, { stage: idx, roster: json(roster), seed: 100 + idx * 10 + k, chapterId: 'small', battleId: `small-${idx + 1}` });
      const v = b.view();
      assert.equal(v.width, 9); assert.equal(v.height, 5); assert.equal(v.tiles.length, 45);
      assert.equal(v.chapterId, 'small'); assert.equal(v.battleId, `small-${idx + 1}`);
      const rec = autoplay(b, randomPolicy, makeRng(k + 1), 3000);
      assert.notEqual(rec.result, 'unfinished');
      for (const e of rec.events) if (e.type === 'moved' || e.type === 'unitArrived') { const p = e.type === 'moved' ? e.to : e.at; assert.ok(p.x >= 0 && p.x < 9 && p.y >= 0 && p.y < 5 && v.tiles[p.y * 9 + p.x].walk, JSON.stringify(e)); }
      if (idx === 1 && rec.result === 'victory' && rec.rounds > 2) assert.ok(rec.enemiesArrived >= 1);
    }
  }
});

test('乱数: 状態を取り出して戻すと、同じ続きが出る(乱数列そのものは Phase 1 と同じ)', () => {
  const a = makeRng(12345);
  assert.deepEqual([a(), a(), a()], [0.9797282677609473, 0.3067522644996643, 0.484205421525985]);
  const s = a.getState(), next = [a(), a(), a(), a()];
  const b = makeRng(1); b.setState(s);
  assert.deepEqual([b(), b(), b(), b()], next);
});

// ---------- 戦闘定義・キャンペーン ----------
test('登録済みの戦闘定義とキャンペーンに誤りがない。章IDと戦闘IDは別で、戦闘は章に属する', () => {
  for (const d of Object.values(BATTLES)) assert.deepEqual(validateBattleDef(d), [], d.id);
  assert.deepEqual(checkCampaigns(), []);
  assert.deepEqual(battleOrder(CAMPAIGNS.main).map((s) => `${s.chapter}/${s.battle}`), ['ep01/ep01-east-farm', 'ep02/ep02-hollow']);
  assert.equal(nextBattle(CAMPAIGNS.main, 'ep01-east-farm')?.battle, 'ep02-hollow');
  assert.equal(nextBattle(CAMPAIGNS.main, 'ep02-hollow'), null);
  for (const d of Object.values(BATTLES)) { const v = createBattle(d).view(); assert.equal(v.battleId, d.id); assert.equal(v.chapterId, d.chapter); assert.notEqual(v.battleId, v.chapterId); }
});

test('戦闘定義の誤りを検出する', () => {
  const bad = (f: (d: BattleDef) => void) => { const d = json(BATTLES['ep02-hollow']); f(d); return validateBattleDef(d); };
  assert.ok(bad((d) => { d.map.rows[3] = d.map.rows[3].slice(1); }).length, '行の長さ');
  assert.ok(bad((d) => { d.map.rows[0] = '?' + d.map.rows[0].slice(1); }).length, '未定義の地形');
  assert.ok(bad((d) => { d.units[1].id = 'lilia'; }).length, 'ID重複');
  assert.ok(bad((d) => { d.units[0].x = 0; d.units[0].y = 0; }).length, '通行できない初期位置');
  assert.ok(bad((d) => { d.units[1].x = d.units[0].x; d.units[1].y = d.units[0].y; }).length, '初期位置の重複');
  assert.ok(bad((d) => { d.units[2].skill = 'nothing'; }).length, '未定義のスキル');
  assert.ok(bad((d) => { d.checks = []; }).length, '判定なし');
  assert.ok(bad((d) => { (d.enemyAi as { cell: { x: number } }).cell.x = 99; }).length, 'AIの目標がマップ外');
  assert.throws(() => createBattle(json({ ...BATTLES['ep02-hollow'], units: [] })), /問題があります/);
});

test('1章に複数の戦闘を置ける。マップの大きさは定義ごとに自由。成長を次の戦闘へ引き継げる', () => {
  const mk = (id: string, enemies: number): BattleDef => ({
    schema: 1, id, chapter: 'cx', ruleset: 'legacy-s01',
    map: { rows: ['..............', '....##........', '..............', '........~~....', '..............', '..............'], legend: { '.': { kind: 'grass', walk: true, h: 0 }, '#': { kind: 'rock', walk: false, h: 1 }, '~': { kind: 'water', walk: false, h: 0 } } },
    units: [
      { id: 'a', name: 'A', role: '剣', team: 'ally', x: 0, y: 2, hp: 30, atk: 12, def: 4, move: 4, range: 1, growth: { level: 1, exp: 0, speed: 0 } },
      { id: 'b', name: 'B', role: '弓', team: 'ally', x: 0, y: 3, hp: 24, atk: 11, def: 2, move: 3, range: 3, growth: { level: 1, exp: 0, speed: 0 } },
      ...Array.from({ length: enemies }, (_, i) => ({ id: 'e' + i, name: 'E' + i, role: '敵', team: 'enemy' as const, x: 13, y: i, hp: 14, atk: 6, def: 1, move: 3, range: 1, joinRound: 1 + (i > 2 ? 1 : 0) })),
    ],
    skills: {}, rules: { minDamage: 1, exposedBonus: 4, arrivalRest: true, exp: { hit: 20, kill: 60, perLevel: 100, tables: { default: { hp: 2, atk: 1, def: [0, 1], speed: 0 } } } },
    checks: [{ type: 'unitDown', unit: 'a', result: 'defeat', outcome: 'leaderDown' }, { type: 'rout', result: 'victory', outcome: 'rout' }],
    enemyAi: { type: 'hunt' },
  });
  const defs = { 'cx-1': mk('cx-1', 3), 'cx-2': mk('cx-2', 5) };
  const camp: CampaignDef = { schema: 1, id: 'c', chapters: [{ id: 'cx', battles: ['cx-1', 'cx-2'] }] };
  const chapters = Object.fromEntries(Object.values(defs).map((d) => [d.id, d.chapter]));
  assert.deepEqual(validateCampaign(camp, chapters), []);
  assert.deepEqual(battleOrder(camp).map((s) => [s.chapter, s.battle, s.indexInChapter]), [['cx', 'cx-1', 0], ['cx', 'cx-2', 1]]);
  assert.ok(validateCampaign({ ...camp, chapters: [{ id: 'other', battles: ['cx-1'] }] }, chapters).length, '章の食い違いを検出');
  assert.ok(validateCampaign({ ...camp, chapters: [{ id: 'cx', battles: ['cx-1', 'cx-9'] }] }, chapters).length, '定義のない戦闘を検出');

  const b1 = createBattle(defs['cx-1']);
  assert.equal(b1.view().width, 14); assert.equal(b1.view().height, 6);
  const r1 = autoplay(b1, aggressivePolicy, makeRng(1));
  assert.equal(r1.result, 'victory');
  assert.ok(r1.units.a.levelUps + r1.units.b.levelUps > 0);
  const party = legacyParty(b1);
  const b2 = createBattle(defs[nextBattle(camp, 'cx-1')!.battle as 'cx-2'], { party });
  const start = b2.view().units.find((u) => u.id === 'b')!.detail as { atk: number; growth: { level: number } };
  const end1 = b1.view().units.find((u) => u.id === 'b')!.detail as { atk: number; growth: { level: number } };
  assert.equal(start.growth.level, end1.growth.level); assert.equal(start.atk, end1.atk);
  const r2 = autoplay(b2, aggressivePolicy, makeRng(1));
  assert.notEqual(r2.result, 'unfinished');
  assert.equal(r2.enemiesArrived, 2);
});

// ---------- 戦闘規模の拡張 ----------
test('派生定義: 元の定義を変えずに、敵数・増援・防衛ターン・同時出現数・経験値を個別に変えられる', () => {
  const before = JSON.stringify(BATTLES);
  const defs = Object.fromEntries(variants.map((v) => [v.id, applyVariant(BATTLES[v.base], v)]));
  assert.equal(JSON.stringify(BATTLES), before, '元の定義は変わらない');
  const enemies = (id: string) => defs[id].units.filter((u) => u.team === 'enemy').length;
  assert.deepEqual(['ep01-east-farm', 'ep01-reinforce-2', 'ep01-reinforce-3'].map((id) => (BATTLES[id] ?? defs[id]).units.filter((u) => u.team === 'enemy').length), [3, 5, 6]);
  assert.deepEqual(['ep02-control', 'ep02-reinforce-2', 'ep02-reinforce-4', 'ep02-reinforce-6'].map(enemies), [2, 4, 6, 8]);

  // 対照条件は現行と同じ進み方をする
  const ctl = autoplay(createBattle(defs['ep02-control']), randomPolicy, makeRng(3)), cur = autoplay(createBattle(BATTLES['ep02-hollow']), randomPolicy, makeRng(3));
  assert.deepEqual(ctl.events, cur.events);

  // 増援は指定ラウンドに出て、出たラウンドは行動しない
  const tough = { hp: 99, maxHp: 99 };
  const b = createBattle(applyVariant(BATTLES['ep02-hollow'], { ...variant('ep02-reinforce-4'), id: 'tough', patchUnits: { lilia: tough, mina: tough, elis: tough } }));
  const pass = () => { const r = b.apply({ type: 'endPhase' }); assert.ok(r.ok); return r.events; };
  const ev2 = pass();
  assert.deepEqual(ev2.filter((e) => e.type === 'unitArrived').map((e) => e.type === 'unitArrived' && [e.unit, e.restsThisRound]), [['w3', true], ['w4', true]]);
  {
    assert.equal(b.view().result, null);
    const ev3 = pass();
    assert.deepEqual(ev3.filter((e) => e.type === 'unitRested').map((e) => e.type === 'unitRested' && e.unit), ['w3', 'w4']);
    assert.ok(!ev3.some((e) => e.type === 'strike' && (e.attacker === 'w3' || e.attacker === 'w4')));
  }

  // 防衛ターン数だけを変える(敵を外して、ターン経過だけを見る)
  for (const [rounds, id] of [[4, 'ep02-hollow'], [6, 'ep02-reinforce-4-hold6']] as const) {
    const d = applyVariant(BATTLES[id] ?? defs[id], { id: 'x', base: id, removeUnits: defs[id]?.units.filter((u) => u.team === 'enemy').map((u) => u.id) ?? ['w1', 'w2'] });
    const h = createBattle(d);
    for (let i = 1; i < rounds; i++) { assert.ok(h.apply({ type: 'endPhase' }).ok); assert.equal(h.view().result, null, `${id} ${i} ラウンド目では終わらない`); }
    const last = h.apply({ type: 'endPhase' });
    assert.ok(last.ok && last.events.some((e) => e.type === 'battleEnded' && e.outcome === 'held'));
    assert.equal(h.view().round, rounds);
  }

  // 同時出現数の上限: 盤面の敵は3体を超えない。持ち越した増援も、出たラウンドは行動しない
  let arrived = 0;
  for (let k = 0; k < 30; k++) {
    const rec = autoplay(createBattle(defs['ep02-reinforce-6-cap3']), randomPolicy, makeRng(50 + k));
    assert.ok(rec.maxEnemiesOnField <= 3, `同時出現 ${rec.maxEnemiesOnField}`);
    for (const e of rec.events) if (e.type === 'unitArrived') { assert.equal(e.restsThisRound, true); arrived++; }
  }
  assert.ok(arrived > 10);
  const free = autoplay(createBattle(applyVariant(BATTLES['ep02-hollow'], { ...variant('ep02-reinforce-6-cap3'), id: 'nocap', rules: { maxEnemiesOnField: null } })), (_b, v, l) => (v.prompt ? l[0] : { type: 'endPhase' }), makeRng(1));
  assert.ok(free.maxEnemiesOnField > 3, '上限なしなら3体を超える');

  // 経験値だけを変える
  const hit = (id: string) => { const x = createBattle(BATTLES[id] ?? defs[id]); const r = x.apply({ type: 'attack', unit: 'mina', to: { x: 3, y: 7 }, target: 'w1' }); assert.ok(r.ok, r.ok ? '' : r.reason); return r.events.find((e) => e.type === 'expGained'); };
  assert.equal((hit('ep01-east-farm') as { amount: number }).amount, 10);
  assert.equal((hit('ep01-exp-half') as { amount: number }).amount, 5);
});

// ---------- 保存・読み取り専用・出来事 ----------
test('保存データは JSON で往復でき、定義が違えば復元を拒否する。問い合わせの途中でも保存できる', () => {
  const def = BATTLES['s01-six'];
  let found = false;
  for (let seed = 1; seed < 60 && !found; seed++) {
    const b = createBattle(def, { seed }), rnd = makeRng(seed);
    for (let i = 0; i < 400 && b.view().result === null && !b.view().prompt; i++) b.apply(randomPolicy(b, b.view(), b.legalActions(), rnd));
    if (!b.view().prompt) continue;
    found = true;
    const snap = json(b.snapshot());
    assert.equal(snap.rng.seed, seed);
    const c = restoreBattle(def, snap);
    assert.deepEqual(c.legalActions(), [{ type: 'respond', accept: true }, { type: 'respond', accept: false }]);
    assert.equal(c.apply({ type: 'endPhase' }).ok, false, '問い合わせ中は他の操作を受け付けない');
    const r1 = b.apply({ type: 'respond', accept: true }), r2 = c.apply({ type: 'respond', accept: true });
    assert.ok(r1.ok && r2.ok);
    assert.deepEqual(r2.events, r1.events);
    assert.ok(r1.events.some((e) => e.type === 'intercepted'));
    assert.deepEqual(c.snapshot(), b.snapshot());
    assert.throws(() => restoreBattle(BATTLES['ep02-hollow'], snap), /この戦闘/);
    const changed = json(def); changed.units[0].atk++;
    assert.throws(() => restoreBattle(changed, snap), /定義と違/);
  }
  assert.ok(found, '迎撃の問い合わせに到達する');
});

test('盤面の読み取りは複製で、書き換えられない。非合法な操作は盤面を変えない', () => {
  const b = createBattle(BATTLES['ep02-hollow']);
  const v = b.view(), before = JSON.stringify(b.snapshot());
  assert.throws(() => { (v.units[0] as { hp: number }).hp = 0; });
  assert.throws(() => { (v.units[0].detail as { atk: number }).atk = 99; });
  assert.throws(() => { (v.tiles[0] as { walk: boolean }).walk = true; });
  assert.throws(() => { (v.flags as Record<string, unknown>).x = 1; });
  for (const cmd of [{ type: 'attack', unit: 'lilia', target: 'w1' }, { type: 'wait', unit: 'w1' }, { type: 'move', unit: 'lilia', to: { x: 0, y: 0 } }, { type: 'respond', accept: true }, { type: 'undo' }, { type: 'item', unit: 'lilia' }] as Command[]) {
    const r = b.apply(cmd);
    assert.equal(r.ok, false); assert.ok(!r.ok && r.reason.length > 0);
  }
  assert.equal(JSON.stringify(b.snapshot()), before);
  // 合法手はすべて check を通る
  for (const c of b.legalActions()) assert.ok(b.check(c).ok, JSON.stringify(c));
  // 予測は合法な操作にだけ返る(届かない移動先・対象外・行動済みは null)
  assert.ok(b.predict({ type: 'attack', unit: 'mina', to: { x: 8, y: 6 }, target: 'w2' }));
  assert.equal(b.predict({ type: 'attack', unit: 'mina', to: { x: 0, y: 11 }, target: 'w2' }), null, '届かない移動先');
  assert.equal(b.predict({ type: 'attack', unit: 'lilia', target: 'w1' }), null, '射程外');
  assert.equal(b.predict({ type: 'skill', unit: 'mina', target: 'lilia' }), null, 'スキルなし');
  assert.equal(b.predict({ type: 'attack', unit: 'w1', target: 'lilia' }), null, '敵のユニット');
  for (const c of b.legalActions()) if (c.type === 'attack' || c.type === 'skill') assert.ok(b.predict(c), JSON.stringify(c));
  const acted = createBattle(BATTLES['ep02-hollow']);
  assert.ok(acted.apply({ type: 'wait', unit: 'mina' }).ok);
  assert.equal(acted.predict({ type: 'attack', unit: 'mina', to: { x: 8, y: 6 }, target: 'w2' }), null, '行動済み');
  assert.equal(JSON.stringify(b.snapshot()), before, 'check は盤面を変えない');
});

test('ADV へ渡す出来事とフラグ: 手当て・退却・終了が出来事として取れ、フラグは取り消しで戻る', () => {
  const b = createBattle(BATTLES['ep02-hollow']);
  const r = b.apply({ type: 'skill', unit: 'elis', to: { x: 6, y: 9 }, target: 'lilia' });
  assert.ok(r.ok);
  assert.deepEqual(r.events.map((e) => e.type), ['moved', 'healed', 'flagSet', 'actionEnded']);
  assert.deepEqual(r.events[2], { type: 'flagSet', flag: 'ch2_battle_healed', value: true });
  assert.equal(b.view().flags.ch2_battle_healed, true);
  assert.equal(b.view().counters.heal, 0);
  assert.ok(b.apply({ type: 'undo' }).ok);
  assert.equal(b.view().flags.ch2_battle_healed, undefined);
  assert.equal(b.view().counters.heal, 1);
  // 第1話: 勝利でフラグが立つ
  const rec = autoplay(createBattle(BATTLES['ep01-east-farm']), aggressivePolicy, makeRng(1));
  assert.equal(rec.result, 'victory');
  assert.equal(rec.flags.eastFarmWolvesRepelled, true);
  assert.deepEqual(rec.events.at(-1), { type: 'flagSet', flag: 'eastFarmWolvesRepelled', value: true });
  assert.ok(rec.events.some((e) => e.type === 'unitDefeated' && e.side === 'enemy'));
});
