import type { Pos } from './data';
export const CELL_X = 72,
  CELL_Y = 32;
export const screen = (p: Pos) => ({
  x: 900 + (p.x - p.y) * CELL_X,
  y: 80 + (p.x + p.y) * CELL_Y,
});
