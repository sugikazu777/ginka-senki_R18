/**
 * S01 の6人戦の画面が使う窓口(src/s01/apiStage.ts の ApiStage。戦闘APIで進める)が、
 * 旧実装(StageOne)と同じ見え方になることの検査。
 *
 * 画面と同じ呼び出し方(select / previewMove / cancelMove / act / wait / undoLastAction、
 * 敵フェイズは src/s01/main.ts のループと同じ順番。出現直後の敵は動かさず、迎撃の問い合わせには新旧で同じ答えを返す)で
 * 両方を動かし、1操作ごとに 盤面(全ユニットの全項目)・ラウンド・フェイズ・選択・仮移動・迎撃の残り回数・ログの文・
 * 取り消し用の履歴・移動範囲と経路・対象・予測・敵の攻撃範囲・敵の経路と標的・迎撃の問い合わせの有無 を突き合わせる。
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { StageOne } from '../src/s01/battle.ts';
import { planEnemy } from '../src/s01/ai.ts';
import { ApiStage } from '../src/s01/apiStage.ts';
import { key, type Unit } from '../src/s01/data.ts';
import { BATTLES } from '../src/engine/battle/index.ts';
import { makeRng } from '../src/engine/core.ts';

const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const FIRST = 'R1：3人で開戦。好きな味方を選び、青いマスへ移動できます。';
const newApi = () => new ApiStage(BATTLES['s01-six'], false, FIRST);
const state = (b: StageOne) => { const { round, phase, units, selectedUnitId, activeCommand, pendingMove, skillUses, log, lastAction } = b; return json({ round, phase, units, selectedUnitId, activeCommand, pendingMove, skillUses, log, lastAction }); };

interface Stats { games: number; steps: number; ops: Record<string, number>; results: Record<string, number>; prompts: number; used: number; declined: number; arrivals: number; rested: number; heals: number; magic: number }

/** 画面の敵フェイズ(src/s01/main.ts endPhase の S01 の経路)と同じ順番。演出は除く。decide は迎撃を使うかどうか */
function uiEnemyPhase(b: StageOne, trace: string[], decide: (n: number) => boolean): void {
  if (b.pendingMove) b.cancelMove();
  if (!b.beginEnemy()) return;
  let asked = 0;
  for (const e of b.living('enemy')) {
    if (b.phase !== 'enemy') break;
    if (e.joinRound === b.round && b.round > 1) { e.acted = true; trace.push(e.id + ':出現直後'); continue; }
    const plan = b instanceof ApiStage ? b.planStep(e) : planEnemy(b, e), path = b.range(e).get(key(plan.to))!;
    assert.ok(path, '敵の移動経路がある');
    Object.assign(e, plan.to);
    trace.push(e.id + ':' + path.map(key).join('>') + (plan.target ? '!' + plan.target.id : ''), '危険範囲:' + [...b.threats()].join(' '));
    if (plan.target) {
      const can = b.canIntercept(e, plan.target), use = can ? decide(asked++) : false;
      trace.push(`迎撃の問い合わせ:${can}${can ? (use ? ' 使う' : ' 使わない') : ''}`);
      assert.ok(b.resolveEnemyAttack(e, plan.target, use));
      trace.push(`残り${b.skillUses.silverRoseForesight} ${e.id}の隙:${e.exposed} ${plan.target.id}のHP:${plan.target.hp} ${b.log.at(-1)}`);
    } else e.acted = true;
  }
  if (b.phase === 'enemy') b.finishEnemy();
}

function look(b: StageOne) {
  const u = b.selected;
  return {
    state: state(b),
    canAct: b.units.map((x) => b.canAct(x)),
    available: b.available.map((x) => x.id),
    threats: b.phase === 'ally' ? [...b.threats()] : [],
    selected: u && u.joined && u.hp > 0 && b.phase === 'ally' ? {
      range: [...b.range(u)].map(([k, p]) => k + ':' + p.map(key).join('>')),
      attack: b.canAct(u) ? b.targets(u, false).map((t) => t.id + ':' + JSON.stringify(b.prediction(u, t, false))) : [],
      // 画面は、魔法・回復を持つユニットの時だけスキルの対象を問い合わせる
      skill: b.canAct(u) && ['magic', 'heal'].includes(u.skill || '') ? b.targets(u, true).map((t) => t.id + ':' + JSON.stringify(b.prediction(u, t, true))) : [],
    } : null,
  };
}

function play(seed: number, style: 'random' | 'fight' | 'escort', stats: Stats) {
  const rnd = makeRng(seed), any = <T>(a: T[]): T => a[Math.floor(rnd() * a.length)];
  const old: StageOne = new StageOne(), api: StageOne = newApi();
  const both = <T>(name: string, f: (b: StageOne) => T): T => {
    const a = f(old), b = f(api);
    assert.deepEqual(json(b), json(a), `seed=${seed} ${name} の戻り値`);
    stats.ops[name] = (stats.ops[name] || 0) + 1;
    return a;
  };
  const same = (where: string) => assert.deepEqual(look(api), look(old), `seed=${seed} ${where}`);
  const enemyPhase = (where: string) => {
    const choices = Array.from({ length: 4 }, () => rnd() < 0.6), ta: string[] = [], tb: string[] = [];
    const before = old.units.filter((u) => u.joined).length;
    uiEnemyPhase(old, ta, (n) => choices[n]); uiEnemyPhase(api, tb, (n) => choices[n]);
    assert.deepEqual(tb, ta, `seed=${seed} ${where} 敵フェイズの進み方`);
    stats.ops.enemyPhase = (stats.ops.enemyPhase || 0) + 1;
    for (const line of ta) { if (line.startsWith('迎撃の問い合わせ:true')) { stats.prompts++; if (line.endsWith('使う')) stats.used++; else stats.declined++; } if (line.endsWith('出現直後')) stats.rested++; }
    stats.arrivals += old.units.filter((u) => u.joined).length - before;
    same(where + ' 敵フェイズ後');
  };
  same('開始時');
  if (style !== 'random') {
    // 勝ち筋をたどる回: 全員が攻め、回復役は傷ついた味方を回復する。取り消し→やり直しをはさむ
    for (let turn = 0; turn < 40 && old.phase === 'ally'; turn++) {
      for (const id of old.units.filter((u) => u.team === 'ally').map((u) => u.id)) {
        if (old.phase !== 'ally' || !old.canAct(old.units.find((u) => u.id === id))) continue;
        const choice = rnd();
        const doIt = () => {
          both('select', (b) => b.select(id));
          const u = old.selected!, foes = old.living('enemy'), skill = u.skill === 'magic' || u.skill === 'heal';
          // 護衛の回: セリアはリリアの隣へ動いて待機し、ほかの味方は半分の確率で待機する(リリアが狙われ、迎撃の問い合わせが出る)
          if (style === 'escort' && u.skill !== 'heal') {
            const lilia = old.units[0];
            if (u.id === 'celia') {
              const next = [...old.range(u).values()].map((p) => p.at(-1)!).filter((c) => Math.abs(c.x - lilia.x) + Math.abs(c.y - lilia.y) === 1);
              if (next.length && Math.abs(u.x - lilia.x) + Math.abs(u.y - lilia.y) !== 1) both('previewMove', (b) => b.previewMove({ ...next[0] }));
              assert.ok(both('wait', (b) => b.wait())); return;
            }
            if (u.id === 'lilia' || choice < 0.5) { assert.ok(both('wait', (b) => b.wait())); return; }
          }
          const pool = () => (skill ? old.targets(u, true) : old.targets(u));
          if (!pool().length && foes.length && u.skill !== 'heal') {
            const cells = [...old.range(u).values()].map((p) => p.at(-1)!).filter((c) => key(c) !== key(u));
            const d = (c: { x: number; y: number }) => Math.min(...foes.map((e) => Math.abs(e.x - c.x) + Math.abs(e.y - c.y)));
            const hit = cells.filter((c) => d(c) >= 1 && d(c) <= u.range), list = hit.length ? hit : cells;
            const to = list.length ? list.reduce((a, c) => (d(c) < d(a) ? c : a), list[0]) : null;
            if (to) both('previewMove', (b) => b.previewMove({ ...to }));
          }
          const ts = pool();
          if (ts.length) { const t = ts.reduce((a, c) => (c.hp < a.hp ? c : a)); assert.ok(both(skill ? 'skill' : 'attack', (b) => b.act(b.units.find((x) => x.id === t.id)!, skill))); if (u.skill === 'heal') stats.heals++; if (u.skill === 'magic') stats.magic++; return; }
          assert.ok(both('wait', (b) => b.wait()));
        };
        doIt(); same(`勝ち筋 turn=${turn} ${id}`);
        if (old.phase === 'ally' && rnd() < 0.15) { assert.ok(both('undo', (b) => b.undoLastAction())); same(`勝ち筋 turn=${turn} ${id} 取り消し後`); doIt(); same(`勝ち筋 turn=${turn} ${id} やり直し後`); }
        stats.steps++;
      }
      if (old.phase === 'ally') enemyPhase(`勝ち筋 turn=${turn}`);
    }
  }
  for (let step = 0; step < 300 && old.phase !== 'victory' && old.phase !== 'defeat'; step++) {
    const r = rnd(), u = old.selected, can = old.canAct(u);
    if (r < 0.15 || !u) { const id = any(old.units).id; both('select', (b) => b.select(id)); }
    else if (r < 0.2) both('undo', (b) => b.undoLastAction());
    else if (r < 0.23) both('cancelMove', (b) => b.cancelMove());
    else if (r < 0.25) both('clearUndo', (b) => { b.lastAction = undefined; return !!b.lastAction; });
    else if (can && !old.pendingMove && r < 0.5) { const to = any([...old.range(u).values()]).at(-1)!; both('previewMove', (b) => b.previewMove({ ...to })); }
    else if (can && r < 0.82) {
      const skill = ['magic', 'heal'].includes(u.skill || '') ? rnd() < 0.7 : rnd() < 0.08, pool = rnd() < 0.9 ? (skill && !['magic', 'heal'].includes(u.skill || '') ? [] : old.targets(u, skill)) : old.units;
      const t = pool.length ? any(pool) : any(old.units);
      const ok = both(skill ? 'skill' : 'attack', (b) => b.act(b.units.find((x) => x.id === t.id)!, skill));
      if (ok && u.skill === 'heal' && skill) stats.heals++;
      if (ok && u.skill === 'magic' && skill) stats.magic++;
    }
    else if (can && r < 0.9) both('wait', (b) => b.wait());
    else { enemyPhase(`step=${step}`); }
    same(`step=${step}`);
    stats.steps++;
  }
  stats.games++;
  stats.results[old.phase] = (stats.results[old.phase] || 0) + 1;
}

test('S01 6人戦: 戦闘APIで進める窓口は、旧実装と盤面・ログ・合流・迎撃・移動範囲・対象・予測・敵の動きが一致する', (t) => {
  const stats: Stats = { games: 0, steps: 0, ops: {}, results: {}, prompts: 0, used: 0, declined: 0, arrivals: 0, rested: 0, heals: 0, magic: 0 };
  for (let i = 0; i < 70; i++) play(300 + i * 211, 'random', stats);
  for (let i = 0; i < 50; i++) play(90000 + i * 37, 'fight', stats);
  for (let i = 0; i < 60; i++) play(50000 + i * 91, 'escort', stats);
  t.diagnostic(`${stats.games} 戦 / ${stats.steps} 操作 / 合流・増援 ${stats.arrivals} 回 / 出現直後で動かない敵 ${stats.rested} 回 / 迎撃の問い合わせ ${stats.prompts} 回(使う ${stats.used}・使わない ${stats.declined})/ 回復 ${stats.heals}・魔法 ${stats.magic} / 操作の内訳 ${JSON.stringify(stats.ops)} / 結果 ${JSON.stringify(stats.results)}`);
  assert.ok(stats.results.victory > 10 && stats.results.defeat > 5, JSON.stringify(stats.results));
  assert.ok(stats.prompts > 20 && stats.used > 5 && stats.declined > 5, '迎撃の問い合わせ');
  assert.ok(stats.arrivals > 300 && stats.rested > 100, '合流と増援');
  assert.ok(stats.heals > 20 && stats.magic > 20, '回復と魔法');
  for (const k of ['select', 'undo', 'cancelMove', 'previewMove', 'attack', 'skill', 'wait', 'enemyPhase', 'clearUndo']) assert.ok(stats.ops[k] > 10, k);
});

test('S01 6人戦: 初期状態は現行の値のまま(味方6人・魔狼6体、R2・R3 の合流)', () => {
  const b = newApi(), o = new StageOne();
  assert.deepEqual(json(b.units), json(o.units));
  assert.deepEqual(json(b.map), json(o.map));
  assert.deepEqual(b.log, o.log);
  assert.deepEqual(b.units.map((u) => [u.id, u.joinRound, u.joined]), [
    ['lilia', 1, true], ['fiona', 1, true], ['mina', 1, true], ['serena', 2, false], ['elis', 2, false], ['celia', 3, false],
    ['w1', 1, true], ['w2', 1, true], ['w3', 1, true], ['w4', 2, false], ['w5', 2, false], ['w6', 3, false],
  ]);
  assert.equal(b.skillUses.silverRoseForesight, 1);
});

test('S01 6人戦: 合流は R2 にセレナ・エリス・魔狼2体、R3 にセリア・強敵。迎撃は一度だけ使え、攻撃を止めて敵に隙を付ける', () => {
  const b = newApi(), refs = new Map<string, Unit>(b.units.map((u) => [u.id, u]));
  const pass = () => { const tr: string[] = []; uiEnemyPhase(b, tr, () => true); return tr; };
  pass();
  assert.equal(b.round, 2);
  assert.deepEqual(b.units.filter((u) => u.joined).map((u) => u.id), ['lilia', 'fiona', 'mina', 'serena', 'elis', 'w1', 'w2', 'w3', 'w4', 'w5']);
  assert.ok(b.log.includes('セレナが合流・出現') && b.log.includes('魔狼 W4が合流・出現（今ラウンドは攻撃しません）'));
  assert.equal(b.log.at(-1), 'R2 味方フェイズ：回復と魔法が使用可能。');
  const r2 = pass();
  assert.ok(r2.includes('w4:出現直後') && r2.includes('w5:出現直後'));
  assert.equal(b.round, 3);
  assert.ok(b.units.find((u) => u.id === 'celia')!.joined && b.units.find((u) => u.id === 'w6')!.joined);
  assert.equal(b.log.at(-1), 'R3 味方フェイズ：セリアの隣接味方を一度だけ迎撃で守れます。');
  // 迎撃の問い合わせが出るまで進める(セリアの隣の味方が近接攻撃される場面)
  let seen: string[] = [];
  for (let i = 0; i < 12 && b.phase === 'ally' && !seen.some((l) => l.startsWith('迎撃の問い合わせ:true')); i++) seen = pass();
  const at = seen.findIndex((l) => l === '迎撃の問い合わせ:true 使う');
  if (at >= 0) {
    assert.match(seen[at + 1], /^残り0 w\dの隙:true .* 銀薔薇の先読み：.+への攻撃を阻止。.+に「隙」。$/);
    assert.equal(b.skillUses.silverRoseForesight, 0);
    assert.ok(!seen.slice(at + 1).some((l) => l.startsWith('迎撃の問い合わせ:true')), '2回目の問い合わせは出ない');
  }
  for (const u of b.units) assert.equal(u, refs.get(u.id), '画面が持つ参照は同じオブジェクトのまま');
});
