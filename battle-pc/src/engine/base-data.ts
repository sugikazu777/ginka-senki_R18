/**
 * 基礎データ(地形・武器・原版キャラ・敵兵種・ボス・原版ステージ)。
 * SLG LAB v0.2.0 の js/data.js から機械的に書き出した data/lab-base.json を読むだけで、値はここでは変えない。
 */
import raw from './data/lab-base.json';
import type { BaseBoss, BaseChar, BaseEnemyClass, BaseStage, BaseWeapon, StatKey, Terrain } from './types';

export interface BaseData {
  MAP_W: number; MAP_H: number;
  TERRAIN: Record<string, Terrain>;
  WEAPONS: Record<string, BaseWeapon>;
  STAT_NAMES: string[];
  STAT_KEYS: StatKey[];
  CHARS: Record<string, BaseChar>;
  ENEMY_CLASSES: Record<string, BaseEnemyClass>;
  BOSSES: Record<string, BaseBoss>;
  STAGES: BaseStage[];
}

export const BASE = raw as unknown as BaseData;
