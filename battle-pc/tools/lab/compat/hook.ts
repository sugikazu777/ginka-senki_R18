/**
 * LAB の原本ツール(reference/lab-v0.2.0/tools/*.js)を、書き換えずに共通エンジンの上で動かすための読み込みフック(検証専用)。
 *
 * 原本ツールは `require('../js/data.js')` などで LAB の戦闘コードを読み込み、`globalThis.SRPG` を使う。
 * このフックは、その4ファイル(data / config / core / lab)の読み込みだけを横取りして、互換層の S を渡す。
 * ツール本体と味方AIは原本のファイルをそのまま実行する。
 *
 * 使い方(battle-pc/ で): node --import tsx --import ./tools/lab/compat/hook.ts tools/lab/reference/lab-v0.2.0/tools/sim.js --n 5
 * 子プロセスにも効かせるには NODE_OPTIONS に同じ --import を入れる(tools/lab/run-reference.ts がそうしている)。
 */
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLegacyGlobal } from './legacy-global.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const refJs = path.resolve(here, '../reference/lab-v0.2.0/js') + path.sep;
const S = createLegacyGlobal();
(globalThis as Record<string, unknown>).SRPG = S;
(globalThis as Record<string, unknown>).__GINKA_ENGINE_COMPAT__ = true;

/* eslint-disable @typescript-eslint/no-explicit-any */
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
