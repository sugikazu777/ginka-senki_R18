import type { Pos } from './data';

export type BoardView = 'original' | 'overhead' | 'spacious' | 'both' | 'wide130';
export let CELL_X = 72, CELL_Y = 32;

export function setBoardView(mode: BoardView) {
  const spacing = { original: 1, overhead: 1, spacious: 1.2, both: 1.2, wide130: 1.3 }[mode];
  const overhead = mode === 'overhead' || mode === 'both' || mode === 'wide130';
  CELL_X = 72 * spacing;
  CELL_Y = overhead ? CELL_X * Math.sin(Math.PI / 4) : 32 * spacing;
}

// Register the painted ground and the grid around the same central tile.
export const groundPoint = (x: number, y: number) => ({
  x: 900 + (x - 900) * CELL_X / 72,
  y: 432 + (y - 432) * CELL_Y / 32,
});
export const screen = (p: Pos) => ({
  x: 900 + (p.x - p.y) * CELL_X,
  y: 432 + (p.x + p.y - 11) * CELL_Y,
});

/** Registered bounds of the painted East Fields backdrop in projected map coordinates. */
export function farmBackdrop(viewportWidth:number) {
  const width = Math.max(2032, viewportWidth + 360);
  return {...groundPoint((1672-width)/2,-80),
    width:width*CELL_X/72, height:width*1144/2032*CELL_Y/32};
}
