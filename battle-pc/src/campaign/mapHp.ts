import { feet } from './combatFx';

type Box = { x:number; y:number; w:number; h:number };

function touches(a:Box, b:Box) {
  return Math.abs(a.x-b.x)*2 < a.w+b.w+5 && Math.abs(a.y-b.y)*2 < a.h+b.h+5;
}

// Keep a clear path from the feet to each offset badge.
function crosses(from:Box, to:Box, obstacle:Box) {
  const steps = Math.ceil(Math.hypot(to.x-from.x, to.y-from.y)/6);
  for (let i=1; i<steps; i++) {
    if (touches({x:from.x+(to.x-from.x)*i/steps, y:from.y+(to.y-from.y)*i/steps, w:0, h:0}, obstacle)) return true;
  }
  return false;
}

const slots = Array.from({length:41*41}, (_,i)=>{
  const dx = (i%41-20)*6, dy = (Math.floor(i/41)-20)*6;
  return {dx, dy, cost: Math.hypot(dx,dy) + Math.max(0,-dy)*.4};
}).sort((a,b)=>a.cost-b.cost);

// Work in screen pixels relative to the board origin. Panning moves the
// entire group, so only a change of scale or deployment needs a new layout.
export function layoutMapHp(world:HTMLElement, scale:number) {
  if (scale <= 0) return;
  world.style.setProperty('--hp-inverse', String(1/scale));
  world.querySelectorAll('.hp-leader').forEach(line=>line.remove());
  // Leave room for allies to stand shoulder to shoulder without moving a bar off its owner.
  const allyWidth = 42;
  const labels = Array.from(world.querySelectorAll<HTMLElement>('.map-hp'), badge=>{
    const piece = badge.parentElement!;
    const p = feet(piece);
    const x = (p.x + (parseFloat(piece.style.marginLeft) || 0)) * scale;
    const y = (p.y + (parseFloat(piece.style.marginTop) || 0)) * scale;
    const ally = piece.classList.contains('player');
    // 夕星の雪梟は泉の左に翼を広げるため、名前の配置判定も立ち姿に合わせる。
    const owl = piece.dataset.unit?.startsWith('greta#');
    const stag = piece.dataset.unit?.startsWith('sieglinde#');
    const h = (ally ? 147 : owl ? piece.offsetHeight * 1.65 : piece.offsetHeight * (stag ? .86 : .72)) * scale;
    const body = { x:owl ? x-28*scale : x, y:y-h/2, w:(ally ? allyWidth : piece.offsetWidth * .76)*scale, h };
    // Start an ally's leader at the crown. Enemy names and gauges share one measured box at the feet.
    // 祭壇の上に立つ月影の妖狼と苔冠の岩鎧獣は、足先を札の上に見せる。
    const altarBoss = piece.dataset.unit?.startsWith('morgana#') || piece.dataset.unit?.startsWith('margit#');
    const belowFeet = altarBoss ? 12 : piece.classList.contains('wagon') ? 8 : 0;
    // 白傷の大熊は泉の印の下、手前の大熊の左に札を置く。混雑時はここから空きを探す。
    const bear = piece.dataset.unit?.startsWith('ingrid#');
    // 泉の周囲では名前がボスの翼や角にかからないよう、外側の候補から探す。
    const preferredX = bear ? -39 : owl && scale > .8 ? 46 :
      piece.classList.contains('spring-wolf') && scale < .8 ? 34 :
      piece.classList.contains('spring-deer') && scale < .8 ? -25 : 0;
    const anchor = ally ? y - h - 7 : y + (bear ? 28 : belowFeet * scale);
    badge.style.setProperty('--hp-anchor', (anchor - y) / scale + 'px');
    return { badge, body, ally, x, preferredX, y:anchor, w:badge.offsetWidth, h:badge.offsetHeight };
  });
  const placed:{from:Box; box:Box}[] = [];
  // 回復地点の印にはHP札を重ねない。座標は札と同じく盤面原点からの画面ピクセル。
  const emblems = Array.from(world.querySelectorAll<HTMLElement>('.spring-emblem'), mark => {
    const {width:w,height:h} = mark.getBoundingClientRect();
    return {x:mark.offsetLeft*scale, y:mark.offsetTop*scale, w, h};
  });
  for (const item of labels) {
    const {badge, x, preferredX, y, w, h} = item;
    // Ease the badge below the feet at low zoom to keep the sprite visible.
    const base = item.ally ? 0 : Math.max(0, h/2 - 13*scale);
    let box = { x:x+preferredX, y:y+base, w, h };
    let best = Infinity;
    for (const {dx,dy,cost} of slots) {
      if (cost >= best) break;
      const next = {x:x+preferredX+dx, y:y+base+dy, w, h};
      if (placed.some(o=>touches(o.box,next))) continue;
      if (emblems.some(mark=>touches(mark,next))) continue;
      if ((item.ally || dy<0) && touches(item.body,next)) continue;
      let score = cost;
      if (labels.some(o=>o!==item && touches(o.body,next))) score += item.ally ? 18 : 120;
      if (placed.some(o=>crosses(item,next,o.box) || crosses(o.from,o.box,next))) score += 100;
      if (labels.some(o=>o!==item && crosses(item,next,o.body))) score += 50;
      if (score < best) { best = score; box = next; }
    }
    placed.push({from:item,box});
    const dx = box.x-x, dy = box.y-y;
    badge.style.setProperty('--hp-x',dx+'px');
    badge.style.setProperty('--hp-y',dy+'px');
    if (Math.abs(dx)>w/2 || Math.abs(dy)>h/2) {
      const line = document.createElement('span');
      line.className = 'hp-leader';
      line.style.top = 'calc(100% + ' + badge.style.getPropertyValue('--hp-anchor') + ')';
      line.style.width = Math.hypot(dx,dy)+'px';
      line.style.transform = 'scale('+1/scale+') rotate('+Math.atan2(dy,dx)+'rad)';
      badge.before(line);
    }
  }
}
