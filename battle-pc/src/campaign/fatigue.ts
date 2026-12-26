// Landmarks on the 332 x 351 detail portrait before its per-character CSS zoom.
// Only the panel's live SVG filter moves the brows, eyelids and mouth corners.
const features:Record<string,number[]>={
  lilia:[163,144,216,142,193,190], mina:[161,157,218,155,194,205],
  elis:[159,148,215,146,192,193], fiona:[158,146,213,145,190,195],
  rosa:[159,140,211,138,189,184], serena:[160,140,210,139,187,185],
};

export function expression(img:HTMLImageElement,id:string) {
  if (!features[id]) return;
  const key='fatigue-'+id;
  img.style.setProperty('--tired-face','url(#'+key+')');
  if (document.getElementById(key)) return;
  const [lx,ly,rx,ry,mx,my]=features[id];
  const canvas=document.createElement('canvas');
  canvas.width=332;canvas.height=351;
  const c=canvas.getContext('2d')!;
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
    offset(x+9*s,y-14,22,10,-4);
    offset(x,y-4,23,8,2.7);
    offset(mx-15*s,my-1,15,12,4.8);
  }
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('width','0');svg.setAttribute('height','0');
  svg.style.position='absolute';
  svg.innerHTML='<defs><filter id="'+key+'" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">'+
    '<feImage href="'+canvas.toDataURL()+'" preserveAspectRatio="none" result="map"/>'+
    '<feDisplacementMap in="SourceGraphic" in2="map" scale="21" xChannelSelector="R" yChannelSelector="G"/></filter></defs>';
  document.body.append(svg);
}