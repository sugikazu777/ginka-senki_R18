import {artHeight, artWidth} from './raisedBoard';
import './honeyPassSprings.css';

// 第17案の水面中心と、そこから見た水口の位置（原画ピクセル）。
const basins = [
  {x:976, y:273, rx:39, ry:13, flow:'M10 -31 Q1 -30 0 0'},
  {x:952, y:679, rx:44, ry:16, flow:'M21 -45 Q5 -44 0 0'},
];

export function addSpringWater(ground: HTMLElement) {
  for (const {x,y,rx,ry,flow} of basins) {
    const water = document.createElementNS('http://www.w3.org/2000/svg','svg');
    water.classList.add('spring-water');
    water.setAttribute('aria-hidden','true');
    water.setAttribute('viewBox','-85 -125 170 180');
    water.setAttribute('preserveAspectRatio','none');
    Object.assign(water.style,{
      left:(x-85)/artWidth*100+'%', top:(y-125)/artHeight*100+'%',
      width:170/artWidth*100+'%', height:180/artHeight*100+'%',
    });
    water.innerHTML = `
      <defs>
        <radialGradient id="pool-${y}">
          <stop stop-color="#f6ffff"/><stop offset=".32" stop-color="#6cfff4" stop-opacity=".8"/>
          <stop offset=".73" stop-color="#14ddd9" stop-opacity=".68"/><stop offset="1" stop-color="#097d9e" stop-opacity=".58"/>
        </radialGradient>
        <radialGradient id="mist-${y}">
          <stop stop-color="#73ffef" stop-opacity=".87"/><stop offset="1" stop-color="#2efae2" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cy="4" rx="83" ry="40" fill="url(#mist-${y})" opacity=".75"/>
      <ellipse class="spring-light" cy="-29" rx="54" ry="87" fill="url(#mist-${y})"/>
      <ellipse rx="${rx}" ry="${ry}" fill="url(#pool-${y})"/>
      <g fill="none" stroke="#e5ffff" stroke-width="1.4">
        <ellipse class="spring-wave" rx="${rx}" ry="${ry}"/>
        <ellipse class="spring-wave late" rx="${rx}" ry="${ry}"/>
        <path d="${flow}" stroke="#13d7e4" stroke-width="7" opacity=".68"/>
        <path d="${flow}" transform="translate(-1 0)" stroke-width="2.5"/>
        <path class="spring-current" d="${flow}" stroke-width="4" stroke-dasharray="6 4 2 3"/>
        <ellipse rx="9" ry="3" stroke-width="1.6"/>
        <path class="spring-glints" stroke-linecap="round" stroke-dasharray="5 6 2 15 7 18"
          d="M-35 2q8 11 35 10t33 -10 M-30 -4q12 -8 48 -4 M-19 0q5 7 31 4"/>
      </g>
      <g fill="#f0ffff">
        ${[-12,7,-5,14,4,-8].map((dx,i)=>`
          <circle class="spring-splash" cx="${dx}" cy="-3" r="${i%2 ? 1 : .8}"
            style="--dx:${dx}px;animation-delay:${-.135*i}s"/>`).join('')}
      </g>
      ${[-39,25,-14,42,-27,10,32,-5].map((dx,i)=>`
        <g transform="translate(${dx} ${i%3*5-3})">
          <path class="spring-spark" style="animation-delay:${-.39*i}s"
            d="M0 -5 Q.4 -.6 3.7 0 Q.5 .6 0 5 Q-.5 .6 -3.7 0 Q-.4 -.6 0 -5Z"/>
        </g>`).join('')}`;
    ground.append(water);
  }
}

// 盤面の縮小時も読めるよう、水滴だけは画面上で最小サイズを保つ。
export function springEmblem(x:number, y:number) {
  const mark = document.createElement('span');
  mark.className = 'spring-emblem';
  mark.setAttribute('aria-hidden','true');
  // 印の中心は泉のひし形の内側に置き、左上の隣接マスを指さないようにする。
  mark.style.left = x-51+'px';
  mark.style.top = y-27+'px';
  mark.innerHTML = `<svg viewBox="0 0 40 48" fill="none">
    <path d="M20 2C16 10 4 19 4 29a16 16 0 0 0 32 0C36 19 24 10 20 2Z"
      fill="#045950" stroke="#392e18" stroke-width="4"/>
    <path d="M20 2C16 10 4 19 4 29a16 16 0 0 0 32 0C36 19 24 10 20 2Z"
      stroke="#ffe8a3" stroke-width="2"/>
    <path d="M20 7 9 24 20 17 31 24Z" fill="#48f6d8"/>
    <path d="M8 30Q20 48 32 30Q20 54 8 30" fill="#90ffde"/>
    <path d="M20 19V37M11 28H29" stroke="white" stroke-width="6"/>
  </svg>`;
  return mark;
}
