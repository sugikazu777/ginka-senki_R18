/**
 * 仮想プレイ時間(tools/lab/playtime.ts)と、シミュレーターの playtime.json / playtime.csv。
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { BattleState } from '../src/engine/index.ts';
import { PLAYTIME_DEFAULTS, battleTime, playtimeParams } from '../tools/lab/playtime.ts';

const PC = path.resolve(import.meta.dirname, '..');
const V8 = path.resolve(PC, '../lab/ginka-slg-lab-v0.3.0/configs/ginka_patch_v8.json');

test('仮想プレイ時間: 記録から、考える時間・演出・切り替えを足す', () => {
  const st = {
    units: [{ uid: 'lilia', team: 'player' }, { uid: 'wolf#1', team: 'enemy' }, { uid: 'wolf#2', team: 'enemy' }, { uid: 'wolf#3', team: 'enemy' }],
    log: [
      { type: 'turn', t: 1 },
      { type: 'action', t: 1, unit: 'lilia', kind: 'attack', moved: true },
      { type: 'strike', t: 1, att: 'lilia', tgt: 'wolf#1', kill: true },
      { type: 'enemyPhase', t: 1 }, // wolf#2 だけが動く(wolf#3 は次のターンの増援)
      { type: 'turn', t: 2 },
      { type: 'reinforce', t: 2, units: ['wolf#3'] },
      { type: 'action', t: 2, unit: 'lilia', kind: 'wait', moved: false },
      { type: 'enemyPhase', t: 2 }, // wolf#2・wolf#3
      { type: 'strike', t: 2, att: 'wolf#2', tgt: 'lilia', kill: false },
    ],
  } as unknown as BattleState;
  const p = PLAYTIME_DEFAULTS, t = battleTime(st, p);
  assert.equal(t.think, p.survey + p.think + p.thinkWait);
  assert.ok(Math.abs(t.anim - (p.move + 2 * p.strike + 3 * p.enemyMove)) < 1e-9);
  assert.equal(t.overhead, p.battle + 4 * p.phase);
  assert.equal(t.total, t.think + t.anim + t.overhead);
});

test('仮想プレイ時間: 撤退でやり直す戦闘は最初の撤退まで。やり直した戦闘は盤面を見る時間が短い', () => {
  const st = {
    units: [{ uid: 'mina', team: 'player' }, { uid: 'wolf#1', team: 'enemy' }],
    log: [
      { type: 'turn', t: 1 }, { type: 'action', t: 1, unit: 'mina', kind: 'wait', moved: true }, { type: 'enemyPhase', t: 1 },
      { type: 'strike', t: 1, att: 'wolf#1', tgt: 'mina', kill: true }, { type: 'retreat', t: 1, unit: 'mina', by: 'wolf#1' },
      { type: 'turn', t: 2 }, { type: 'enemyPhase', t: 2 }, { type: 'turn', t: 3 },
    ],
  } as unknown as BattleState;
  const p = PLAYTIME_DEFAULTS, full = battleTime(st, p), quit = battleTime(st, p, { untilRetreat: true }), retry = battleTime(st, p, { retry: true });
  assert.equal(full.overhead - quit.overhead, 3 * p.phase, '撤退の後の3回の切り替えは数えない');
  assert.ok(Math.abs(full.anim - quit.anim - p.enemyMove) < 1e-9, '撤退の後の敵フェイズの演出も数えない');
  assert.equal(full.think - retry.think, p.survey - p.surveyRetry);
});

test('仮想プレイ時間: 値は環境変数で上書きできる。知らない項目と負の値は受け付けない', () => {
  assert.equal(playtimeParams('{"think":12}').think, 12);
  assert.throws(() => playtimeParams('{"nosuch":1}'), /知らない項目/);
  assert.throws(() => playtimeParams('{"think":-1}'), /0 以上/);
});

test('仮想プレイ時間: シミュレーターが playtime.json と playtime.csv を書く。やり直しの時間も含める', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'playtime-'));
  try {
    const sim = (name: string, env: Record<string, string>) => {
      const out = path.join(tmp, name), e = { ...process.env, ...env } as Record<string, string>;
      const r = spawnSync(process.execPath, ['--import', 'tsx', path.join(PC, 'tools/lab/sim.ts'), '--config', V8, '--ai', 'b', '--n', '3', '--seed', '1', '--out', out], { cwd: PC, encoding: 'utf8', env: e });
      assert.equal(r.status, 0, r.stderr);
      return { json: JSON.parse(fs.readFileSync(path.join(out, 'playtime.json'), 'utf8')), rows: fs.readFileSync(path.join(out, 'playtime.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',')) };
    };
    const a = sim('a', { GINKA_AI_RESET: '0' }), r = sim('r', { GINKA_AI_RESET: '2' });
    assert.ok(a.json.campaign.minAllAvg > 0);
    for (const row of a.rows) assert.equal(row[4], row[5], 'やり直しなしなら、戦闘の時間 = やり直しを含めた時間');
    const retried = r.rows.filter((row) => Number(row[3]) > 1);
    assert.ok(retried.length > 0, 'やり直しが起きる');
    for (const row of retried) assert.ok(Number(row[5]) > Number(row[4]), 'やり直した戦闘の時間も足す');
    assert.ok(r.json.campaign.minAllAvg > a.json.campaign.minAllAvg);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
