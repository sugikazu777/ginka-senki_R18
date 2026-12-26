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

export function arrowWind(c:Ink,t:number) {
  c.save();
  c.globalAlpha=.88*Math.sin(t*Math.PI);
  c.lineWidth=1.6;
  c.strokeStyle='#fff3b0';
  for (const sign of [-1,1]) {
    c.beginPath();
    c.moveTo(-125,sign*10);
    c.bezierCurveTo(-72,sign*(33-21*t),-35,sign*-3,-4,0);
    c.stroke();
    c.fillStyle='#ffdc77';
    for(let j=0;j<6;j++) c.fillRect(-12-14*j,sign*(3+Math.sin(t*6+j)*j*2),5,2);
  }
  c.restore();
}

export function signature(c:Ink,id:string,t:number,critical=false) {
  if (t<=0 || t>=1) return;
  const u=1-(1-t)**3;
  c.save();
  c.globalAlpha=Math.sin(t*Math.PI)**.56;
  const size=critical?1.17:.85;
  c.scale(size,size);
  if (id==='lilia') {
    c.shadowColor='#68cfff';c.shadowBlur=5;
    for(let i=0;i<8;i++) {
      c.save();
      const a=i*2.39;
      c.translate(u*(27+75*Math.cos(a)),u*85*Math.sin(a)-25*t);
      c.rotate(a+4*t);
      c.scale(1,.34+.7*Math.abs(Math.cos(9*t+i)));
      c.fillStyle=i%3?'#fffefd':'#bfebff';
      petal(c,13+5*(i%3));
      c.restore();
    }
  } else if(id==='mina'){
    c.strokeStyle='#ffdc81';c.shadowColor='#ffb743';c.shadowBlur=6;
    for(let j=0;j<2;j++){
      c.lineWidth=2.2-j;
      c.beginPath();c.ellipse(12*u,0,9+20*u,12+u*(49-j*12),-.32,-1.21,1.33);c.stroke();
    }
    c.fillStyle='#fff1ae';
    for(let j=0;j<6;j++){
      c.save();c.translate(12+84*u,0);c.rotate((j-2.5)*.32);c.scale(-1,.45);
      petal(c,14+9*(j%3));c.restore();
    }
  } else if(id==='elis'){
    for(let j=0;j<5;j++){
      const angle=j*tau/5+.2;
      lily(c,Math.cos(angle)*54*u,Math.sin(angle)*40*u-22*t,11,c.globalAlpha);
    }
  } else if (id==='fiona') {
    c.strokeStyle='#ffda86';c.lineWidth=3;
    c.beginPath();c.moveTo(0,-35);c.lineTo(32,-26);c.quadraticCurveTo(31,24,0,39);
    c.quadraticCurveTo(-31,24,-32,-26);c.closePath();
    c.fillStyle='#306498a8';c.fill();c.stroke();
    lily(c,0,-1,24*u,c.globalAlpha);
  } else if (id==='rosa') {
    for(let i=0;i<10;i++) {
      const a=i*2.4;
      c.save();
      c.translate(u*(14+85*Math.cos(a)),u*68*Math.sin(a)+t*t*26);
      c.rotate(a+t*4);c.scale(1,.4+.6*Math.abs(Math.sin(t*6+a)));
      const rose=c.createLinearGradient(0,0,20,0);
      rose.addColorStop(0,'#8c0f37');rose.addColorStop(.68,'#ed3056');rose.addColorStop(1,'#ffc2ad');
      c.fillStyle=rose;c.beginPath();c.moveTo(0,0);
      c.bezierCurveTo(15,-15,23,-8,19,1);c.quadraticCurveTo(17,14,0,0);c.fill();c.restore();
    }
  } else if (id==='serena') {
    c.fillStyle='#fae2ff';c.shadowBlur=8;c.shadowColor='#ac43ff';
    for(let i=0;i<9;i++) {
      const a=i*2.4+u*.75;
      c.save();c.translate(Math.cos(a)*86*u,Math.sin(a)*69*u);
      c.rotate(i+t);c.beginPath();
      for(let j=0;j<8;j++){
        const r=j%2?3:10+i%4*3;
        c.lineTo(r*Math.cos(j*tau/8),r*Math.sin(j*tau/8));
      }
      c.fill();c.restore();
    }
  }
  c.restore();
}
