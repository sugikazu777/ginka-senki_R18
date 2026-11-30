/**
 * LAB 形式のツール(tools/sim.js や、各 AI の実行ツール)を、書き換えずに共通エンジンの上で動かしながら、
 * 全戦闘のイベントログを書き出すための読み込みフック(B-2 Phase 1。検証専用)。
 *
 * 使い方(battle-pc/ で):
 *   GINKA_EVENTS_OUT=<出力フォルダ> [GINKA_LAB_JS=<横取りする js フォルダ>] \
 *     node --import tsx --import ./tools/balance/record-hook.ts <LAB形式のツール>.js --n 5 --seed 1 --out <出力フォルダ>
 *
 * - tools/lab/compat/hook.ts と同じく、LAB の戦闘コード4本(data / config / core / lab)の読み込みを横取りして、共通エンジンの互換層を渡す。
 *   GINKA_LAB_JS を省くと、リポジトリの写し(tools/lab/reference/lab-v0.2.0/js)を横取りする。
 * - そのうえで、戦闘が終わるたびに(ツールが呼ぶ finish の後で)、その戦闘のログを読んで <GINKA_EVENTS_OUT>/events.jsonl へ足す。
 * - **戦闘の進行には何も足さない。** エンジンがすでに記録しているログを、終わった後で読むだけ。乱数も盤面も触らない。
 *   記録するのは、ツールが begin を呼んだ戦闘(本物の戦闘)だけ。AI が先読みのために作る仮の盤面は記録しない。
 * - GINKA_EVENTS_OUT が無ければ、記録せずに動く(compat/hook.ts と同じ動き)。
 */
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLegacyGlobal } from '../lab/compat/legacy-global.ts';
import { normalizeBattle, toJsonLines, type BattleRecord } from './events.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const refJs = path.resolve(process.env.GINKA_LAB_JS || path.resolve(here, '../lab/reference/lab-v0.2.0/js')) + path.sep;
const outDir = process.env.GINKA_EVENTS_OUT ? path.resolve(process.env.GINKA_EVENTS_OUT) : null;

/* eslint-disable @typescript-eslint/no-explicit-any */
const S = createLegacyGlobal() as any;
(globalThis as Record<string, unknown>).SRPG = S;
(globalThis as Record<string, unknown>).__GINKA_ENGINE_COMPAT__ = true;

if (outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, 'events.jsonl');
  fs.writeFileSync(file, '');
  const real = new WeakSet<object>(), written = new WeakSet<object>();
  let battles = 0, events = 0;
  const begin = S.lab.begin, finish = S.core.finish;
  S.lab.begin = (st: object, ...rest: unknown[]) => { real.add(st); return begin(st, ...rest); };
  S.core.finish = (st: object, ...rest: unknown[]) => {
    const r = finish(st, ...rest);
    if (real.has(st) && !written.has(st)) {
      written.add(st);
      const rows = normalizeBattle(st as BattleRecord);
      fs.appendFileSync(file, toJsonLines(rows));
      battles++; events += rows.length;
    }
    return r;
  };
  process.on('exit', () => { try { fs.writeFileSync(path.join(outDir, 'events.meta.json'), JSON.stringify({ schema: 1, battles, events, lab_js: refJs.replaceAll('\\', '/') }, null, 2) + '\n'); } catch { /* 出力先が消えていたら何もしない */ } });
}

const M = Module as any;
const load = M._load;
M._load = function (request: string, parent: unknown, isMain: boolean) {
  let resolved = '';
  try { resolved = M._resolveFilename(request, parent, isMain); } catch { /* 解決できないものは元の処理に任せる */ }
  if (resolved.startsWith(refJs)) {
    const name = path.basename(resolved);
    if (name === 'data.js' || name === 'core.js') return S;
    if (name === 'config.js') return S.Config;
    if (name === 'lab.js') return S.lab;
  }
  return load.apply(this, [request, parent, isMain]);
};
