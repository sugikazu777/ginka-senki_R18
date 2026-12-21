/**
 * LAB 互換層(検証専用。製品のビルドには含めない)。
 *
 * SLG LAB v0.2.0 のツールと味方AIは、グローバルな `SRPG`(S)を読み、`S.Config.apply(cfg)` で設定を差し替え、
 * `S.core` の関数で盤面を直接進める作りになっている。ここでは共通エンジン(src/engine)の上に同じ形の S を載せ、
 * LAB の sim.js・test.js・味方AIを書き換えずに動かせるようにする。用途は LAB との一致検査だけ。
 */
import {
  APP_VERSION, BASE, DEFAULT_EXP, DEFAULT_RULES, ORIG_TO_GINKA, PRESETS, PRESET_LABELS, SCHEMA,
  clone, createEngine, dist, key, makeRng, passiveDesc, preset, triangle, validate, type Engine,
} from '../../../src/engine/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface LegacyGlobal { [k: string]: any }

export function createLegacyGlobal(): LegacyGlobal {
  let engine: Engine;
  const S: LegacyGlobal = {
    MAP_W: BASE.MAP_W, MAP_H: BASE.MAP_H, TERRAIN: BASE.TERRAIN, WEAPONS: BASE.WEAPONS,
    STAT_NAMES: BASE.STAT_NAMES, STAT_KEYS: BASE.STAT_KEYS,
    BASE: { CHARS: clone(BASE.CHARS), STAGES: BASE.STAGES, BOSSES: clone(BASE.BOSSES), ENEMY_CLASSES: clone(BASE.ENEMY_CLASSES) },
  };

  const K: LegacyGlobal = {
    APP_VERSION, SCHEMA, clone, DEFAULT_RULES, DEFAULT_EXP, passiveDesc, ORIG_TO_GINKA, PRESETS, PRESET_LABELS, preset, validate,
    // 設定を差し替える。エンジンを作り直し、S の実行時データを入れ替える(原本の K.apply と同じ見え方)
    apply(cfg: unknown) { return K.use(createEngine(cfg)); },
    /** 作ってあるエンジン(本編の戦場を足したものなど)に差し替える。設定の差し替え apply と同じ見え方になる */
    use(e: Engine) {
      engine = e;
      S.CFG = engine.cfg;
      S.CHAR_ORDER = engine.data.CHAR_ORDER;
      S.CHARS = engine.data.CHARS;
      S.BOSSES = engine.data.BOSSES;
      S.ENEMY_CLASSES = engine.data.ENEMY_CLASSES;
      S.STAGES = engine.data.STAGES;
      S.WEAPONS = engine.data.WEAPONS; // 追加の話を含む設定では、追加の武器(牙)を含む
      return engine.cfg;
    },
  };
  S.Config = K;
  /** いま有効なエンジン(共通エンジン側の進行処理 runStage / runCampaign に渡すため) */
  S.engine = () => engine;

  // S.core / S.lab は同じオブジェクトのまま、その時点のエンジンへ取り次ぐ(AI は最初に C = S.core を取って使い続ける)
  const probe = createEngine(preset('ginka_base'));
  const C: LegacyGlobal = { key, dist, makeRng, triangle };
  for (const name of Object.keys(probe.core)) if (!(name in C)) C[name] = (...a: unknown[]) => (engine.core as LegacyGlobal)[name](...a);
  const L: LegacyGlobal = {};
  for (const name of Object.keys(probe.lab)) L[name] = (...a: unknown[]) => (engine.lab as LegacyGlobal)[name](...a);
  S.core = C; S.lab = L;

  K.apply(preset('ginka_base'));
  return S;
}
