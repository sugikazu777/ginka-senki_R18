import { Application, Graphics } from 'pixi.js';
import { CELL_X, CELL_Y, screen } from '../s01/projection';
import { key } from '../s01/data';
import { hollow, type HollowBattle } from './battle';

let current: Application | undefined;
let surface: HTMLCanvasElement | undefined;
let ready: Promise<void> | undefined;
let generation = 0;
/** SVG hit regions use exactly the same projection as the Pixi terrain overlay. */
export function clearGrid() {
  generation++;
  surface = undefined;
  ready = undefined;
  current?.destroy(true, { children: true });
  current = undefined;
}
export async function paintGrid(host: HTMLElement, game: HollowBattle) {
  const svg = host.querySelector('svg')!;
  const placeholder = host.querySelector<HTMLCanvasElement>('canvas')!;
  if (!surface) {
    surface = placeholder;
    const canvas = surface;
    const app = new Application();
    ready = app
      .init({
        canvas,
        width: 1800,
        height: 850,
        backgroundAlpha: 0,
        antialias: true,
        preference: 'webgl',
      })
      .then(() => {
        if (surface !== canvas) {
          app.destroy(false, { children: true });
          return;
        }
        current = app;
        app.stage.addChild(new Graphics());
        app.stop();
      })
      .catch(() => {});
  } else {
    placeholder.replaceWith(surface);
  }
  const draw = ++generation;
  await ready;
  if (draw !== generation || !current) return;
  const app = current;
  const grid = app.stage.getChildAt<Graphics>(0);
  grid.clear();
  for (const t of game.map) {
    const cell = svg.querySelector('[data-cell="' + key(t) + '"]')!;
    const { x, y } = screen(t);
    const active = cell.classList.contains('reachable'),
      target =
        cell.classList.contains('target') ||
        cell.classList.contains('selected'),
      den = key(t) === key(hollow);
    grid
      .poly([x, y - CELL_Y, x + CELL_X, y, x, y + CELL_Y, x - CELL_X, y])
      .fill({
        color: den
          ? 0xecc05c
          : active
            ? 0x58aaff
            : t.walk
              ? 0xd8dfbf
              : 0x14190e,
        alpha: den ? 0.4 : active ? 0.35 : t.walk ? 0.055 : 0.26,
      })
      .stroke({
        color: den
          ? 0xffce63
          : target
            ? 0xffe9a7
            : active
              ? 0x94d6ff
              : 0xcacdb3,
        width: den || target ? 4 : 1.4,
        alpha: den || target ? 1 : 0.55,
      });
  }
  app.render();
  app.stop();
  svg.classList.add('pixi-ready');
}
