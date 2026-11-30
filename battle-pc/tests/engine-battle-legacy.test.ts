/**
 * 戦闘API(legacy-s01 ルールセット)が、旧本編の戦闘コードと同じ結果になることの検査。
 *
 * 同じ操作列を「旧クラス(StageOne / HollowBattle + 旧画面の敵フェイズ進行)」と「新しい戦闘API」の両方に適用し、
 * 1操作ごとに 盤面(全ユニットの全項目)・ラウンド・フェイズ・結果・仮移動・残り回数・取り消し可否・
 * 合法手の一覧・敵の攻撃範囲・ログの文 を突き合わせる。
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { BATTLES, createBattle, restoreBattle, type ActionCommand, type Battle, type BattleEvent, type Command } from '../src/engine/battle/index.ts';
import { makeRng } from '../src/engine/core.ts';
import { BATTLE_OF, OldDriver, cloneOld, legacyLog, newState, type LegacyKind } from '../tools/battle/legacy-oracle.ts';

const KINDS: LegacyKind[] = ['s01', 'ep01', 'ep02'];
const same = (a: unknown, b: unknown, msg: string) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), msg);

interface Stats { games: number; steps: number; results: Record<string, number>; events: Record<string, number>; commands: Record<string, number>; illegal: number; restores: number }
const newStats = (): Stats => ({ games: 0, steps: 0, results: {}, events: {}, commands: {}, illegal: 0, restores: 0 });

function compare(kind: LegacyKind, old: OldDriver, nw: Battle, where: string) {
  const view = nw.view();
  same(newState(kind, nw.snapshot(), view), old.state(), where + ' 盤面');
  same(nw.legalActions(), old.legal(), where + ' 合法手');
  same(view.prompt ? { attacker: view.prompt.attacker, target: view.prompt.target } : null, old.prompt, where + ' 問い合わせ');
  if (view.result === null && view.phase === 'ally') same(nw.threatCells(), [...old.b.threats()], where + ' 敵の攻撃範囲');
  const ended = old.b.phase === 'victory' || old.b.phase === 'defeat';
  assert.equal(view.result, ended ? old.b.phase : null, where + ' 結果');
}

/** 乱数で操作を選ぶ。style 0 = でたらめ、1 = 攻められるなら攻める、2 = 攻める+近づく */
function pick(nw: Battle, rnd: () => number, style: number): Command {
  const legal = nw.legalActions(), view = nw.view();
  const any = <T>(a: T[]): T => a[Math.floor(rnd() * a.length)];
  if (view.prompt) return any(legal);
  const acts = legal.filter((c) => c.type === 'attack' || c.type === 'skill');
  const waits = legal.filter((c) => c.type === 'wait') as ActionCommand[];
  const r = rnd();
  if (view.canUndo && r < 0.04) return { type: 'undo' };
  if (view.pendingMove && r < 0.08) return { type: 'cancelMove' };
  if (waits.length && r < 0.16) { const w = any(waits); return { type: 'move', unit: w.unit, to: w.to! }; } // 仮移動(いまの位置なら非合法 → 非合法の扱いも比べる)
  if (view.pendingMove && r < 0.24) { // 仮移動した位置のまま行動(to を付けない)
    const here = view.units.find((u) => u.id === view.pendingMove!.unit)!;
    const c = legal.filter((x) => 'unit' in x && x.unit === here.id && 'to' in x && x.to && x.to.x === here.x && x.to.y === here.y);
    if (c.length) { const { to: _to, ...rest } = any(c) as Extract<Command, { to?: unknown }>; return rest as Command; }
  }
  if (!waits.length || r > (style ? 0.97 : 0.9)) return { type: 'endPhase' };
  if (acts.length && (style > 0 || rnd() < 0.5)) return any(acts);
  if (style === 2) { // いちばん近い敵へ寄る
    const foes = view.units.filter((u) => u.side === 'enemy' && u.onField);
    const unit = waits[0].unit, mine = waits.filter((w) => w.unit === unit);
    const d = (w: { to?: { x: number; y: number } }) => Math.min(...foes.map((f) => Math.abs(f.x - w.to!.x) + Math.abs(f.y - w.to!.y)), 99);
    return mine.reduce((a, b) => (d(b) < d(a) ? b : a));
  }
  return any(waits);
}

/** わざと非合法な操作を作る */
function illegal(nw: Battle, rnd: () => number): Command {
  const view = nw.view(), any = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
  const u = any(view.units), t = any(view.units), to = { x: Math.floor(rnd() * (view.width + 2)) - 1, y: Math.floor(rnd() * (view.height + 2)) - 1 };
  const kinds: Command[] = [
    { type: 'attack', unit: u.id, to, target: t.id }, { type: 'skill', unit: u.id, to, target: t.id }, { type: 'attack', unit: u.id, target: t.id },
    { type: 'skill', unit: u.id, target: t.id }, { type: 'wait', unit: u.id, to }, { type: 'move', unit: u.id, to }, { type: 'respond', accept: true }, { type: 'cancelMove' }, { type: 'undo' },
  ];
  return any(kinds);
}

function playGame(kind: LegacyKind, seed: number, style: number, stats: Stats) {
  const def = BATTLES[BATTLE_OF[kind]], rnd = makeRng(seed);
  const old = new OldDriver(kind);
  let nw = createBattle(def, { seed });
  let oldLogLen = old.b.log.length;
  compare(kind, old, nw, `${kind} seed=${seed} 開始時`);
  for (let step = 0; step < 600 && nw.view().result === null; step++) {
    const where = `${kind} seed=${seed} step=${step}`;
    // 非合法な操作: 新旧とも拒否し、新しいAPIの盤面は変わらない
    if (rnd() < 0.15) {
      const bad = illegal(nw, rnd), before = JSON.stringify(nw.snapshot());
      const probe = new OldDriver(kind, cloneOld(old.b));
      if (!old.prompt || bad.type === 'respond') {
        const r = nw.check(bad), o = old.prompt ? true : probe.apply(bad);
        assert.equal(r.ok, o, `${where} 合法性 ${JSON.stringify(bad)}`);
        if (!r.ok) { assert.equal(nw.apply(bad).ok, false); assert.equal(JSON.stringify(nw.snapshot()), before, where + ' 非合法な操作で盤面が変わった'); stats.illegal++; }
      }
    }
    const cmd = pick(nw, rnd, style);
    const r = nw.apply(cmd), o = old.apply(cmd);
    assert.equal(r.ok, o, `${where} ${JSON.stringify(cmd)} の合否${r.ok ? '' : ': ' + (r as { reason: string }).reason}`);
    stats.commands[cmd.type] = (stats.commands[cmd.type] || 0) + 1;
    if (r.ok) {
      for (const e of r.events) stats.events[e.type] = (stats.events[e.type] || 0) + 1;
      // ログ: 出来事から組み立てた文が、旧コードが足した文と同じ
      const lines = legacyLog(kind, r.events, nw.view());
      if (cmd.type !== 'undo') {
        assert.ok(lines.length <= 40);
        same(lines, lines.length ? old.b.log.slice(-lines.length) : [], where + ' ログ');
        if (oldLogLen + lines.length <= 40) assert.equal(old.b.log.length, oldLogLen + lines.length, where + ' ログの行数');
      }
      oldLogLen = old.b.log.length;
    }
    compare(kind, old, nw, where);
    // 途中保存 → JSON → 復元しても同じ続きになる(復元した側で続行する)
    if (rnd() < 0.2) { nw = restoreBattle(def, JSON.parse(JSON.stringify(nw.snapshot()))); compare(kind, old, nw, where + ' 復元後'); stats.restores++; }
    stats.steps++;
  }
  const v = nw.view();
  stats.games++;
  const k = v.result ? `${v.result}/${v.outcome}` : 'unfinished';
  stats.results[k] = (stats.results[k] || 0) + 1;
}

const all: Record<LegacyKind, Stats> = { s01: newStats(), ep01: newStats(), ep02: newStats() };
for (const kind of KINDS) {
  test(`${kind}: 乱数で選んだ操作列で、旧コードと盤面・合法手・ログ・結果が一致する`, () => {
    for (let i = 0; i < 90; i++) playGame(kind, 1000 + i * 7919 + KINDS.indexOf(kind), i % 3, all[kind]);
  });
}

test('検査が実際に通った場面の広さ(勝敗の両方、迎撃の使用・不使用、取り消し、成長、増援、復元)', (t) => {
  const { s01, ep01, ep02 } = all;
  for (const [k, s] of Object.entries(all)) t.diagnostic(`${k}: ${s.games} 戦 / ${s.steps} 操作 / 非合法 ${s.illegal} / 復元 ${s.restores} / 結果 ${JSON.stringify(s.results)}`);
  for (const s of [s01, ep01, ep02]) { assert.equal(s.games, 90); assert.ok(s.illegal > 50, '非合法な操作の検査回数'); assert.ok(s.restores > 50, '復元の検査回数'); assert.ok(s.commands.undo > 5); assert.ok(s.commands.move > 20); assert.ok(s.commands.cancelMove > 3); }
  assert.ok(s01.results['victory/rout'] > 0 && s01.results['defeat/leaderDown'] > 0, JSON.stringify(s01.results));
  assert.ok(ep01.results['victory/rout'] > 0 && ep01.results['defeat/leaderDown'] > 0, JSON.stringify(ep01.results));
  for (const k of ['victory/held', 'victory/withdrawn', 'defeat/breach', 'defeat/fallen']) assert.ok(ep02.results[k] > 0, k + ' ' + JSON.stringify(ep02.results));
  assert.ok(s01.events.intercepted > 0 && s01.events.promptOpened > s01.events.intercepted, '迎撃の使用と不使用');
  assert.ok(s01.events.unitArrived > 100 && s01.events.unitRested > 0);
  assert.ok(ep01.events.levelUp > 0 && ep01.events.expGained > 100);
  assert.ok(ep02.events.healed > 0 && ep02.events.flagSet > 0);
  assert.ok(s01.events.healed > 0, 'S01 の回復');
});

test('第2話: 既存の正規ルート(tests/ep02-routes.json)を新しいAPIでたどると、同じ結果とフラグになる', () => {
  for (const route of JSON.parse(readFileSync('tests/ep02-routes.json', 'utf8'))) {
    const b = createBattle(BATTLES['ep02-hollow']);
    const events: BattleEvent[] = [];
    for (const [id, to, target] of route.steps as [string, string, string?][]) {
      const [x, y] = (to || '0,0').split(',').map(Number);
      const cmd: Command = id === 'end' ? { type: 'endPhase' } : target ? { type: target === 'lilia' ? 'skill' : 'attack', unit: id, to: { x, y }, target } : { type: 'wait', unit: id, to: { x, y } };
      const r = b.apply(cmd);
      assert.ok(r.ok, JSON.stringify(cmd) + (r.ok ? '' : r.reason));
      events.push(...r.events);
    }
    const v = b.view();
    assert.equal(v.outcome, route.outcome);
    assert.equal(v.flags.ch2_battle_healed === true, route.heal);
    assert.equal(v.result, ['held', 'withdrawn'].includes(route.outcome) ? 'victory' : 'defeat');
    // ADV へ渡す出来事: 終了は1回だけ、結果の種類つきで出る
    const ends = events.filter((e) => e.type === 'battleEnded');
    assert.equal(ends.length, 1);
    assert.deepEqual(ends[0], { type: 'battleEnded', result: v.result, outcome: route.outcome });
    if (route.outcome === 'held') assert.equal(v.round, 4);
  }
});
