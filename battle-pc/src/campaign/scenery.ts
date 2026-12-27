import type {FieldStage} from './fieldScene';

// Screen-space wind and light. Water glints are children of actual river cells,
// and mist is behind the raised ground, so neither can slide across the grid.
export function decorateField(board:HTMLElement,world:HTMLElement,stage:FieldStage) {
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
  function resize() {
    layer.width=board.clientWidth;
    layer.height=board.clientHeight;
  }
  resize();
  new ResizeObserver(resize).observe(board);
  let next=0,frame=0;
  function paint(ms:number) {
    if (!board.isConnected) return;
    frame=requestAnimationFrame(paint);
    if (ms<next) return;
    next=ms+50;
    const w=layer.width,h=layer.height,t=ms/1000;
    ctx.clearRect(0,0,w,h);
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
        ctx.globalAlpha=.72;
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
    const gale=stage===2 && world.classList.contains('last-watch');
    if(gale){
      for(let i=0;i<24;i++){
        const u=(i*.618+t*(.29+i%5*.032))%1;
        ctx.save();
        ctx.translate(u*(w+80)-40,(i*.381%1)*h+55*Math.sin(i+u*5)-68*u);
        ctx.rotate(i+t*5);
        ctx.globalAlpha=.86*Math.sin(u*Math.PI);
        ctx.fillStyle=i%3===0?'#d79031':i%3===1?'#ffe599':'#bfcd64';
        ctx.beginPath();ctx.ellipse(0,0,9,1+3*Math.abs(Math.sin(8*t+i)),.1,0,2*Math.PI);ctx.fill();
        ctx.restore();
      }
    }
    for(let i=1;i<=(stage===2?8:34);i++) {
      const u=(i*.618+t*(.035+.008*(i%4)))%1;
      const leaf=stage<2 && i%5===0;
      const bee=stage>=3 && i%9===0;
      const x=(w+110)*((i*.391+t*(leaf?.024:.009))%1)-55;
      const y=(leaf?u:1-u)*h;
      ctx.save();
      ctx.globalAlpha=Math.sin(u*Math.PI)*.76;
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
        ctx.fillStyle=stage>=3?'#ffe68c':'#fffdd4';
        ctx.beginPath();ctx.arc(0,0,.9+Math.sin(t*2+i)**2,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    }
  }
  function toggle() {
    cancelAnimationFrame(frame);
    layer.hidden=reduced.matches;
    if (!document.hidden && !reduced.matches) frame=requestAnimationFrame(paint);
  }
  reduced.addEventListener('change',toggle);
  document.addEventListener('visibilitychange',toggle);
  toggle();
}
