import type { Pos } from '../engine/battle/api';
import { CELL_X, CELL_Y } from '../s01/projection';

// Draw in board coordinates so that the route and units share the same camera.
export function showRoute(world: HTMLElement, points: Pos[]) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('move-route');
  svg.setAttribute('aria-hidden', 'true');
  const end = points[points.length - 1];
  const corners = [0, 1, 2, 3].map(i =>
    `<path transform="rotate(${i * 90})" d="M-24 -65 L0 -89 L24 -65 M-6 -72 L0 -78 L6 -72"/>`
  ).join('');
  svg.innerHTML = `
    <polyline stroke="#352b27" stroke-opacity=".8" stroke-width="9"/>
    <polyline stroke="#ffca60" stroke-width="5"/>
    <polyline class="route-glint" stroke="#fffde2" stroke-width="3" stroke-dasharray="18 39"/>
    <g transform="translate(${end.x} ${end.y})">
      <g transform="scale(${CELL_X / 100} ${CELL_Y / 100})">
        <path d="M0 -89 L89 0 0 89 -89 0Z" fill="#ffba3144" stroke="#ffda7c" stroke-width="2"/>
        <g class="route-corners" stroke="#fff4c7" stroke-width="5">${corners}</g>
      </g>
      <path fill="#49331b" stroke="#ffdc82" stroke-width="3" d="M0 -17 L19 0 0 17 -19 0Z"/>
      <path fill="#fff8c5" d="M0 -12 L3 -3 13 0 3 3 0 12 -3 3 -13 0 -3 -3Z"/>
    </g>`;
  const lines = svg.querySelectorAll('polyline');
  const coords = points.map(p => p.x + ',' + p.y);
  const arrows = points.slice(1).map((p, i) => {
    const from = points[i];
    const arrow = document.createElementNS(svg.namespaceURI!, 'path');
    const angle = Math.atan2(p.y - from.y, p.x - from.x) * 180 / Math.PI;
    arrow.setAttribute('transform', `translate(${(from.x+p.x)/2} ${(from.y+p.y)/2}) rotate(${angle})`);
    arrow.setAttribute('d', 'M-7 -10 L10 0 -7 10 -3 0Z');
    arrow.setAttribute('fill', '#fff3ad');
    arrow.setAttribute('stroke', '#634521');
    arrow.setAttribute('stroke-width', '2');
    svg.append(arrow);
    return arrow;
  });
  lines.forEach(line => line.setAttribute('points', coords.join(' ')));
  world.append(svg);
  let passed = 0;
  return (progress: number, feet: Pos) => {
    const step = progress * arrows.length;
    while (passed < arrows.length && passed + 0.5 <= step) arrows[passed++].remove();
    const remaining = [feet.x + ',' + feet.y, ...coords.slice(Math.floor(step) + 1)].join(' ');
    lines.forEach(line => line.setAttribute('points', remaining));
  };
}

export function footfall(world: HTMLElement, p: Pos, side: number) {
  const dust = document.createElement('i');
  dust.className = 'step-dust';
  dust.setAttribute('aria-hidden', 'true');
  dust.style.left = p.x + side * 13 + 'px';
  dust.style.top = p.y - 6 + 'px';
  world.append(dust);
  dust.animate([
    { opacity: 0, transform: 'scale(.3)' },
    { opacity: .85, offset: .18 },
    { opacity: 0, transform: `translate(${side * 14}px,-12px) scale(1.3)` },
  ], { duration: 350, easing: 'ease-out' }).onfinish = () => dust.remove();
}
