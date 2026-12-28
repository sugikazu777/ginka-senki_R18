type Ink=CanvasRenderingContext2D;
const tau=2*Math.PI;
function petal(c:Ink,size:number) {
  c.beginPath();
  c.moveTo(0,0);
  c.bezierCurveTo(size*.32,-size*.49,size*.78,-size*.19,size,0);
  c.bezierCurveTo(size*.73,size*.37,size*.25,size*.28,0,0);
  c.fill();
}
export function lily(c:Ink,x:number,y:number,r:number,alpha:number) {
  c.save();
  c.translate(x,y);
  c.globalAlpha=alpha;
  c.shadowColor='#aff9ff';
  c.shadowBlur=5;
  for(let i=0;i<6;i++) {
    c.rotate(tau/6);
    c.fillStyle=i%2?'#fffdf6':'#c7e8ff';
    petal(c,r*(i%2?1:.83));
  }
  c.fillStyle='#ffcc54';
  c.beginPath();c.arc(0,0,r*.18,0,tau);c.fill();
  c.restore();
}

// Local coordinates face right, with the origin at the point of contact.
// Use the strike clock throughout, including its pause on a successful hit.
const clamp = (n:number) => Math.max(0,Math.min(n,1));
const blades = {
  lilia: { angle:.54, length:94, bend:58, width:10, glow:'#83d5ff' },
  rosa:  { angle:-.84, length:108, bend:13, width:8, glow:'#ed174c' },
  fiona: { angle:.97, length:80, bend:31, width:14, glow:'#ffb446' },
};

export function bladeTrail(c:Ink, id:keyof typeof blades, t:number, critical:boolean) {
  if (t<=0 || t>=1) return;
  const {angle,length,bend,width,glow} = blades[id];
  const head = 1-(1-t)**2, tail = t**3;
  c.save();
  c.rotate(angle);
  c.globalAlpha = clamp((1-t)*2.5);
  c.shadowColor = glow;
  // Sweep a tapered ribbon along a parabola. The tip crosses the victim
  // first; only a fine strand remains as the blade completes its arc.
  function sweep(offset:number, thickness:number, fill:string, blur:number) {
    c.fillStyle=fill;
    c.shadowBlur=blur;
    c.beginPath();
    for (const sign of [1,-1]) {
      for (let i=0; i<=20; i++) {
        const f=sign>0 ? i/20 : 1-i/20;
        const u=2*(tail+f*(head-tail))-1;
        c.lineTo(length*u, bend*u*u + offset + sign*thickness*Math.sin(Math.PI*f)*(head-tail));
      }
    }
    c.closePath();
    c.fill();
  }
  sweep(0,width,glow,11);
  sweep(0,width*.36,'#fffdf5',4);
  if (critical) {
    sweep(-13,2.3,glow,6);
    sweep(17,1.5,'#fff9ea',5);
  }
  c.restore();
}

// Shield centres relative to the planted feet in the contact pose.
// The front-left atlas has the sword arm forward and the shield behind her.
export function shieldRipple(c:Ink,x:number,y:number,direction:string,t:number,critical:boolean) {
  if(t<=0 || t>=1) return;
  const back=direction.startsWith('back'), left=direction==='front-left';
  c.save();
  c.translate(x+(back ? -10 : left ? -64 : 56),y-81);
  c.rotate(back ? 0 : left ? .48 : .08);
  c.scale(back ? .38 : .59,1);
  c.strokeStyle='#fff4bd';
  c.shadowColor='#ffa426';
  c.shadowBlur=7;
  for(let i=0;i<(critical?3:2);i++) {
    const u=clamp((t-i*.17)*1.5);
    if(u<=0 || u>=1) continue;
    c.globalAlpha=Math.sin(Math.PI*u)**.65;
    c.lineWidth=3.6-2.7*u;
    c.beginPath();c.arc(0,0,5+40*u,0,tau);c.stroke();
  }
  c.restore();
}

function glint(c:Ink,x:number,y:number,r:number) {
  c.beginPath();
  c.moveTo(x,y-r);
  c.quadraticCurveTo(x,y,x+.7*r,y);
  c.quadraticCurveTo(x,y,x,y+r);
  c.quadraticCurveTo(x,y,x-.7*r,y);
  c.quadraticCurveTo(x,y,x,y-r);
  c.fill();
}

// Sample the same ballistic path as the projectile. Once the tip has
// arrived the tail keeps travelling, without drawing a second projectile.
export function shotTrail(c:Ink,x:number,y:number,arc:number,t:number,magic:boolean,critical:boolean) {
  const span=magic ? .92 : .73;
  if(t<=0 || t>=1+span) return;
  const start=clamp(t-span), end=clamp(t);
  const px=(u:number)=>x*(1-u), py=(u:number)=>(y-4*arc*u)*(1-u);
  c.save();
  c.globalAlpha=clamp((1+span-t)/span);
  const glow=magic?'#8541ff':'#ffb320';
  c.shadowColor=glow;
  c.shadowBlur=8;
  const g=c.createLinearGradient(px(start),py(start),px(end),py(end));
  g.addColorStop(0,glow+'00');
  g.addColorStop(.55,magic?'#6951ed':'#ffcf57');
  g.addColorStop(1,magic?'#f6dfff':'#fffde3');
  c.strokeStyle=g;
  c.lineCap='round';
  for (let j=0;j<1+Number(critical || magic);j++) {
    c.lineWidth=j?1.7:magic?6:3;
    c.beginPath();
    for(let i=0;i<=20;i++) {
      const u=start+(end-start)*i/20;
      const twist=j?Math.sin(u*10-t*6)*Math.sin(Math.PI*i/20)*13:0;
      c.lineTo(px(u),py(u)+twist);
    }
    c.stroke();
  }
  c.fillStyle=magic?'#eacbff':'#fff4ae';
  c.shadowBlur=4;
  const count=critical?22:13;
  for(let i=0;i<count;i++) {
    const u=(i+.5)/count, age=(t-u)/span;
    if(age<=0 || age>=1) continue;
    const r=Math.sin(age*Math.PI)*(magic?6:3.5);
    glint(c,px(u)+age*7,py(u)+Math.sin(i*4)*age*(magic?32:18),r);
  }
  c.restore();
}

export function shieldBloom(c:Ink,t:number) {
  if(t<=0 || t>=1) return;
  c.save();
  c.globalAlpha=Math.sin(t*Math.PI)**.56;
  c.scale(.85,.85);
  c.strokeStyle='#ffda86';c.lineWidth=3;
  c.beginPath();c.moveTo(0,-35);c.lineTo(32,-26);c.quadraticCurveTo(31,24,0,39);
  c.quadraticCurveTo(-31,24,-32,-26);c.closePath();
  c.fillStyle='#306498a8';c.fill();c.stroke();
  lily(c,0,-1,24*(1-(1-t)**3),c.globalAlpha);
  c.restore();
}

export function signature(c:Ink,id:string,t:number,critical:boolean) {
  if(t<=0 || t>=1) return;
  const u=1-(1-t)**3;
  c.save();
  c.globalAlpha=Math.sin(t*Math.PI)**.56;
  const size=critical?1.14:.89;
  c.scale(size,size);
  if(id==='lilia' || id==='rosa') {
    const rose=id==='rosa';
    const shade=c.createLinearGradient(0,0,20,0);
    shade.addColorStop(0,'#8c0f37');shade.addColorStop(.68,'#ed3056');shade.addColorStop(1,'#ffc2ad');
    c.shadowColor=rose?'#9f113c':'#68cfff';c.shadowBlur=4;
    c.rotate(blades[id].angle);
    for(let i=0;i<(critical?10:6);i++) {
      c.save();
      const a=i*2.39;
      c.translate(u*(26+73*Math.cos(a)),u*52*Math.sin(a)+t*t*(rose?30:-26));
      c.rotate(a+t*(i%2?5:-3));
      c.scale(1,.28+.72*Math.abs(Math.sin(7*t+a)));
      if(rose) {
        c.fillStyle=shade;c.beginPath();c.moveTo(0,0);
        c.bezierCurveTo(15,-15,23,-8,19,1);c.quadraticCurveTo(17,14,0,0);c.fill();
      } else {
        c.fillStyle=i%3?'#fffefd':'#bfebff';
        petal(c,13+4*(i%3));
      }
      c.restore();
    }
  } else if(id==='mina' || id==='fiona') {
    const metal=id==='fiona';
    c.shadowColor=metal?'#ff7a19':'#ffbe27';c.shadowBlur=5;
    for(let i=0;i<(critical?21:13);i++) {
      const a=metal?i*2.39:Math.sin(2.39*i)*.92;
      const d=(42+i%5*16)*u;
      c.save();
      c.translate(d*Math.cos(a),d*Math.sin(a)*.8+(metal?48*t*t-21*u:0));
      c.fillStyle=i%3?'#fff8c6':metal?'#ff9828':'#ffd34f';
      if(metal) {
        c.rotate(a+t*.65);
        c.scale(1,.29);petal(c,24*(1-t)+4);
      } else glint(c,0,0,3+i%4*2);
      c.restore();
    }
  } else if(id==='serena') {
    c.fillStyle='#f7deff';c.shadowBlur=7;c.shadowColor='#913dff';
    for(let i=0;i<(critical?16:10);i++) {
      const a=i*2.4+u*.75, r=(47+13*(i%4))*u;
      glint(c,Math.cos(a)*r,Math.sin(a)*r*.8-18*t,4+Math.sin(i+t*7)**2*10);
    }
  }
  c.restore();
}
