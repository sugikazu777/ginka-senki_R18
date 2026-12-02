/**
 * バランス分析用のイベントログ(tools/balance/events.ts、record-hook.ts)の検査。
 *
 *  - 戦闘のログから作ったイベントの行が、つじつまの合った並びになる(ターン、フェイズ、EXP の獲得前後、レベルアップ)
 *  - EXP の獲得とレベルアップが別のイベントで、レベルアップに発生ターン・フェイズ・レベルの変化・きっかけが入る
 *  - イベントから数えたレベルアップ回数・EXP が、エンジンの集計(LAB の chars.csv と同じもの)と一致する
 *  - イベントログを取っても、戦闘の結果は1バイトも変わらない(LAB のツールの出力で比べる)
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createEngine, runCampaign, runStage, seedFor, type BattleState, type RosterEntry } from '../src/engine/index.ts';
import { createSimpleAi } from '../tools/lab/ai/simple.ts';
import { checkEvents, growthFromEvents, normalizeBattle, toJsonLines, type EventRow } from '../tools/balance/events.ts';

const cfgFile = (name: string) => path.resolve('src/engine/data/lab', name);
const v3 = JSON.parse(fs.readFileSync(cfgFile('ginka_patch_v3_fable_020.json'), 'utf8'));
const v5 = JSON.parse(fs.readFileSync(cfgFile('ginka_patch_v5_challenge.json'), 'utf8'));

/** 簡易AI で通しを何試行か動かし、全戦闘の盤面を集める */
function battles(cfg: unknown, trials: number, seed: number): BattleState[] {
  const engine = createEngine(cfg), ai = createSimpleAi(engine), out: BattleState[] = [];
  for (let t = 0; t < trials; t++) runCampaign(engine, seed, t, ai.playerTurn, (b) => out.push(b.st));
  return out;
}

test('イベントログ: 全戦闘で、行のつじつまが合う。EXP とレベルアップは別のイベントで、発生ターン・フェイズ・前後の値が入る', () => {
  const engine = createEngine(v3);
  const all = [...battles(v3, 12, 307), ...battles(v5, 8, 619)];
  const seen: Record<string, number> = {}, reasons: Record<string, number> = {}, phases: Record<string, number> = {};
  let exp = 0, ups = 0, multi = 0;
  for (const st of all) {
    const before = JSON.stringify({ log: st.log, units: st.units, turn: st.turn, result: st.result });
    const rows = normalizeBattle(st);
    assert.equal(JSON.stringify({ log: st.log, units: st.units, turn: st.turn, result: st.result }), before, '盤面とログを書き換えない');
    assert.deepEqual(checkEvents(rows), [], `第${st.stageIdx + 1}話 seed ${st.seed}`);
    assert.deepEqual(JSON.parse(JSON.stringify(rows)), rows, 'JSON で往復できる');
    for (const r of rows) {
      seen[r.type] = (seen[r.type] ?? 0) + 1;
      assert.deepEqual([r.schema, r.stage, r.seed], [1, st.stageIdx + 1, st.seed]);
      if (r.type === 'strike') { // フェイズは、エンジンが攻撃に記録しているフェイズと同じ
        const orig = st.log.filter((e) => e.type === 'strike')[rows.filter((x) => x.type === 'strike').indexOf(r)] as { ph: string };
        assert.equal(r.phase, orig.ph);
      }
      if (r.type === 'exp') {
        exp++; reasons[r.reason as string] = (reasons[r.reason as string] ?? 0) + 1;
        for (const k of ['unit', 'amount', 'source', 'reason', 'lv_before', 'exp_before', 'lv_after', 'exp_after', 'level_ups']) assert.notEqual(r[k], undefined, k);
        if (r.source === 'combat') assert.ok(['active', 'counter'].includes(r.combat_role as string) && typeof r.against === 'string');
        if ((r.level_ups as number) > 1) multi++;
      }
      if (r.type === 'level_up') {
        ups++; phases[r.phase] = (phases[r.phase] ?? 0) + 1;
        const cause = rows[r.cause_seq as number];
        assert.deepEqual([cause.type, cause.unit, cause.turn, cause.phase], ['exp', r.unit, r.turn, r.phase], 'レベルアップは、きっかけの EXP 獲得と同じターン・同じフェイズ');
        assert.equal(r.cause_reason, cause.reason);
        assert.ok((r.level_from as number) >= (cause.lv_before as number) && (r.level_to as number) <= (cause.lv_after as number));
        assert.deepEqual(Object.keys(r.gains as object), ['hp', 'pow', 'skl', 'spd', 'def', 'res']);
      }
    }
    // エンジンの集計(LAB の chars.csv の元になる値)と一致する
    const agg = engine.lab.aggregate(st), growth = growthFromEvents(rows);
    for (const [id, c] of Object.entries(agg.perChar)) {
      const g = growth[id];
      assert.deepEqual([g.exp_gained, g.level_ups], [c.exp, c.levelUps], `${id}: EXP とレベルアップ回数が集計と同じ`);
      assert.equal(g.level_ups, (c.lvEnd as number) - (c.lvStart as number), `${id}: レベルアップ回数 = 終了Lv − 開始Lv`);
      assert.equal(g.levelup_turns.length, g.level_ups);
      assert.equal(g.first_levelup_turn, g.levelup_turns[0] ?? null);
      assert.ok(g.levelup_turns.every((t, i, a) => t >= 1 && t <= st.turn && (i === 0 || t >= a[i - 1])), 'レベルアップのターンは、戦闘のターンの範囲内で、並びが前後しない');
    }
    const end = rows.at(-1)!;
    assert.deepEqual([end.type, end.result, end.turns], ['battle_end', st.result, st.turn]);
    const defeats = rows.filter((r) => r.type === 'defeat');
    assert.equal(defeats.filter((r) => r.unit_team === 'enemy').length, agg.enemiesDefeated, '敵の撃破の数が集計と同じ');
    assert.equal(defeats.filter((r) => r.unit_team === 'player').length, st.log.filter((e) => e.type === 'retreat').length, '味方の戦闘不能の数がログと同じ');
  }
  // この検査が、必要な種類の出来事を実際に通っていること
  for (const t of ['battle_start', 'turn_start', 'enemy_phase_start', 'action', 'strike', 'defeat', 'heal', 'exp', 'level_up', 'reinforce', 'battle_end']) assert.ok(seen[t] > 0, t + ' を通っていない');
  assert.ok(reasons.kill > 0 && reasons.hit > 0 && reasons.heal > 0, 'EXP の理由(撃破・命中・回復)を通っている: ' + JSON.stringify(reasons));
  assert.ok(phases.player > 0 && phases.enemy > 0, '味方フェイズ・敵フェイズの両方でレベルアップが起きている: ' + JSON.stringify(phases));
  assert.ok(all.length >= 60 && exp > 1000 && ups > 200, `戦闘 ${all.length}、EXP ${exp}、レベルアップ ${ups}`);
  assert.equal(seen.other ?? 0, 0, '未対応の種類のログが無い');
  void multi;
});

test('イベントログ: EXP の理由と前後の値を、決まった1戦闘で確かめる', () => {
  const engine = createEngine(v3), ai = createSimpleAi(engine);
  const fresh = () => { const roster: RosterEntry[] = []; engine.core.joinRoster(roster, 0); return roster; };
  const st = runStage(engine, 0, fresh(), seedFor(307, 0, 0), 'sim-campaign', ai.playerTurn);
  const rows = normalizeBattle(st), exps = rows.filter((r) => r.type === 'exp'), ups = rows.filter((r) => r.type === 'level_up');
  assert.deepEqual(checkEvents(rows), []);
  // 最初の EXP 獲得は、開始時の Lv1・EXP0 から始まる
  const first = exps[0];
  assert.deepEqual([first.lv_before, first.exp_before, (first.lv_after as number) * 100 + (first.exp_after as number)], [1, 0, 100 + (first.amount as number)]);
  // 撃破で得た EXP には、倒した相手が入る。その相手の defeat が直前にある
  const kill = exps.find((r) => r.reason === 'kill')!;
  const defeat = rows.slice(0, kill.seq).reverse().find((r) => r.type === 'defeat')!;
  assert.deepEqual([defeat.unit, defeat.unit_team, defeat.by], [kill.against, 'enemy', kill.unit]);
  // レベルアップの行: 発生ターン、フェイズ、レベルの変化、きっかけ
  assert.ok(ups.length > 0);
  const up = ups[0], cause = rows[up.cause_seq as number];
  assert.deepEqual([up.level_from, up.level_to, up.nth_in_battle, up.turn, up.phase], [(cause.lv_after as number) - (cause.level_ups as number), (cause.lv_after as number) - (cause.level_ups as number) + 1, 1, cause.turn, cause.phase]);
  assert.match(toJsonLines(rows).split('\n')[up.seq], /"type":"level_up"/);
  // 同じ条件なら、同じイベントの行になる
  const again = runStage(engine, 0, fresh(), seedFor(307, 0, 0), 'sim-campaign', ai.playerTurn);
  assert.equal(toJsonLines(normalizeBattle(again)), toJsonLines(rows));
});

test('イベントログ: 記録しながら LAB のツールを動かしても、出力は1バイトも変わらない。全戦闘のイベントが取れる', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'balance-events-'));
  try {
    const sim = path.resolve('tools/lab/reference/lab-v0.2.0/tools/sim.js'), cfg = path.resolve('tools/lab/reference/lab-v0.2.0/configs/ginka_patch_v3_fable_020.json');
    const run = (name: string, hook: string, env: Record<string, string> = {}) => {
      const out = path.join(tmp, name);
      const r = spawnSync(process.execPath, ['--import', 'tsx', '--import', hook, sim, '--config', cfg, '--n', '3', '--seed', '307', '--out', out], { encoding: 'utf8', env: { ...process.env, ...env } });
      assert.equal(r.status, 0, r.stderr);
      return out;
    };
    const plain = run('plain', './tools/lab/compat/hook.ts');
    const recorded = run('recorded', './tools/balance/record-hook.ts', { GINKA_EVENTS_OUT: path.join(tmp, 'recorded') });
    const noOut = run('no-out', './tools/balance/record-hook.ts');
    for (const f of ['trials.csv', 'chars.csv', 'summary.json', 'config.json']) {
      assert.ok(fs.readFileSync(path.join(plain, f)).equals(fs.readFileSync(path.join(recorded, f))), `${f}: 記録あり・なしで同じ`);
      assert.ok(fs.readFileSync(path.join(plain, f)).equals(fs.readFileSync(path.join(noOut, f))), `${f}: 出力先を指定しない時も同じ`);
    }
    assert.equal(fs.existsSync(path.join(noOut, 'events.jsonl')), false);
    const rows = fs.readFileSync(path.join(recorded, 'events.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as EventRow);
    const meta = JSON.parse(fs.readFileSync(path.join(recorded, 'events.meta.json'), 'utf8'));
    const trials = fs.readFileSync(path.join(recorded, 'trials.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
    const chars = fs.readFileSync(path.join(recorded, 'chars.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
    // 戦闘は (話, シード) で決まる。trials.csv の全戦闘に、イベントがそろっている
    const byBattle = new Map<string, EventRow[]>();
    for (const r of rows) { const k = r.stage + '/' + r.seed; if (!byBattle.has(k)) byBattle.set(k, []); byBattle.get(k)!.push(r); }
    assert.deepEqual([...byBattle.keys()].sort(), trials.map((t) => t[1] + '/' + t[2]).sort());
    assert.deepEqual([meta.battles, meta.events], [trials.length, rows.length]);
    for (const t of trials) {
      const ev = byBattle.get(t[1] + '/' + t[2])!;
      assert.deepEqual(checkEvents(ev), []);
      assert.deepEqual([ev.at(-1)!.result, String(ev.at(-1)!.turns)], [t[3], t[4]], '結果とターン数が trials.csv と同じ');
      // レベルアップ回数と EXP が、chars.csv(lv_end − lv_start、exp)と同じ
      const growth = growthFromEvents(ev);
      for (const c of chars.filter((x) => x[0] === t[0] && x[1] === t[1])) {
        assert.deepEqual([growth[c[3]].level_ups, growth[c[3]].exp_gained], [Number(c[5]) - Number(c[4]), Number(c[15])], `試行 ${t[0]} 第${t[1]}話 ${c[3]}`);
      }
    }
    assert.ok(rows.filter((r) => r.type === 'level_up').length > 20);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('イベントログ: 出力先にすでにイベントログがある時は、上書きせずにエラーで止まる。既存の記録は変わらない', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'balance-events-keep-'));
  try {
    const sim = path.resolve('tools/lab/reference/lab-v0.2.0/tools/sim.js'), cfg = path.resolve('tools/lab/reference/lab-v0.2.0/configs/ginka_patch_v3_fable_020.json');
    const run = (events: string, simOut: string, seed: string) => spawnSync(process.execPath, ['--import', 'tsx', '--import', './tools/balance/record-hook.ts', sim, '--config', cfg, '--n', '1', '--seed', seed, '--out', simOut], { encoding: 'utf8', env: { ...process.env, GINKA_EVENTS_OUT: events } });
    const dir = path.join(tmp, 'run'), files = () => Object.fromEntries(fs.readdirSync(dir).sort().map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));
    assert.equal(run(dir, dir, '307').status, 0);
    const before = files();
    assert.ok(before['events.jsonl'].length > 1000 && before['events.meta.json'] && before['trials.csv']);

    // 同じ出力先へもう一度(別のシード): 何も動かす前に止まる。イベントログも、シミュレーションの出力も変わらない
    const again = run(dir, dir, '619');
    assert.equal(again.status, 2);
    assert.match(again.stderr, /events\.jsonl がすでにあります。既存のイベントログは上書きしません/);
    assert.deepEqual(files(), before, '既存のファイルは1文字も変わらない');

    // events.jsonl が無くても、件数の記録(events.meta.json)が残っていれば、上書きしない
    const metaOnly = path.join(tmp, 'meta-only');
    fs.mkdirSync(metaOnly); fs.writeFileSync(path.join(metaOnly, 'events.meta.json'), '{"keep":true}\n');
    const r2 = run(metaOnly, path.join(tmp, 'sim2'), '307');
    assert.equal(r2.status, 2);
    assert.equal(fs.readFileSync(path.join(metaOnly, 'events.meta.json'), 'utf8'), '{"keep":true}\n');
    assert.equal(fs.existsSync(path.join(metaOnly, 'events.jsonl')), false);
    assert.equal(fs.existsSync(path.join(tmp, 'sim2')), false, 'シミュレーションも始まっていない');

    // 新しい出力先なら記録できる。前の記録はそのまま
    const fresh = path.join(tmp, 'run2');
    assert.equal(run(fresh, fresh, '619').status, 0);
    assert.ok(fs.readFileSync(path.join(fresh, 'events.jsonl'), 'utf8').length > 1000);
    assert.deepEqual(files(), before);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('イベントログ: 味方が倒された戦闘の直後でも、次の戦闘の EXP の理由と相手を取り違えない', () => {
  // 敵フェイズ: 弓兵#2 がセレナを倒す(セレナに EXP は出ない)→ 傭兵#3 がリリアを攻撃し、リリアが反撃で倒す
  const strike = (att: string, tgt: string, role: string, dmg: number, hp: number, kill: boolean) => ({ type: 'strike', t: 3, ph: 'enemy', att, tgt, role, hit: true, crit: false, shield: false, dmg, hp, kill });
  const record = {
    stageIdx: 5, seed: 99, turn: 3, result: 'win',
    units: [
      { uid: 'lilia', id: 'lilia', team: 'player', cls: '騎士', lv: 11 }, { uid: 'serena', id: 'serena', team: 'player', cls: '魔導士', lv: 11 },
      { uid: 'archer#2', id: 'archer', team: 'enemy', cls: '弓兵', lv: 10 }, { uid: 'merc#3', id: 'merc', team: 'enemy', cls: '傭兵', lv: 9 },
    ],
    meta: { mode: 'sim-campaign', startRoster: [{ id: 'lilia', lv: 11, exp: 80 }, { id: 'serena', lv: 11, exp: 16 }], enemies: [{ uid: 'archer#2', cls: '弓兵', lv: 10, hp: 20 }, { uid: 'merc#3', cls: '傭兵', lv: 9, hp: 11 }] },
    log: [
      { type: 'turn', t: 3, alive: ['lilia', 'serena'] }, { type: 'enemyPhase', t: 3 },
      strike('archer#2', 'serena', 'active', 11, 0, true), { type: 'retreat', t: 3, unit: 'serena', by: 'archer#2' },
      strike('merc#3', 'lilia', 'active', 6, 26, false), strike('lilia', 'merc#3', 'counter', 11, 0, true),
      { type: 'exp', t: 3, unit: 'lilia', amt: 22, src: 'combat', lv: 12, exp: 2 }, { type: 'levelup', t: 3, unit: 'lilia', lv: 12, gains: [0, 0, 0, 1, 0, 0] },
      { type: 'end', t: 3, result: 'win' },
    ],
  };
  const rows = normalizeBattle(record as never);
  assert.deepEqual(checkEvents(rows), []);
  const exp = rows.find((r) => r.type === 'exp')!;
  assert.deepEqual([exp.reason, exp.combat_role, exp.against, exp.against_cls, exp.against_lv], ['kill', 'counter', 'merc#3', '傭兵', 9], '相手は傭兵#3(直前の戦闘の相手)。弓兵#2 ではない');
  assert.deepEqual([exp.lv_before, exp.exp_before, exp.lv_after, exp.exp_after, exp.level_ups], [11, 80, 12, 2, 1]);
  const defeats = rows.filter((r) => r.type === 'defeat').map((r) => [r.unit, r.unit_team, r.by]);
  assert.deepEqual(defeats, [['serena', 'player', 'archer#2'], ['merc#3', 'enemy', 'lilia']], '味方の戦闘不能と敵の撃破が、1回ずつ出る');
  const up = rows.find((r) => r.type === 'level_up')!;
  assert.deepEqual([up.level_from, up.level_to, up.phase, up.cause_reason, rows[up.cause_seq as number].unit], [11, 12, 'enemy', 'kill', 'lilia']);
});

test('イベントログ: 節目の加算(ginka_v6)が pow_bonus として、第3話・第5話の開始時に記録される', () => {
  const v6 = JSON.parse(fs.readFileSync(path.resolve('../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v6.json'), 'utf8'));
  const all = battles(v6, 12, 307);
  const byStage: Record<number, Record<string, number>> = {};
  let weapon = 0;
  for (const st of all) {
    const rows = normalizeBattle(st);
    assert.deepEqual(checkEvents(rows), [], `第${st.stageIdx + 1}話 seed ${st.seed}`);
    for (const r of rows) {
      if (r.type === 'weapon_change') weapon++;
      if (r.type !== 'pow_bonus') continue;
      assert.deepEqual([r.turn, r.phase, r.seq < rows.findIndex((x) => x.type === 'turn_start')], [1, 'player', true]);
      const unit = st.units.find((u) => u.uid === r.unit)!;
      assert.equal(r.bonus, unit.bonus);
      (byStage[st.stageIdx + 1] ??= {})[r.unit as string] = r.bonus as number;
    }
  }
  assert.equal(weapon, 0, '節目の加算の設定では、weapon_change は出ない');
  assert.deepEqual(Object.keys(byStage), ['3', '5'], '記録されるのは、節目の2話だけ');
  assert.deepEqual(byStage[3], { lilia: 3, mina: 3, eris: 5, fiona: 3 });
  assert.deepEqual(byStage[5], { lilia: 7, mina: 6, eris: 10, fiona: 6, serena: 6, rosa: 6 }); // ローザは第5話で加入。LAB と同じく、加入時の加算も記録される
});
