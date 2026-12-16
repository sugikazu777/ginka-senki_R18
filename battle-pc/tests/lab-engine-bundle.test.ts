/**
 * SLG LAB の画面を共通戦闘エンジンで動かす(js/engine.bundle.js)ことの検査。
 *
 *  - engine.bundle.js は、いまのエンジンから npm run lab:bundle で作ったものと同じ
 *  - 画面と同じ順(data.js → data_ext.js → engine.bundle.js → preset_v6〜v8.js)で読み込むと、画面が使う SRPG の
 *    Config / core / lab がそろい、既定の設定が ginka_v8(全15話)になり、会話の文とボスの台詞が付く
 *  - 同じ設定・同じシード・同じ味方AI(AI-B)で戦うと、LAB 自身の戦闘コード(照合用の原本)と同じ戦闘ログになる
 *  - LAB 自身の戦闘コード(js/config.js・core.js・lab.js)は凍結している(書き換えると、このテストが止める)
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
// @ts-expect-error JS のビルド用スクリプト(型は無い)
import { bundle, OUT } from '../tools/lab/browser/build.mjs';

const PC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LAB = path.resolve(PC, '../lab/ginka-slg-lab-v0.3.0');
const src = (f: string) => fs.readFileSync(path.join(LAB, f), 'utf8');

/* eslint-disable @typescript-eslint/no-explicit-any */
function load(files: string[]): any {
  const store: Record<string, string> = {};
  const ctx: any = { console, localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); }, removeItem: (k: string) => { delete store[k]; } } };
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(src(f), ctx, { filename: f });
  return ctx.SRPG;
}
const BUNDLE = ['js/data.js', 'js/data_ext.js', 'js/engine.bundle.js', 'js/preset_v6.js', 'js/preset_v7.js', 'js/preset_v8.js'];
const LEGACY = ['js/data.js', 'js/data_ext.js', 'js/config.js', 'js/preset_v6.js', 'js/preset_v7.js', 'js/preset_v8.js', 'js/core.js', 'js/lab.js'];
const AIB = fs.readFileSync(path.join(PC, 'tools/lab/reference/lab-v0.2.0-aiB/tools/ai/ai_b.js'), 'utf8');
function aiB(S: any) { const m: any = { exports: null }; new Function('module', AIB)(m); return m.exports(S); }

test('engine.bundle.js は、いまのエンジンから作ったものと同じ(npm run lab:bundle)', async () => {
  assert.equal(fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n'), await bundle());
});

test('画面と同じ順で読み込むと、共通エンジンの SRPG がそろい、既定は ginka_v8', () => {
  const S = load(BUNDLE), K = S.Config;
  assert.equal(K.ENGINE, 'common-engine'); assert.equal(K.APP_VERSION, '0.5.0');
  assert.equal(K.DEFAULT_PRESET, 'ginka_v8');
  for (const p of ['orig_fable', 'ginka_base', 'ginka_patch_v1', 'ginka_v6', 'ginka_v7', 'ginka_v8']) assert.equal(typeof K.PRESETS[p], 'function', p);
  const cfg = K.loadStored();
  assert.equal(cfg.preset, 'ginka_v8');
  K.apply(cfg);
  assert.equal(S.STAGES.length, 15); assert.equal(S.CFG.exp.maxLv, 30);
  // 画面(js/ui.js・js/labui.js)が使う関数
  for (const f of ['validate', 'apply', 'preset', 'loadStored', 'store', 'passiveDesc']) assert.equal(typeof K[f], 'function', 'Config.' + f);
  for (const f of ['terrain', 'milestone', 'alive', 'unitAt', 'lord', 'startPhase', 'standardRoster', 'reachable', 'objectiveText', 'loseText', 'endAction', 'canStop', 'zocTiles', 'usePotion', 'tierFor', 'threatTiles', 'syncRoster', 'spawnReinforcements', 'resolveCombat', 'rangeTiles', 'planEnemy', 'pathTo', 'outcome', 'key', 'joinRoster', 'inRange', 'healTargets', 'healAmount', 'forecast', 'finish', 'doHeal', 'dist', 'dangerZone', 'createBattle', 'canSeize']) assert.equal(typeof S.core[f], 'function', 'core.' + f);
  for (const f of ['review', 'bundle', 'begin']) assert.equal(typeof S.lab[f], 'function', 'lab.' + f);
  for (const k of ['SPRITES', 'PORTRAITS', 'SPEAKERS', 'TILE_IMAGES', 'BG_IMAGES', 'WEAPON_ICON', 'WEAPON_TYPE_NAME', 'ENDING']) assert.ok(S[k], k);
  // 会話の文とボスの台詞(戦闘のデータには無いので、data.js・data_ext.js から付ける)
  const D = load(['js/data.js', 'js/data_ext.js']);
  const J = (v: unknown) => JSON.stringify(v);
  assert.ok(D.STAGES[0].intro.length > 0);
  assert.equal(J(S.STAGES[0].intro), J(D.STAGES[0].intro));
  assert.equal(J(S.STAGES[8].intro), J(D.EXT.STAGES[2].intro));
  assert.equal(S.BOSSES.elvira.pre, D.EXT.BOSSES.elvira.pre);
  // 保存した設定は、LAB 自身の戦闘コードで動いていた時と同じ場所から読む
  K.store(K.validate(K.preset('ginka_v7')).cfg);
  assert.equal(K.loadStored().preset, 'ginka_v7');
});

test('同じ設定・シード・AI-B なら、LAB 自身の戦闘コードと同じ戦闘ログになる(第1話・第7話・第13話・第15話)', () => {
  const run = (S: any, stageIdx: number, seed: number) => {
    // 凍結した LAB のコードは大盾の新しい設定(magicChance・adjDef・adjRes)を知らないので、外して比べる
    const cfg = S.Config.preset('ginka_v8'); for (const k of ['magicChance', 'adjDef', 'adjRes']) delete cfg.chars.fiona.passive[k];
    const C = S.core; S.Config.apply(S.Config.validate(cfg).cfg);
    const AI = aiB(S), roster = C.standardRoster(stageIdx), st = C.createBattle(stageIdx, roster, seed);
    S.lab.begin(st, roster, 'test');
    for (let guard = 0; guard < 60 && !C.outcome(st); guard++) {
      AI.playerTurn(st); if (C.outcome(st)) break;
      C.startPhase(st, 'enemy');
      for (const e of C.alive(st, 'enemy')) { if (!e.alive) continue; const p = C.planEnemy(st, e); e.x = p.x; e.y = p.y; if (p.target) C.resolveCombat(st, e, p.target); if (C.outcome(st)) break; }
      if (C.outcome(st)) break;
      st.turn++; C.spawnReinforcements(st); C.startPhase(st, 'player');
    }
    C.finish(st, C.outcome(st) || 'timeout');
    return JSON.stringify({ result: st.result, turn: st.turn, log: st.log, units: st.units.map((u: any) => [u.uid, u.hp, u.lv, u.exp, u.x, u.y, u.alive]) });
  };
  const A = load(BUNDLE), B = load(LEGACY);
  for (const [idx, seed] of [[0, 101], [6, 202], [12, 303], [14, 404]]) assert.equal(run(A, idx, seed), run(B, idx, seed), `第${idx + 1}話`);
});

test('LAB 自身の戦闘コードは凍結している(照合用の原本。変えるときは共通エンジンへ)', () => {
  const sums = fs.readFileSync(path.join(LAB, 'js/FROZEN-SHA256SUMS.txt'), 'utf8').trim().split('\n').filter((l) => /^[0-9a-f]{64} /.test(l));
  assert.ok(sums.length >= 3);
  for (const l of sums) { const [h, f] = l.split(/\s+\*?/); assert.equal(createHash('sha256').update(fs.readFileSync(path.join(LAB, 'js', f))).digest('hex'), h, f); }
});
