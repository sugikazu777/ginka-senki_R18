// Landmarks on the 332 x 351 detail portrait before its per-character CSS zoom.
// Only the panel's live SVG filter moves the brows, eyelids and mouth corners.
const features:Record<string,number[]>={
  lilia:[163,144,216,142,193,190], mina:[161,157,218,155,194,205],
  elis:[159,148,215,146,192,193], fiona:[158,146,213,145,190,195],
  rosa:[159,140,211,138,189,184], serena:[160,140,210,139,187,185],
};

type Mood='fatigue'|'intent'|'relief'|'solemn';
export function expression(img:HTMLImageElement,id:string,mood:Mood='fatigue') {
  if (!features[id]) return;
  const key=mood+'-'+id;
  img.style.setProperty('--'+(mood==='fatigue'?'tired':mood)+'-face','url(#'+key+')');
  if (document.getElementById(key)) return;
  const [lx,ly,rx,ry,mx,my]=features[id];
  const canvas=document.createElement('canvas');
  canvas.width=332;canvas.height=351;
  const c=canvas.getContext('2d',{willReadFrequently:true})!;
  c.fillStyle='rgb(128 128 128)';
  c.fillRect(0,0,332,351);
  const offset=(x:number,y:number,width:number,height:number,dy:number)=>{
    c.save();
    c.translate(x,y);c.scale(width,height);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'rgb(128 '+(128-dy*12)+' 128)');
    g.addColorStop(1,'rgb(128 128 128 / 0)');
    c.fillStyle=g;c.fillRect(-1,-1,2,2);
    c.restore();
  };
  for(const [x,y,s] of [[lx,ly,1],[rx,ry,-1]]) {
    const [brow,lid,mouth]={
      fatigue:[-4,2.7,4.8],intent:[3.2,1.1,2.4],solemn:[1.3,1.4,3.4],relief:[-1.4,1,-2.2],
    }[mood];
    offset(x+9*s,y-14,22,10,brow);
    offset(x,y-4,23,8,lid);
    offset(mx-15*s,my-1,15,12,mouth);
  }
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('width','0');svg.setAttribute('height','0');
  svg.style.position='absolute';
  svg.innerHTML='<defs><filter id="'+key+'" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">'+
    '<feImage href="'+canvas.toDataURL()+'" preserveAspectRatio="none" result="map"/>'+
    '<feDisplacementMap in="SourceGraphic" in2="map" scale="21" xChannelSelector="R" yChannelSelector="G"/></filter></defs>';
  document.body.append(svg);
}

// A moving upper lid and lash line in the detail portrait's own coordinate system.
// Keep the portrait, card crops and cut-in textures unmodified.
function lid(c:CanvasRenderingContext2D,x:number,y:number,width:number,amount:number,side:number,skin:string) {
  c.save();
  c.translate(x,y);
  c.scale(side*width/18,1);
  const v=-8+amount*14;
  const shade=c.createLinearGradient(0,-11,0,8);
  shade.addColorStop(0,'#bf746200');
  shade.addColorStop(.27,skin);
  shade.addColorStop(.74,skin);
  shade.addColorStop(1,'#d98c81');
  c.beginPath();
  c.moveTo(-18,3);
  c.bezierCurveTo(-13,-14,14,-16,19,-2);
  c.bezierCurveTo(9,v*1.5,-7,v*1.5,-18,3);
  c.fillStyle=shade;c.fill();
  c.beginPath();
  c.moveTo(-17,3);
  c.bezierCurveTo(-6,v*1.42,9,v*1.42,21,-3);
  c.bezierCurveTo(9,v*1.42+3,-7,v*1.42+1,-17,3);
  c.fillStyle='#603133';c.fill();
  c.restore();
}

const tint:Record<string,string>={lilia:'#f5c0bb',elis:'#fac9ac',mina:'#edb099',fiona:'#efaaa6',serena:'#e3a1ab',rosa:'#f4aea1'};
export function liveFace(img:HTMLImageElement,id:string){
  if(!features[id])return;
  expression(img,id,'solemn');
  expression(img,id,'intent');
  expression(img,id,'relief');
  const layer=document.createElement('canvas');
  layer.className='detail-portrait eyelids';
  layer.dataset.character=id;
  layer.width=664;layer.height=702;
  layer.setAttribute('aria-hidden','true');
  img.after(layer);
  const c=layer.getContext('2d',{willReadFrequently:true})!;
  c.scale(2,2);
  const [a,b,d,e]=features[id];
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const period=3950+a%7*179;
  let timer=0,raf=0;
  function gleam(){
    if(!img.parentElement?.classList.contains('art-lit')||reduce.matches)return;
    c.save();
    c.shadowColor='#fff2ad';c.shadowBlur=6;
    c.fillStyle='#fffde9';
    for(const [x,y] of [[a,b],[d,e]]){
      c.beginPath();c.arc(x+1,y-1,1.35,0,Math.PI*2);c.fill();
    }
    c.restore();
  }
  requestAnimationFrame(gleam);
  function blink(duration=165){
    if (['pain','relief'].includes(img.dataset.expression??'')) return;
    cancelAnimationFrame(raf);
    const start=performance.now();
    function draw(time:number){
      c.clearRect(0,0,332,351);
      const t=(time-start)/duration;
      if(!img.isConnected||reduce.matches)return;
      if(t>=1){gleam();return}
      const p=Math.min(1,t*3.1,(1-t)*2.1);
      c.globalAlpha=Math.min(1,p*2.7);
      lid(c,a,b,19,p,-1,tint[id]);
      lid(c,d,e,17,p,1,tint[id]);
      raf=requestAnimationFrame(draw);
    }
    raf=requestAnimationFrame(draw);
  }
  function rest(){
    if(!img.isConnected)return;
    if(!document.hidden&&!reduce.matches)blink();
    timer=window.setTimeout(rest,period+Math.random()*1550);
  }
  timer=window.setTimeout(rest,1700+Math.random()*1800);
  img.addEventListener('flinch',()=>blink(280));
  img.addEventListener('retire',()=>{clearTimeout(timer);cancelAnimationFrame(raf)},{once:true});
}

// Frontal cards share pupil separation and eye line even though the source crops differ.
export function closeCard(card:HTMLElement){
  const windowEl=card.querySelector('.card-portrait-window');
  if(!windowEl||windowEl.querySelector('.resting-eyes'))return;
  const c=document.createElement('canvas');
  c.className='resting-eyes';
  c.width=160;c.height=48;
  c.setAttribute('aria-hidden','true');
  const pen=c.getContext('2d')!;
  pen.scale(2,2);
  for(const side of [-1,1])lid(pen,40+side*18,12,12,1,side,'#e6afa1');
  windowEl.append(c);
}
