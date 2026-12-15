/**
 * 基礎データ(地形・武器・原版キャラ・敵兵種・ボス・原版ステージ)。
 * SLG LAB v0.2.0 の js/data.js から機械的に書き出した data/lab-base.json を読むだけで、値はここでは変えない。
 */
import raw from './data/lab-base.json';
import rawExt from './data/lab-ext.json';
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

/**
 * 追加の話(第7話〜第15話)と、そこで初めて出る敵兵種・ボス・武器(LAB v0.4.0 の js/data_ext.js)。
 * tools/lab/sync-ext.mjs が書き出した data/lab-ext.json を読む。設定の stages が BASE.STAGES の数を超える時だけ使う(config.ts)。
 */
export interface ExtData {
  WEAPONS: Record<string, BaseWeapon>;
  ENEMY_CLASSES: Record<string, BaseEnemyClass>;
  BOSSES: Record<string, BaseBoss>;
  STAGES: (Omit<BaseStage, 'join'> & { stdLv: number })[];
}
export const EXT = rawExt as unknown as ExtData;
