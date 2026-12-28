import type { Pos } from '../engine/battle/api';
import { CELL_X, CELL_Y } from '../s01/projection';

// Distances are in steps. Ease only near a foot plant, preserving the exact
// time of every tile crossing, including the last one and the reverse path.
export function stride(points: Pos[], shield: boolean) {
  const steps = points.length - 1;
  const edges = points.slice(1).map((to,i) => ({
    side: Math.sign(to.x - points[i].x),
    back: to.y < points[i].y,
  }));
  const turns = edges.map(({side,back},i) =>
    i > 0 && (side !== edges[i-1].side || back !== edges[i-1].back));
  const ramp = shield ? .36 : .29;
  const weight = (distance: number) => Math.max(0, 1-distance/ramp)**2;
  return (progress: number) => {
    const raw = progress * steps;
    const edge = Math.min(Math.floor(raw), steps-1);
    const t = raw-edge;
    const start = weight(t) * (edge === 0 ? .83 : turns[edge] ? .46 : 0);
    const end = weight(1-t) * (edge === steps-1 ? .83 : turns[edge+1] ? .46 : 0);
    const distance = raw - start*t + end*(1-t);
    // Lean from the boots. Ease into the new heading before switching clips.
    const {side,back} = edges[edge];
    const next = edges[edge+1]?.side ?? 0;
    const lean = (side*(1-start) + (next-side)*end) * (shield ? 1.6 : 2.6);
    return {edge, distance, side, back, lean, turning: turns[edge]};
  };
}

// Sample the same step clock as the walk (including undo). Only the rendered
// positions move. On a bend the ally yields to the outside of the corner.
export function makeWay(walker: HTMLElement, points: Pos[], allyAt: (step:number)=>HTMLElement|null) {
  const passes=points.slice(1,-1).flatMap((p,i)=>{
    const step=i+1, ally=allyAt(step);
    const body=ally?.querySelector<HTMLElement>('.map-figure');
    if(!ally || !body || ally.hidden || ally.dataset.condition==='down')return [];
    const a=points[i], b=points[i+2];
    const x=Math.sign(p.x-a.x), y=Math.sign(p.y-a.y);
    const straight=x===Math.sign(b.x-p.x) && y===Math.sign(b.y-p.y);
    // On a straight section the walker always passes in front, even on undo.
    const dx=straight ? x*y : Math.abs(b.x-a.x)<1 ? x : 0;
    const dy=straight ? -1 : dx===0 ? y : 0;
    // The walker gives an injured ally (or a heavy shield) more room.
    const weight=ally.dataset.condition==='critical' ? .42 : ally.dataset.hero==='fiona' ? .78 : 1;
    return [{step,ally,body,dx,dy,weight,x,z:ally.style.zIndex,active:false}];
  });
  const ease=(v:number)=>v*v*(3-2*v);
  return (distance:number,screen:Pos)=>{
    let overlap=0;
    for(const pass of passes){
      const {step,ally,body,dx,dy,weight,x,z}=pass;
      const t=distance-step;
      if(t<=-.94 || t>=.93){
        if(pass.active){
          pass.active=false;
          ally.style.translate=body.style.rotate=body.style.scale='';
          ally.style.removeProperty('--passing-hp');
          ally.style.zIndex=z;
        }
        continue;
      }
      // Plant the outside foot just before the other unit reaches this tile,
      // follow through with the shoulders, then settle after they pass.
      pass.active=true;
      const shift=ease(Math.min(1,t<0?(t+.94)/.76:(.93-t)/.81));
      const dip=Math.sin(Math.PI*shift);
      const side=dx || x;
      const amount=shift*weight;
      overlap+=shift;
      const lift=dy*amount*(dx?21:29);
      ally.style.translate=(dx*amount*(dy?29:37))+'px '+(lift-3*dip*weight)+'px';
      ally.style.setProperty('--passing-hp',String(Math.max(0,1-shift*1.55)));
      ally.style.zIndex=String(Number(z)+Math.round(lift));
      body.style.rotate=(side*weight*(3.5*shift+(t<0?3:-3)*dip))+'deg';
      body.style.scale='1 '+(1-.041*dip*weight);
      const arc=ease(Math.max(0,1-Math.abs(t)/.92))*(2-weight);
      screen.x-=dx*arc*(dy?15:19);
      screen.y-=dy*arc*(dx?13:17);
    }
    // Keep the moving badge faded across consecutive occupied tiles.
    if(overlap)walker.style.setProperty('--passing-hp',String(Math.max(0,1-overlap*1.55)));
    else if(passes.length)walker.style.removeProperty('--passing-hp');
  };
}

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
