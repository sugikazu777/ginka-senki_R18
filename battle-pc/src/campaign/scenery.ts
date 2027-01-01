import type {FieldStage} from './fieldScene';
import {forestSunlight} from './forestSunlight';

// Screen-space wind and light. Water glints are children of actual river cells,
// and mist is behind the raised ground, so neither can slide across the grid.
export function decorateField(board:HTMLElement,world:HTMLElement,stage:FieldStage,ground:HTMLElement) {
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const mist=document.createElement('div');
  mist.className='valley-mist';
  const layer=document.createElement('canvas');
  layer.className='field-weather';
  layer.setAttribute('aria-hidden','true');
  board.insertBefore(mist,world);
  board.append(layer);
  const c=layer.getContext('2d');
  if (!c) return;
  const ctx=c;
  const sunlight = stage===5 ? forestSunlight(ground) : undefined;
  function resize() {
    layer.width=board.clientWidth;
    layer.height=board.clientHeight;
  }
  resize();
  new ResizeObserver(resize).observe(board);
  // Integrate the gust so changing the speed never teleports leaves.
  let next=0,frame=0,last=0,wind=0,flow=0,sun=0,calm=1;
  let opening=6;
  function paint(ms:number) {
    if (!board.isConnected) return;
    frame=requestAnimationFrame(paint);
    if (ms<next) return;
    next=ms+50;
    const w=layer.width,h=layer.height,t=ms/1000;
    const scene=board.dataset.air;
    const won=scene==='victory';
    const quiet=board.hasAttribute('data-peril');
    if (stage===5 && board.closest('.gate-still')) {
      last=ms;
      ctx.clearRect(0,0,layer.width,layer.height);
      sunlight?.paint(0,0,.15);
      return;
    }
    const dt=Math.min(.12,(ms-last)/1000);
    last=ms;
    opening+=dt;
    const intro=Math.max(0,1-opening/6);
    const gale=scene==='boss' || (!won && scene!=='defeat' && stage===2 && world.classList.contains('last-watch'));
    wind+=((gale?1:intro*.58)-wind)*(1-Math.exp(-dt*3.5));
    flow+=dt*(.065+wind*.29);
    sun+=((won?1:0)-sun)*(1-Math.exp(-dt*1.8));
    const softness=quiet ? .19 : scene==='melee'||gale ? .38 : 1;
    calm+=(softness-calm)*(1-Math.exp(-dt*2.7));
    sunlight?.paint(dt,wind,calm);
    ctx.clearRect(0,0,w,h);
    if(sun>.01 || intro>0) {
      ctx.save();
      ctx.globalAlpha=.65*intro+sun;
      ctx.transform(1,0,-.64,1,Math.sin(t*.45)*30,0);
      for(const x of [w*.48,w*.55,w*.89]){
        const ray=ctx.createLinearGradient(x,0,x+156,0);
        ray.addColorStop(0,'#ffe4a100');ray.addColorStop(.44,'#fff4ba2c');ray.addColorStop(1,'#fff3c200');
        ctx.fillStyle=ray;ctx.fillRect(x,0,156,h);
      }
      ctx.restore();
    }
    if (stage===0) {
      const x=((t*32+240)%(w+1040))-520;
      ctx.save();
      ctx.translate(x,190+48*Math.sin(t*.36));
      ctx.scale(1,.59);
      const shade=ctx.createRadialGradient(0,0,20,0,0,420);
      shade.addColorStop(0,'#2334481e');
      shade.addColorStop(1,'#23344800');
      ctx.fillStyle=shade;
      ctx.fillRect(-420,-420,840,840);
      ctx.restore();
      const k=(t+1)%34/7;
      if (k<1) {
        ctx.save();
        ctx.translate(k*(w+240)-120,115+260*k+30*Math.sin(k*7));
        ctx.rotate(1.9);
        ctx.scale(.85,.72);
        ctx.fillStyle='#1d25243d';
        for(const side of [-1,1]) {
          ctx.save(); ctx.scale(side,1);ctx.beginPath();
          ctx.moveTo(0,-24);ctx.bezierCurveTo(6,-5,24,-36,79,-3);
          ctx.quadraticCurveTo(36,-13,14,10);ctx.lineTo(11,25);ctx.lineTo(0,21);ctx.fill();ctx.restore();
        }
        ctx.restore();
      }
    }
    if (stage===1) {
      ctx.save();
      ctx.transform(1,0,-.55,1,45*Math.sin(.23*t),0);
      for (const x of [w*.29,w*.36,w*.83]) {
        const ray=ctx.createLinearGradient(x,0,x+95,0);
        ray.addColorStop(0,'#fff4ba00');ray.addColorStop(.42,'#fff8ce1b');ray.addColorStop(1,'#fff4ba00');
        ctx.fillStyle=ray;ctx.fillRect(x,0,95,h);
      }
      ctx.restore();
    }
    if(stage===1){
      for(let i=0;i<3;i++){
        const a=t*.39+2.1*i;
        ctx.save();
        ctx.translate(w*(.5+.39*Math.cos(a*.39+i))+22*Math.sin(4*a),h*(.41+.2*Math.sin(a))+12*Math.sin(3*a));
        ctx.rotate(.5*Math.cos(2*a));
        ctx.globalAlpha=.72*calm;
        for(const side of [-1,1]){
          ctx.save();
          ctx.scale(side*(.18+.82*Math.abs(Math.sin(t*8+i))),1);
          ctx.fillStyle=i===1?'#ffe096':'#fff5ce';
          ctx.beginPath();ctx.ellipse(4,-2,5,3,-.66,0,Math.PI*2);ctx.fill();
          ctx.beginPath();ctx.ellipse(3,2,3,2,.6,0,Math.PI*2);ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    }
    if(wind>.025){
      // Brief curved wisps in the gust. Leave most of the gameplay area clear.
      for(let i=0;i<3;i++){
        const u=(flow*1.15+i*.37)%1;
        const x=u*(w+480)-240, y=h*(.21+i*.23)+42*Math.cos(i+u*5);
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(-.16+.13*Math.sin(i+flow*4));
        ctx.globalAlpha=.55*wind*Math.sin(u*Math.PI);
        const fade=ctx.createLinearGradient(-180,0,84,0);
        fade.addColorStop(0,'#ffffe500');fade.addColorStop(.68,'#fffbe6');fade.addColorStop(1,'#ffffea00');
        ctx.fillStyle=fade;
        ctx.beginPath();ctx.moveTo(-180,-15);
        ctx.bezierCurveTo(-60,35,33,5,84,-21);
        ctx.bezierCurveTo(33,10,-60,37,-180,-15);
        ctx.fill();
        ctx.restore();
      }
      for(let i=0;i<24;i++){
        const u=(i*.618+flow*(.83+i%5*.1))%1;
        ctx.save();
        ctx.translate(u*(w+80)-40,(i*.381%1)*h+55*Math.sin(i+u*5)-68*u);
        ctx.rotate(i+flow*11);
        ctx.globalAlpha=.83*wind*Math.sin(u*Math.PI);
        ctx.scale(.81+.19*(i%4),.29+.89*Math.abs(Math.sin(18*flow+i)));
        ctx.fillStyle=i%3===0?'#d57a1e':i%3===1?'#ffe599':'#9dc348';
        ctx.shadowColor='#503810a8';ctx.shadowBlur=2;ctx.shadowOffsetY=2;
        ctx.beginPath();ctx.moveTo(-10,0);ctx.quadraticCurveTo(-1,-9,10,0);
        ctx.quadraticCurveTo(0,8,-10,0);ctx.fill();
        ctx.strokeStyle='#fff3ab';ctx.beginPath();ctx.moveTo(-11,0);ctx.lineTo(6,-1);ctx.stroke();
        ctx.restore();
      }
    }
    const moon=stage===5 && !!board.closest('.moonlit');
    for(let i=1;i<=(stage===2?8:34);i++) {
      const u=(i*.618+t*(.035+.008*(i%4)))%1;
      const leaf=stage<2 && i%5===0;
      const bee=!moon && stage>=3 && i%9===0;
      const x=(w+110)*((i*.391+t*(leaf?.024:.009))%1)-55;
      const y=(leaf?u:1-u)*h;
      ctx.save();
      ctx.globalAlpha=Math.sin(u*Math.PI)*.76*calm;
      ctx.translate(x+Math.sin(i+t)*21,bee?245+100*Math.cos(i+t*.8)+8*Math.sin(t*8):y);
      if (leaf) {
        ctx.rotate(t+i);
        ctx.fillStyle=i%2?'#eabe50':'#a9ca6a';
        ctx.beginPath();ctx.ellipse(0,0,7,1+2*Math.abs(Math.sin(t+i)),0,0,Math.PI*2);ctx.fill();
      } else if (bee) {
        ctx.fillStyle='#502f17';ctx.beginPath();ctx.ellipse(0,0,5,3,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#ffb635';ctx.fillRect(-2,-3,3,6);
        ctx.fillStyle='#fffff4';ctx.beginPath();ctx.ellipse(0,-4,4,2,Math.sin(t*42),0,Math.PI*2);ctx.fill();
      } else {
        ctx.fillStyle=moon?'#c6dfff':stage>=3?'#ffe68c':'#fffdd4';
        if(sun>.1){ctx.shadowBlur=sun*6;ctx.shadowColor='#ffdf87';}
        ctx.beginPath();ctx.arc(0,0,.9+Math.sin(t*2+i)**2+sun*.85,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    }
  }
  function toggle() {
    cancelAnimationFrame(frame);
    layer.hidden=reduced.matches;
    if(sunlight) sunlight.layer.hidden=reduced.matches;
    if (!document.hidden && !reduced.matches) frame=requestAnimationFrame(paint);
  }
  reduced.addEventListener('change',toggle);
  document.addEventListener('visibilitychange',toggle);
  toggle();
  return ()=>{ if(!reduced.matches)opening=0; };
}
