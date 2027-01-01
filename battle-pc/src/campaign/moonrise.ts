import type {Phrase} from './battlePolish';

export const warning: Phrase[] = [
  ['mina',{gate:true,start:0,duration:2.14,text:'……待って。何かいるよ。',mood:'worry'}],
  ['eris',{gate:true,start:2.39,duration:2.21,text:'風が……止まりました……。',mood:'worry'}],
];
export const brace: Phrase = ['lilia',{gate:true,start:4.85,duration:1.83,text:'……っ！　みんな、構えて！',mood:'worry'}];
export const impact = 7.45;

// Crossfade the sky independently of the HUD. Match the mirrored daytime panorama.
export function gateLighting(root:HTMLElement, night:boolean, image:string, duration:number) {
  const previous=root.classList.contains('moonlit');
  const sky=document.createElement('div');
  sky.style.cssText='position:absolute;inset:0;pointer-events:none;background-size:cover;';
  sky.style.backgroundImage=root.style.backgroundImage;
  sky.style.backgroundPosition=previous?'right 18%':'left center';
  if(!previous)sky.style.transform='scaleX(-1)';
  root.querySelector('.gate-sky')?.remove();
  root.style.backgroundImage='url("'+image+'")';
  root.classList.toggle('valley-view',!night);
  root.classList.toggle('moonlit',night);
  const surface=root.querySelector<HTMLElement>('.gate-moonlight')!;
  surface.getAnimations().forEach(a=>a.cancel());
  surface.style.opacity=night?'1':'0';
  if(!duration || previous===night)return;
  sky.className='gate-sky';
  root.prepend(sky);
  const timing={duration,easing:'ease-in-out'};
  sky.animate([{opacity:1},{opacity:0}],timing).onfinish=()=>sky.remove();
  surface.animate([{opacity:night?0:1},{opacity:night?1:0}],timing);
}

// Board-local black vapour, violet tongues of fire and sparks. Time is the
// boss track's playback position, so a slow frame never postpones the strike.
export function gateFire(layer:HTMLElement, point:{x:number;y:number}) {
  const canvas=document.createElement('canvas');
  canvas.width=880;canvas.height=600;
  canvas.style.cssText='position:absolute;width:440px;height:300px;pointer-events:none;left:'+
    (point.x-220)+'px;top:'+(point.y-235)+'px';
  canvas.className='gate-fire';
  layer.append(canvas);
  const c=canvas.getContext('2d')!;
  c.scale(2,2);
  c.translate(220,235);
  function haze(x:number,y:number,w:number,h:number,color:string){
    c.save();c.translate(x,y);c.scale(w,h);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color);g.addColorStop(1,'transparent');
    c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  }
  const clamp=(n:number)=>Math.min(1,Math.max(0,n));
  function paint(t:number){
    const age=t-impact, rise=clamp((t-2.2)/4.9), release=clamp(age/.95);
    c.clearRect(-220,-235,440,300);
    c.globalCompositeOperation='source-over';
    c.globalAlpha=rise*(1-release);
    haze(0,-32,174,88,'#0c021d');
    for(let i=0;i<18;i++){
      const a=i*2.4+t*.8;
      haze(Math.cos(a)*(106-62*rise+90*release),Math.sin(a*2)*17-28-rise*(i%5)*11,68,52,'#100b23cd');
    }
    c.globalCompositeOperation='lighter';
    c.globalAlpha=clamp((t-3.5)/2.8)*(1-release);
    haze(0,-20,180,50,'#8215e6ba');
    // Strands curl inward, and peel away from the silhouette on impact.
    for(let i=0;i<13;i++){
      const phase=i*2.39+t*3.9, x=(i-6)*12*(1.36-.52*rise+release);
      const h=(.24+rise*.76)*(92+32*Math.sin(phase*.76)+20*Math.cos(i*3.13));
      const root=12*Math.sin(i*17)-release*65;
      for(let j=0;j<22;j++){
        const u=j/22, k=1-u;
        const dx=19*Math.sin(phase-u*7.6)+11*Math.cos(phase*.72-u*12);
        const px=x*(1-u*.53)+dx*(.34+u)+u*u*(22+105*release);
        const py=root-h*u;
        haze(px,py,17*k+1,18*k+2,'#7204df20');
        haze(px,py,5.8*k+1,9*k+3,'#9b43ff30');
      }
    }
    haze(-12,-32,78,56,'#c455ff9a');
    for(let i=0;i<54;i++){
      const k=(t*(.4+i%7*.04)+i*.618)%1;
      const x=Math.sin(i*71)*(101+55*release)+12*Math.sin(t*5+i);
      haze(x,-k*181,2+i%3,5+i%5,'#e8b1ff');
    }
    c.globalAlpha=clamp(1-Math.abs(age)*4);
    haze(0,-43,210,100,'#dbb4ff');haze(0,-43,205,9,'#ffffff');
  }
  return {paint,remove:()=>canvas.remove()};
}
