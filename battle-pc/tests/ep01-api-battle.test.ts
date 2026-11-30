/**
 * 第1話の画面が使う窓口(src/s01/apiStage.ts の ApiStage。戦闘APIで進める)が、
 * 旧実装(StageOne を第1話用に組み替えたもの)と同じ見え方・同じ保存データになることの検査。
 *
 * 画面と同じ呼び出し方(select / previewMove / cancelMove / act / wait / undoLastAction、
 * 敵フェイズは src/s01/main.ts のループと同じ順番)で両方を動かし、1操作ごとに
 * 保存データ(ginka.ep01.v1 の battle の全項目。ログの文と取り消し用の履歴、経験値とレベルを含む)、
 * 移動範囲と経路、対象、予測、敵の攻撃範囲、敵の経路と標的を突き合わせる。
 * 保存データは新旧どちら向きにも読み込めることを確かめる。
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { StageOne } from '../src/s01/battle.ts';
import { planEnemy } from '../src/s01/ai.ts';
import { ApiStage, type StageSave } from '../src/s01/apiStage.ts';
import { key, type Unit } from '../src/s01/data.ts';
import { apiEpisodeBattle, oldEpisodeBattle } from '../src/ep01/combat.ts';
import { makeRng } from '../src/engine/core.ts';

const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));
/** src/ep01/combat.ts の saveCombat が保存する項目 */
const save = (b: StageOne) => { const { round, phase, units, selectedUnitId, activeCommand, pendingMove, skillUses, log, lastAction } = b; return json({ round, phase, units, selectedUnitId, activeCommand, pendingMove, skillUses, log, lastAction }); };
/** 保存データからの再開(旧実装は Object.assign、新しい窓口は restoreSave) */
const reopen = (kind: 'old' | 'api', s: unknown): StageOne => (kind === 'old' ? Object.assign(oldEpisodeBattle(false), json(s)) : apiEpisodeBattle(false).restoreSave(json(s) as StageSave));

/** 画面の敵フェイズ(src/s01/main.ts endPhase の第1話の経路)と同じ順番。演出は除く */
function uiEnemyPhase(b: StageOne, paths: string[]): void {
  if (b.pendingMove) b.cancelMove();
  if (!b.beginEnemy()) return;
  for (const e of b.living('enemy')) {
    if (b.phase !== 'enemy') break;
    if (e.joinRound === b.round && b.round > 1) { e.acted = true; continue; }
    const plan = b instanceof ApiStage ? b.planStep(e) : planEnemy(b, e), path = b.range(e).get(key(plan.to))!;
    assert.ok(path, '敵の移動経路がある');
    paths.push(e.id + ':' + path.map(key).join('>') + (plan.target ? '!' + plan.target.id : ''));
    Object.assign(e, plan.to);
    paths.push('危険範囲:' + [...b.threats()].join(' '));
    if (plan.target) { assert.equal(b.canIntercept(e, plan.target), false); assert.ok(b.resolveEnemyAttack(e, plan.target, false)); } else e.acted = true;
  }
  if (b.phase === 'enemy') b.finishEnemy();
}

function look(b: StageOne) {
  const u = b.selected;
  return {
    save: save(b),
    canAct: b.units.map((x) => b.canAct(x)),
    available: b.available.map((x) => x.id),
    threats: b.phase === 'ally' ? [...b.threats()] : [],
    selected: u && u.joined && u.hp > 0 && b.phase === 'ally' ? {
      range: [...b.range(u)].map(([k, p]) => k + ':' + p.map(key).join('>')),
      attack: b.canAct(u) ? b.targets(u, false).map((t) => t.id + ':' + JSON.stringify(b.prediction(u, t, false))) : [],
      // 画面は、スキルを持つユニットの時だけスキルの対象を問い合わせる(スキルのないユニットの旧 targets(u, true) は使われない値)
      skill: b.canAct(u) && ['magic', 'heal'].includes(u.skill || '') ? b.targets(u, true).map((t) => t.id) : [],
    } : null,
  };
}

interface Stats { games: number; steps: number; ops: Record<string, number>; results: Record<string, number>; restores: number; levelUps: number; maxLevel: number }

function play(seed: number, style: number, stats: Stats, fighters?: string[]) {
  const rnd = makeRng(seed), any = <T>(a: T[]): T => a[Math.floor(rnd() * a.length)];
  let old: StageOne = oldEpisodeBattle(false), api: StageOne = apiEpisodeBattle(false);
  const both = <T>(name: string, f: (b: StageOne) => T): T => {
    const a = f(old), b = f(api);
    assert.deepEqual(json(b), json(a), `seed=${seed} ${name} の戻り値`);
    stats.ops[name] = (stats.ops[name] || 0) + 1;
    return a;
  };
  const same = (where: string) => assert.deepEqual(look(api), look(old), `seed=${seed} ${where}`);
  same('開始時');
  // 勝ち筋をたどる回: 指定した味方だけが攻める(経験値が集まり、レベルアップまで進む)。取り消し→やり直しと読み込みをはさむ
  for (let turn = 0; fighters && turn < 40 && old.phase === 'ally'; turn++) {
    for (const id of ['lilia', 'mina']) {
      if (old.phase !== 'ally') break;
      const doIt = () => {
        both('select', (b) => b.select(id));
        const u = old.selected!, foes = old.living('enemy');
        if (fighters.includes(id) && foes.length) {
          // いまの位置から届かなければ、届くマス(なければ最も近づくマス)へ動く
          if (!old.targets(u).length) {
            const cells = [...old.range(u).values()].map((p) => p.at(-1)!).filter((c) => key(c) !== key(u));
            const d = (c: { x: number; y: number }) => Math.min(...foes.map((e) => Math.abs(e.x - c.x) + Math.abs(e.y - c.y)));
            const hit = cells.filter((c) => d(c) >= 1 && d(c) <= u.range), to = (hit.length ? hit : cells).reduce((a, c) => (d(c) < d(a) ? c : a), (hit.length ? hit : cells)[0]);
            if (to) both('previewMove', (b) => b.previewMove({ ...to }));
          }
          const ts = old.targets(u);
          if (ts.length) { const t = ts.reduce((a, c) => (c.hp < a.hp ? c : a)); assert.ok(both('attack', (b) => b.act(b.units.find((x) => x.id === t.id)!))); return; }
        }
        assert.ok(both('wait', (b) => b.wait()));
      };
      doIt(); same(`勝ち筋 turn=${turn} ${id}`);
      if (old.phase === 'ally' && rnd() < 0.2) { assert.ok(both('undo', (b) => b.undoLastAction())); same(`勝ち筋 turn=${turn} ${id} 取り消し後`); doIt(); same(`勝ち筋 turn=${turn} ${id} やり直し後`); }
      if (old.phase === 'ally' && rnd() < 0.2) { const sa = save(old); old = reopen('old', save(api)); api = reopen('api', sa); same(`勝ち筋 turn=${turn} ${id} 読み込み後`); stats.restores++; }
      stats.steps++;
    }
    if (old.phase === 'ally') { const pa: string[] = [], pb: string[] = []; uiEnemyPhase(old, pa); uiEnemyPhase(api, pb); assert.deepEqual(pb, pa, `seed=${seed} 敵の経路と標的`); same(`勝ち筋 turn=${turn} 敵フェイズ後`); stats.ops.enemyPhase = (stats.ops.enemyPhase || 0) + 1; }
  }
  for (let step = 0; step < 400 && old.phase !== 'victory' && old.phase !== 'defeat'; step++) {
    const r = rnd(), u = old.selected, can = old.canAct(u);
    if (r < 0.15 || !u) { const id = any(old.units).id; both('select', (b) => b.select(id)); }
    else if (r < 0.2) both('undo', (b) => b.undoLastAction());
    else if (r < 0.23) both('cancelMove', (b) => b.cancelMove());
    else if (r < 0.25) both('clearUndo', (b) => { b.lastAction = undefined; return !!b.lastAction; });
    else if (can && !old.pendingMove && r < 0.5) {
      // style 1・2 は敵へ近づく移動を選ぶ(勝ち筋まで進めるため)
      const cells = [...old.range(u).values()].map((p) => p.at(-1)!), foes = old.living('enemy');
      const d = (c: { x: number; y: number }) => Math.min(...foes.map((f) => Math.abs(f.x - c.x) + Math.abs(f.y - c.y)));
      const to = style && foes.length ? cells.reduce((a, c) => (Math.abs(d(c) - u.range) < Math.abs(d(a) - u.range) ? c : a)) : any(cells);
      both('previewMove', (b) => b.previewMove({ ...to }));
    }
    else if (can && r < 0.85) {
      const skill = rnd() < 0.1, pool = style && rnd() < 0.95 ? old.targets(u, skill) : old.units;
      const t = pool.length ? any(pool) : any(old.units);
      both(skill ? 'skill' : 'attack', (b) => b.act(b.units.find((x) => x.id === t.id)!, skill));
    }
    else if (can && r < 0.92) both('wait', (b) => b.wait());
    else if (style < 2 || !old.available.length || rnd() < 0.3) { const pa: string[] = [], pb: string[] = []; uiEnemyPhase(old, pa); uiEnemyPhase(api, pb); assert.deepEqual(pb, pa, `seed=${seed} 敵の経路と標的`); stats.ops.enemyPhase = (stats.ops.enemyPhase || 0) + 1; }
    same(`step=${step}`);
    // 保存データの読み込み: 同じ実装どうし、旧→新、新→旧
    if (rnd() < 0.12) {
      const sa = save(old), sb = save(api), mode = Math.floor(rnd() * 3);
      assert.deepEqual(sb, sa);
      if (mode === 0) { old = reopen('old', sa); api = reopen('api', sb); }
      else if (mode === 1) { old = reopen('old', sa); api = reopen('api', sa); } // 旧実装の保存データを新しい窓口で読む
      else { old = reopen('old', sb); api = reopen('api', sb); }                   // 新しい窓口の保存データを旧実装で読む
      same(`step=${step} 読み込み後(mode ${mode})`);
      stats.restores++;
    }
    stats.steps++;
  }
  stats.games++;
  stats.results[old.phase] = (stats.results[old.phase] || 0) + 1;
  for (const a of old.units) if (a.growth) { stats.levelUps += a.growth.level - 1; stats.maxLevel = Math.max(stats.maxLevel, a.growth.level); }
  // 戦闘後に ADV へ渡す値(leaveCombat が保存する味方の一覧)も同じ
  assert.deepEqual(json(api.units.filter((x) => x.team === 'ally')), json(old.units.filter((x) => x.team === 'ally')));
}

test('第1話: 戦闘APIで進める窓口は、旧実装と保存データ・経験値と成長・移動範囲・対象・予測・敵の動きが一致する', (t) => {
  const stats: Stats = { games: 0, steps: 0, ops: {}, results: {}, restores: 0, levelUps: 0, maxLevel: 1 };
  for (let i = 0; i < 120; i++) play(700 + i * 173, i % 3, stats);
  for (let i = 0; i < 60; i++) play(40000 + i * 59, 0, stats, [['lilia', 'mina'], ['mina'], ['lilia']][i % 3]);
  t.diagnostic(`${stats.games} 戦 / ${stats.steps} 操作 / 読み込み ${stats.restores} / レベルアップ ${stats.levelUps} 回(最高 Lv.${stats.maxLevel})/ 操作の内訳 ${JSON.stringify(stats.ops)} / 結果 ${JSON.stringify(stats.results)}`);
  assert.ok(stats.results.victory > 20 && stats.results.defeat > 5, JSON.stringify(stats.results));
  for (const k of ['select', 'undo', 'cancelMove', 'previewMove', 'attack', 'wait', 'enemyPhase', 'clearUndo']) assert.ok(stats.ops[k] > 10, k);
  assert.ok(stats.restores > 100 && stats.levelUps > 20);
});

test('第1話: 初期状態は現行の値のまま(リリアとミーナ、狼3体。能力値・位置・経験値)', () => {
  const b = apiEpisodeBattle(false);
  assert.deepEqual(json(b.units), json(oldEpisodeBattle(false).units));
  assert.deepEqual(b.units.map((u) => [u.id, u.name, u.hp, u.atk, u.def, u.move, u.range, u.x, u.y]), [
    ['lilia', 'リリア', 32, 12, 4, 3, 1, 4, 8], ['mina', 'ミーナ', 26, 11, 3, 3, 3, 3, 9],
    ['w1', '狼 W1', 18, 7, 2, 3, 1, 4, 5], ['w2', '狼 W2', 18, 7, 2, 3, 1, 7, 4], ['w3', '狼 W3', 18, 7, 2, 3, 1, 6, 2],
  ]);
  assert.deepEqual(json(b.map), json(oldEpisodeBattle(false).map));
});

test('第1話: 攻撃で経験値+10、撃破で+30。100でレベルが上がり、能力値が上がる。取り消すと元に戻る', () => {
  const b = apiEpisodeBattle(false), refs = new Map<string, Unit>(b.units.map((u) => [u.id, u]));
  const lilia = refs.get('lilia')!, w1 = refs.get('w1')!;
  b.select('lilia'); assert.ok(b.previewMove({ x: 4, y: 6 }));
  assert.ok(b.act(w1));
  assert.deepEqual(lilia.growth, { name: 'リリア', level: 1, exp: 10, speed: 0 });
  assert.deepEqual(b.log.slice(-2), ['リリア → 狼 W1：ダメージ −10', 'リリア EXP +10']);
  assert.ok(b.undoLastAction());
  assert.deepEqual(lilia.growth, { name: 'リリア', level: 1, exp: 0, speed: 0 });
  assert.equal(w1.hp, 18); assert.equal(key(lilia), '4,8');
  // 撃破で+30、レベルアップ(保存データから経験値95の状態を作る)
  const s = save(b) as unknown as StageSave; s.units[0].growth!.exp = 95; s.units[2].hp = 1; s.lastAction = undefined;
  const c = apiEpisodeBattle(false).restoreSave(s), o = Object.assign(oldEpisodeBattle(false), json(s));
  for (const x of [c, o]) { x.select('lilia'); assert.ok(x.previewMove({ x: 4, y: 6 })); assert.ok(x.act(x.units[2])); }
  assert.deepEqual(json(c.units), json(o.units));
  assert.deepEqual(c.units[0].growth, { name: 'リリア', level: 2, exp: 25, speed: 0 });
  assert.deepEqual([c.units[0].maxHp, c.units[0].atk, c.units[0].def], [34, 13, 4]);
  assert.deepEqual(c.log.slice(-3), ['リリア → 狼 W1：ダメージ −1', 'リリア EXP +30', 'リリア Lv.2 に成長！']);
  for (const u of b.units) assert.equal(u, refs.get(u.id), '画面が持つ参照は同じオブジェクトのまま');
});
