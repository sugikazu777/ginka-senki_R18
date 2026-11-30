/**
 * 第2話の画面が使う窓口(src/ep02/apiBattle.ts の HollowApiBattle。戦闘APIで進める)が、
 * 旧 HollowBattle と同じ見え方・同じ保存データになることの検査。
 *
 * 画面と同じ呼び出し方(select / previewMove / cancelMove / act / wait / undoLastAction、
 * 敵フェイズは src/s01/main.ts のループと同じ順番)で両方を動かし、1操作ごとに
 * 保存データ(snapshot() の全項目。ログの文と取り消し用の履歴を含む)、移動範囲と経路、対象、予測、
 * 敵の攻撃範囲を突き合わせる。保存データは新旧どちら向きにも読み込めることを確かめる。
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { HollowBattle, hollow } from '../src/ep02/battle.ts';
import { HollowApiBattle } from '../src/ep02/apiBattle.ts';
import { key, type Unit } from '../src/s01/data.ts';
import { makeRng } from '../src/engine/core.ts';

const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** 画面の敵フェイズ(src/s01/main.ts endPhase の第2話の経路)と同じ順番。演出は除く */
function uiEnemyPhase(b: HollowBattle, paths: string[]): void {
  if (b.pendingMove) b.cancelMove();
  if (!b.beginEnemy()) return;
  for (const e of b.living('enemy')) {
    if (b.phase !== 'enemy') break;
    const plan = b.planStep(e), path = b.range(e).get(key(plan.to))!;
    assert.ok(path, '敵の移動経路がある');
    paths.push(e.id + ':' + path.map(key).join('>') + (plan.target ? '!' + plan.target.id : ''));
    Object.assign(e, plan.to);
    paths.push('危険範囲:' + [...b.threats()].join(' ')); // 演出中に危険範囲を表示していても、見えている盤面と合う
    b.check();
    if (b.phase !== 'enemy') break;
    if (plan.target) assert.ok(b.resolveEnemyAttack(e, plan.target, false)); else e.acted = true;
  }
  if (b.phase === 'enemy') b.finishEnemy();
}

function look(b: HollowBattle) {
  const u = b.selected;
  return {
    snapshot: json(b.snapshot()),
    canAct: b.units.map((x) => b.canAct(x)),
    available: b.available.map((x) => x.id),
    threats: b.phase === 'ally' ? [...b.threats()] : [],
    selected: u && u.joined && u.hp > 0 && b.phase === 'ally' ? {
      range: [...b.range(u)].map(([k, p]) => k + ':' + p.map(key).join('>')),
      attack: b.canAct(u) ? b.targets(u, false).map((t) => t.id + ':' + JSON.stringify(b.prediction(u, t, false))) : [],
      skill: b.canAct(u) ? b.targets(u, true).map((t) => t.id + ':' + JSON.stringify(b.prediction(u, t, true))) : [],
    } : null,
  };
}

interface Stats { steps: number; ops: Record<string, number>; outcomes: Record<string, number>; restores: number }

type Route = { outcome: string; heal: boolean; steps: [string, string, string?][] };
const routes: Route[] = JSON.parse(readFileSync('tests/ep02-routes.json', 'utf8'));

function play(seed: number, style: number, stats: Stats, route?: Route) {
  const rnd = makeRng(seed), any = <T>(a: T[]): T => a[Math.floor(rnd() * a.length)];
  let old = new HollowBattle(), api: HollowBattle = new HollowApiBattle();
  const both = <T>(name: string, f: (b: HollowBattle) => T): T => {
    const a = f(old), b = f(api);
    assert.deepEqual(json(b), json(a), `seed=${seed} ${name} の戻り値`);
    stats.ops[name] = (stats.ops[name] || 0) + 1;
    return a;
  };
  const same = (where: string) => assert.deepEqual(look(api), look(old), `seed=${seed} ${where}`);
  same('開始時');
  // 正規ルートをたどる回: 4種類の結果すべてを通す。途中で取り消し→やり直しと、保存データの読み込みをはさむ
  for (const [i, [id, to, target]] of (route?.steps ?? []).entries()) {
    if (id === 'end') { const pa: string[] = [], pb: string[] = []; uiEnemyPhase(old, pa); uiEnemyPhase(api, pb); assert.deepEqual(pb, pa); same(`route ${i} 敵フェイズ`); continue; }
    const [x, y] = to.split(',').map(Number);
    const doIt = () => {
      both('select', (b) => b.select(id));
      if (key(old.selected!) !== to) assert.ok(both('previewMove', (b) => b.previewMove({ x, y })));
      assert.ok(target ? both(target === 'lilia' ? 'skill' : 'attack', (b) => b.act(b.units.find((u) => u.id === target)!, target === 'lilia')) : both('wait', (b) => b.wait()));
      same(`route ${i}`);
    };
    doIt();
    if (old.phase === 'ally' && rnd() < 0.3) { assert.ok(both('undo', (b) => b.undoLastAction())); same(`route ${i} 取り消し後`); doIt(); }
    if (old.phase === 'ally' && rnd() < 0.3) { const sa = json(old.snapshot()); old = new HollowBattle().restore(json(api.snapshot())); api = new HollowApiBattle().restore(sa); same(`route ${i} 読み込み後`); stats.restores++; }
    stats.steps++;
  }
  if (route) assert.equal(old.outcome, route.outcome);
  for (let step = 0; step < 300 && old.phase !== 'victory' && old.phase !== 'defeat'; step++) {
    const r = rnd(), u = old.selected, can = old.canAct(u);
    if (r < 0.2 || !u) { const id = any(old.units).id; both('select', (b) => b.select(id)); }
    else if (r < 0.26) both('undo', (b) => b.undoLastAction());
    else if (r < 0.3) both('cancelMove', (b) => b.cancelMove());
    else if (r < 0.32) both('clearUndo', (b) => { b.lastAction = undefined; return !!b.lastAction; });
    else if (can && !old.pendingMove && r < 0.55) { const to = any([...old.range(u).values()]).at(-1)!; both('previewMove', (b) => b.previewMove({ ...to })); }
    else if (can && r < 0.8) {
      const skill = rnd() < 0.4, pool = style && rnd() < 0.9 ? old.targets(u, skill) : old.units;
      const t = pool.length ? any(pool) : any(old.units);
      both(skill ? 'skill' : 'attack', (b) => b.act(b.units.find((x) => x.id === t.id)!, skill));
    }
    else if (can && r < 0.9) both('wait', (b) => b.wait());
    else if (rnd() < 0.5) { const pa: string[] = [], pb: string[] = []; uiEnemyPhase(old, pa); uiEnemyPhase(api, pb); assert.deepEqual(pb, pa, `seed=${seed} 敵の経路と標的`); stats.ops.enemyPhase = (stats.ops.enemyPhase || 0) + 1; }
    else both('enemyTurn', (b) => { b.enemyTurn(); return b.phase; });
    same(`step=${step}`);
    // 保存データの読み込み: 同じ実装どうし、旧→新、新→旧
    if (rnd() < 0.15) {
      const sa = json(old.snapshot()), sb = json(api.snapshot());
      const mode = Math.floor(rnd() * 3);
      if (mode === 0) { old = new HollowBattle().restore(sa); api = new HollowApiBattle().restore(sb); }
      else if (mode === 1) { old = new HollowBattle().restore(sa); api = new HollowApiBattle().restore(sa); } // 旧実装の保存データを新しい窓口で読む
      else { old = new HollowBattle().restore(sb); api = new HollowApiBattle().restore(sb); }                   // 新しい窓口の保存データを旧実装で読む
      same(`step=${step} 読み込み後(mode ${mode})`);
      stats.restores++;
    }
    stats.steps++;
  }
  const k = String(old.outcome ?? 'unfinished');
  stats.outcomes[k] = (stats.outcomes[k] || 0) + 1;
}

test('第2話: 戦闘APIで進める窓口は、旧 HollowBattle と保存データ・移動範囲・対象・予測・敵の動きが一致する', (t) => {
  const stats: Stats = { steps: 0, ops: {}, outcomes: {}, restores: 0 };
  for (let i = 0; i < 150; i++) play(500 + i * 131, i % 2, stats);
  for (let i = 0; i < routes.length * 6; i++) play(9000 + i * 17, 0, stats, routes[i % routes.length]);
  t.diagnostic(`${stats.steps} 操作 / 読み込み ${stats.restores} / 操作の内訳 ${JSON.stringify(stats.ops)} / 結果 ${JSON.stringify(stats.outcomes)}`);
  for (const k of ['held', 'withdrawn', 'breach', 'fallen']) assert.ok(stats.outcomes[k] > 0, k + ' ' + JSON.stringify(stats.outcomes));
  for (const k of ['select', 'undo', 'cancelMove', 'previewMove', 'attack', 'skill', 'wait', 'enemyPhase', 'enemyTurn', 'clearUndo']) assert.ok(stats.ops[k] > 10, k);
  assert.ok(stats.restores > 100);
});

test('第2話: 既存の正規ルート(tests/ep02-routes.json)を新しい窓口でたどると、同じ結果になる', () => {
  for (const route of JSON.parse(readFileSync('tests/ep02-routes.json', 'utf8'))) {
    const g = new HollowApiBattle();
    for (const [id, to, target] of route.steps as [string, string, string?][]) {
      if (id === 'end') { g.enemyTurn(); continue; }
      assert.ok(g.select(id));
      const [x, y] = to.split(',').map(Number);
      if (key(g.selected!) !== to) assert.ok(g.previewMove({ x, y }));
      if (target) assert.ok(g.act(g.units.find((u) => u.id === target)!, target === 'lilia')); else assert.ok(g.wait());
    }
    assert.equal(g.outcome, route.outcome);
    assert.equal(g.healed, route.heal);
    if (route.outcome === 'held') assert.equal(g.round, 4);
    if (route.outcome === 'breach') assert.ok(g.living('enemy').some((w) => key(w) === key(hollow)));
    if (route.outcome === 'withdrawn') assert.equal(g.living('enemy').length, 0);
  }
});

test('第2話: 画面が持つユニットの参照は、操作や取り消しの後も同じオブジェクトのまま更新される', () => {
  const g = new HollowApiBattle(), refs = new Map<string, Unit>(g.units.map((u) => [u.id, u]));
  g.select('elis'); assert.ok(g.previewMove({ x: 6, y: 9 }));
  const lilia = refs.get('lilia')!;
  assert.ok(g.act(lilia, true));
  assert.equal(lilia.hp, 32); assert.equal(g.herbs, 0); assert.ok(g.healed);
  assert.ok(g.lastAction && 'healed' in g.lastAction && g.lastAction.healed === false, '画面が手当ての直後を見分けるための履歴');
  assert.ok(g.undoLastAction());
  assert.equal(lilia.hp, 24); assert.equal(g.herbs, 1); assert.equal(g.healed, false);
  g.enemyTurn();
  for (const u of g.units) assert.equal(u, refs.get(u.id));
});
