// Eye coordinates in the 1672 × 941 enemy lineup. The same accent follows
// the animal from the portrait to the ground and its first and later blows.
type Chief = { eyes:[number,number,number,number]; light:string; shade:string; beat:number };
export const chiefs:Record<string,Chief>={
  garda:  {eyes:[96,653,129,650],light:'#ff7c45',shade:'#81211b',beat:425},
  vera:   {eyes:[409,653,439,650],light:'#c7eaff',shade:'#305377',beat:385},
  morgana:{eyes:[701,654,733,652],light:'#ded6ff',shade:'#514293',beat:410},
  ingrid: {eyes:[1040,644,1068,641],light:'#ffc574',shade:'#783a1c',beat:885},
  helga:  {eyes:[1389,657,1419,654],light:'#ed96ff',shade:'#73178b',beat:390},
};

type Brush = CanvasRenderingContext2D;

// Local coordinates at the paws. Follow the same beat on the strike canvas
// without scheduling a second hit, sampling battle RNG, or moving the camera.
export function chiefWake(c:Brush,id:string,t:number){
  if(t<=0 || t>=1)return;
  const {light,shade}=chiefs[id];
  const bear=id==='ingrid', moon=id==='morgana'||id==='helga', swift=id==='vera';
  const out=1-(1-t)**3;
  c.save();
  c.globalAlpha=Math.min(1,t*12)*(1-t);
  c.scale(1,.36);
  const r=34+out*117;
  const halo=c.createRadialGradient(0,0,0,0,0,r);
  halo.addColorStop(0,'transparent');
  halo.addColorStop(.62,shade+'61');
  halo.addColorStop(.87,light+'ad');
  halo.addColorStop(.97,'#fff1cf');
  halo.addColorStop(1,'transparent');
  c.fillStyle=halo;
  c.fillRect(-r,-r,r*2,r*2);
  c.restore();

  c.save();
  for(let i=0;i<24;i++){
    const sign=i%2?1:-1, depth=(i*17%23)/23;
    const p=Math.max(0,(t-depth*.14)/(1-depth*.14));
    const drift=1-(1-p)**2;
    const x=sign*(19+(46+82*depth)*drift);
    const y=(i*13%21)-12-(moon?drift*(70+depth*87):4*p*(1-p)*(16+depth*(bear?66:42)));
    c.globalAlpha=Math.min(1,p*16)*(1-p);
    c.save();
    c.translate(x,y);
    if(bear){
      c.rotate(sign*(depth+p*5));
      const s=2+depth*4;
      c.fillStyle=i%3?'#76472e':light;
      c.beginPath();c.moveTo(-s,0);c.lineTo(0,-s);c.lineTo(s,-s*.3);c.lineTo(.4*s,s);c.fill();
      c.fillStyle='#ffe4ae';c.fillRect(-s*.4,-s*.7,s,1.4);
    }else{
      c.rotate(moon?Math.sin(i+p*5)*.55:sign*(swift?1.22:.74));
      c.shadowColor=light;c.shadowBlur=6;
      c.fillStyle=i%3?light:'#fffef1';
      c.beginPath();c.ellipse(0,0,1.2+depth,(swift?16:moon?5:8)*depth+.8,0,0,Math.PI*2);c.fill();
    }
    c.restore();
  }
  c.restore();
}

export function entranceWake(node:HTMLElement,id:string,clock:Animation){
  // Direct canvas children of a piece are reserved for walking sprites.
  const layer=document.createElement('span');
  layer.className='chief-wake';
  layer.setAttribute('aria-hidden','true');
  const canvas=document.createElement('canvas');
  canvas.width=320;canvas.height=256;
  // Like the strike canvas, avoid compiling GPU shaders on the contact frame.
  const c=canvas.getContext('2d',{willReadFrequently:true});
  if(!c)return;
  layer.append(canvas);
  node.append(layer);
  c.translate(160,190);
  const beat=chiefs[id].beat;
  const tail=Number(clock.effect!.getTiming().duration)-beat;
  let frame:number;
  const draw=()=>{
    const t=(Number(clock.currentTime)-beat)/tail;
    if(t>0){
      c.clearRect(-160,-190,320,256);
      chiefWake(c,id,t);
    }
    if(t<1)frame=requestAnimationFrame(draw);
  };
  draw();
  return ()=>{cancelAnimationFrame(frame);layer.remove();};
}
