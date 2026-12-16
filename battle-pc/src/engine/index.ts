/**
 * 共通戦闘エンジンの入口。
 *
 * Phase 1 の範囲: SLG LAB v0.2.0 の戦闘挙動(乱数の消費順を含む)をそのまま再現する。
 * 本編の画面・ADV・既存の戦闘コード(src/s01 など)からはまだ参照していない。
 * DOM・PixiJS・localStorage には依存しない。
 */
import { buildGameData } from './config';
import { createCore, type Core } from './core';
import { createLab, type Lab } from './lab';
import type { Config, GameData } from './types';

export interface Engine {
  /** 検証済みの設定 */
  cfg: Config;
  /** 設定から組み立てた実行時データ */
  data: GameData;
  /** 戦闘ロジック */
  core: Core;
  /** ログの集計・レビュー用データ */
  lab: Lab;
}

/** 設定(JSON)からエンジンを作る。設定に問題があれば例外を投げる。エンジンどうしは状態を共有しない */
export function createEngine(config: unknown): Engine {
  const data = buildGameData(config);
  const core = createCore(data);
  const lab = createLab(data, core);
  return { cfg: data.CFG, data, core, lab };
}

export * from './types';
export { BASE } from './base-data';
export { APP_VERSION, SCHEMA, DEFAULT_RULES, DEFAULT_EXP, PRESETS, PRESET_LABELS, ORIG_TO_GINKA, preset, validate, buildGameData, passiveDesc, clone, NSTAGE_MAX, extended, baseStage } from './config';
export { createCore, makeRng, key, dist, triangle, type Core } from './core';
export { createLab, type Lab, type BattleSummary, type CharStats } from './lab';
export { seedFor, enemyPhase, nextTurn, runStage, runCampaign, TURN_GUARD, type PlayerTurn, type CampaignRun, type CampaignBattle } from './campaign';
