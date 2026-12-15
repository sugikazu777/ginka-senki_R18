/** tools/lab/sync-ext.mjs の型。LAB の js/data_ext.js から会話文を除いた中身を返す。 */
export function readLabExt(file?: string): {
  WEAPONS: Record<string, unknown>;
  ENEMY_CLASSES: Record<string, unknown>;
  BOSSES: Record<string, unknown>;
  STAGES: unknown[];
};
