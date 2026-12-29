import type { Pos } from '../s01/data';

// Draw the shared lattice in board space. A move boundary takes priority
// where the blue and red fills meet, regardless of the order of the cells.
export function drawRangeEdges(world: HTMLElement, grid: HTMLButtonElement[], width: number, at: (p: Pos) => Pos) {
  const kinds = grid.map(({classList: c}) =>
    c.contains('chosen') ? 0 : c.contains('reachable') ? 2 : c.contains('attack-range') ? 1 : 0);
  if (!kinds.some(Boolean)) return;

  const lines = ['', '', ''];
  const attackTips = new Set<string>(), moveTips = new Set<string>();
  const point = (x: number, y: number) => {
    const p = at({x, y});
    return p.x + ',' + p.y;
  };
  kinds.forEach((kind, i) => {
    if (!kind) return;
    const x = i % width, y = Math.floor(i / width);
    const left = point(x-.5, y-.5), top = point(x+.5, y-.5);
    const right = point(x+.5, y+.5), bottom = point(x-.5, y+.5);
    const edge = (a: string, b: string, neighbor: number, forward: boolean) => {
      if (kind < neighbor || (kind === neighbor && !forward)) return;
      lines[kind] += 'M' + a + 'L' + b;
      const tips = kind === 1 ? attackTips : moveTips;
      tips.add(a);
      tips.add(b);
    };
    edge(top, right, x+1 < width ? kinds[i+1] : 0, true);
    edge(right, bottom, kinds[i+width] ?? 0, true);
    edge(bottom, left, x > 0 ? kinds[i-1] : 0, false);
    edge(left, top, kinds[i-width] ?? 0, false);
  });

  const ns = 'http://www.w3.org/2000/svg';
  const layer = document.createElementNS(ns, 'svg');
  layer.classList.add('range-edges');
  layer.setAttribute('aria-hidden', 'true');
  const path = (name: string, d: string) => {
    if (!d) return;
    const line = document.createElementNS(ns, 'path');
    line.classList.add(name);
    line.setAttribute('d', d);
    layer.append(line);
  };
  path('attack-edges', lines[1]);
  path('move-edges', lines[2]);
  // Keep the existing warm glint where both ranges share a vertex.
  for (const p of attackTips) moveTips.delete(p);
  const glints = (tips: Set<string>) =>
    Array.from(tips, p => 'M'+p+'m0,-4l1,3 2,1 -2,1 -1,3 -1,-3 -2,-1 2,-1Z').join('');
  path('attack-tips', glints(attackTips));
  path('move-tips', glints(moveTips));
  world.append(layer);
}
