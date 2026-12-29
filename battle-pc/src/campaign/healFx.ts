import {lily} from './signature';
import { timeline } from '../s01/motion';
import { effectSurface, feet } from './combatFx';
import type { BattlePose } from './allyFacing';
import { clearActionPose, recovery } from './followThrough';
import { exchangeClip } from './exchangeClip';
import type { Sound } from './combatSound';

type Brush = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const clamp = (t: number) => Math.min(1, Math.max(0, t));

function light(c: Brush, x: number, y: number, r: number, color: string) {
  const glow = c.createRadialGradient(x,y,0,x,y,r);
  glow.addColorStop(0, '#fffde6');
  glow.addColorStop(.23, color);
  glow.addColorStop(1, color + '00');
  c.fillStyle = glow;
  c.fillRect(x-r,y-r,2*r,2*r);
}

function star(c: Brush, x: number, y: number, r: number) {
  light(c,x,y,r*1.25,'#86ffcb');
  c.fillStyle = '#ffffeb';
  c.beginPath();
  c.moveTo(x,y-r*1.55);
  c.quadraticCurveTo(x,y,x+r,y);
  c.quadraticCurveTo(x,y,x,y+r*1.55);
  c.quadraticCurveTo(x,y,x-r,y);
  c.quadraticCurveTo(x,y,x,y-r*1.55);
  c.fill();
}

// Six lily tepals, filigree and a counter-rotating band on the ground plane.
function seal(c: Brush, t: number) {
  c.save();
  const scale = .48 + .52 * (1 - (1-clamp(t*3.6)) ** 3);
  c.scale(scale, scale * .48);
  c.rotate(t*.58);
  c.shadowColor = '#32ffa0';
  c.shadowBlur = 7;
  for (const r of [80,75,59]) {
    c.strokeStyle = r === 75 ? '#ffe99b' : '#aaffd0';
    c.lineWidth = r === 80 ? 3 : 1.8;
    c.beginPath(); c.arc(0,0,r,0,tau); c.stroke();
  }
  for (let i=0; i<6; i++) {
    c.rotate(tau/6);
    c.beginPath();
    c.moveTo(0,0);
    c.bezierCurveTo(-24,-25,-12,-37,0,-62);
    c.bezierCurveTo(12,-37,24,-25,0,0);
    c.fillStyle = '#4bffb14d';
    c.fill();
    c.strokeStyle = '#fff0ae';
    c.stroke();
  }
  c.rotate(-t*1.4);
  for (let i=0; i<24; i++) {
    c.rotate(tau/24);
    if (i%4 === 0) star(c,0,-70,10);
    else { c.fillStyle = '#fff6b5'; c.fillRect(-1.4,-70,2.8,6); }
  }
  c.restore();
}

function blossom(c: Brush, t: number) {
  for (let i=0;i<5;i++) {
    const a=i*1.257+.24;
    const growth=clamp((t-.08-i*.055)*4);
    lily(c,59*Math.cos(a),23*Math.sin(a)-7*growth,14*growth,growth*clamp((1-t)*4));
  }
  c.save();
  c.globalAlpha = clamp(t*7) * clamp((1-t)*3);
  seal(c,t);
  c.globalAlpha *= .42;
  c.scale(1,1.55);
  light(c,0,-42,70,'#46ffb4');
  c.restore();
  for (let i=0; i<34; i++) {
    const u = clamp((t - (i%6)*.045)*1.28);
    if (u === 0 || u === 1) continue;
    const a = i*2.4 + u*2.5;
    const x = (48+i%5*7) * Math.cos(a);
    const y = 14*Math.sin(a) - (133+i%7*11)*u + 17*u*u;
    c.save();
    c.globalAlpha = Math.sin(Math.PI*u) ** .55;
    if (i%3 === 0) {
      c.translate(x,y);
      c.rotate(a+u*3);
      c.scale(.7+.3*Math.sin(8*u+i),1);
      c.shadowColor = '#74ffd4';
      c.shadowBlur = 5;
      c.fillStyle = '#fffff4';
      c.beginPath(); c.moveTo(0,-13);
      c.bezierCurveTo(7,-5,8,6,0,10);
      c.bezierCurveTo(-5,6,-6,-2,0,-13);
      c.fill();
      c.fillStyle = '#ffe5a0';
      c.fillRect(0,1,1.4,8);
    } else star(c,x,y,2.5+4*Math.sin(u*7+i)**2);
    c.restore();
  }
}

export async function playHeal(world: HTMLElement, caster: HTMLElement, target: HTMLElement,
  restore: () => void, sound: Sound, pose?: BattlePose) {
  const a = feet(caster), b = feet(target);
  const dx = a.x-b.x, dy = a.y-b.y;
  const layer = document.createElement('canvas');
  layer.className = 'combat-fx';
  layer.dataset.effect = 'heal';
  const left = Math.min(a.x,b.x)-125, top = Math.min(a.y,b.y)-260;
  layer.width = Math.ceil(Math.abs(dx)+250);
  layer.height = Math.ceil(Math.abs(dy)+340);
  layer.style.left = left+'px';
  layer.style.top = top+'px';
  const c = layer.getContext('2d', effectSurface)!;
  c.translate(b.x-left,b.y-top);
  world.append(layer);
  const figure = target.querySelector<HTMLElement>('.map-figure');
  const staff = caster.querySelector<HTMLElement>('.map-figure');
  const gesture = staff && pose ? recovery(staff, pose) : undefined;
  const prayer = pose?.id === 'elis'
    ? await exchangeClip(staff, pose.id, pose.direction, ['prayer', 'blessing']) : undefined;
  let applied = false;
  try {
    sound('prayer');
    await timeline(1190, () => 1, p => {
      // Extend the staff as the light leaves, then draw it back after healing.
      if (prayer && p < .45) {
        prayer.draw(p / .31);
      } else {
        prayer?.remove();
        gesture?.draw(p < .2 ? 1 - p / .2 : (p - .45) / .55);
      }
      c.clearRect(left-b.x,top-b.y,layer.width,layer.height);
      const t = clamp((p-.31)/.69);
      if (t > 0) blossom(c,t);
      if (p < .58) {
        c.save();
        c.globalAlpha = clamp(p*9)*clamp((.58-p)*6);
        const x = dx + (dx > 0 ? -36 : 36);
        const arcY = (u:number) => (dy-126)*(1-u)-u*72-63*Math.sin(Math.PI*u);
        // Small blossoms follow the staff's arc and drift up before the seal opens.
        for (let i=0; i<4; i++) {
          const u = (i+1)/5, age = clamp((p-.12-u*.33)/.19);
          if (!age || age===1) continue;
          const px = x*(1-u), py = arcY(u);
          const bloom = Math.sin(Math.PI*age);
          light(c,px,py-21*age,17*bloom,'#b6f077');
          lily(c,px,py-21*age,9*bloom,bloom*c.globalAlpha);
        }
        for (let i=16; i>=0; i--) {
          const u = clamp((p-.12-i*.006)/.33);
          const px = x*(1-u), py = arcY(u);
          if (i) light(c,px,py,2+(16-i)*.57,'#58ffb3');
          else star(c,px,py,19);
        }
        c.restore();
      }
      if (!applied && p >= .45) {
        applied = true;
        figure?.animate([
          {filter:'brightness(1)'},
          {filter:'brightness(1.36) drop-shadow(0 0 8px #57ffb2)', offset:.22},
          {filter:'brightness(1)'},
        ], {duration:560});
        sound('bloom');
        restore();
      }
    });
  } finally {
    prayer?.remove();
    if (gesture && staff) clearActionPose(staff);
    layer.remove();
  }
}
