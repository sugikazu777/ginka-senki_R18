import {artHeight,artWidth} from './raisedBoard';

// Clearings on the approved miniature, in painting coordinates without the rim.
// Keep the lamp, the spring itself and the cut sides of the board in shade.
const clearings = [
  [496,479,1.16], [362,564,.78], [674,543,.96], [746,407,.8],
  [689,341,.64], [922,229,1.02], [1040,342,.84], [1200,306,.74],
  [1318,409,.89], [1134,499,1.05], [920,637,.89], [752,745,.75],
] as const;

// Feathered openings between leaves. Bake the penumbra once, then move the
// two depths of canopy independently so patches open and close as they sway.
function canopy(seed:number,moonlit:boolean) {
  const sheet=document.createElement('canvas');
  sheet.width=288;
  sheet.height=144;
  const c=sheet.getContext('2d')!;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  function spot(x:number,y:number,r:number,alpha:number) {
    c.save();
    c.translate(x,y);
    c.rotate((random()-.5)*.85);
    c.scale(r,r*(.38+.27*random()));
    const light=c.createRadialGradient(0,0,0,0,0,1);
    light.addColorStop(0,moonlit ? '#edf8ff' : '#fff9bc');
    light.addColorStop(.48,moonlit ? '#aad6ffa0' : '#ffe780a0');
    light.addColorStop(1,moonlit ? '#8bbfff00' : '#ffdc7400');
    c.fillStyle=light;
    c.globalAlpha=alpha;
    c.fillRect(-1,-1,2,2);
    c.restore();
  }
  spot(144,72,106,.21);
  for(let n=0;n<12;n++){
    const x=58+172*random(), y=43+58*random();
    spot(x,y,26+random()*17,.24);
    for(let i=0;i<8;i++)
      spot(x+(random()-.5)*59,y+(random()-.5)*31,5+random()*14,.25+random()*.56);
  }
  c.globalCompositeOperation='destination-out';
  for(let i=0;i<64;i++)spot(30+random()*228,24+random()*96,9+random()*25,.92);
  return sheet;
}

export function forestSunlight(ground:HTMLElement) {
  const layer=document.createElement('canvas');
  layer.width=artWidth;
  layer.height=artHeight;
  layer.className='forest-sunlight';
  layer.setAttribute('aria-hidden','true');
  Object.assign(layer.style,{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none',
    filter:'none',mixBlendMode:'screen'});
  const ctx=layer.getContext('2d');
  if(!ctx)return;
  ground.append(layer);
  const daylight=[61,62,63].map(seed=>canopy(seed,false));
  const silver=[61,62,63].map(seed=>canopy(seed,true));
  let phase=0;
  return {layer,paint(dt:number,wind:number,calm:number){
    const sheets=ground.closest('.moonlit') ? silver : daylight;
    phase+=dt*(.78+.64*wind);
    ctx.clearRect(0,0,artWidth,artHeight);
    // The same gust that carries the leaves reaches the west paths first.
    for(const [i,[x,y,size]] of clearings.entries()){
      const a=phase-x*.004+y*.002;
      const sway=Math.sin(a)+.28*Math.sin(a*1.77+i);
      ctx.save();
      ctx.translate(x+(13+wind*11)*sway,y+5*Math.cos(a*.82+i));
      ctx.rotate((i%2 ? -.38 : .32)+.055*sway);
      ctx.scale(size,size);
      const strength=(.35+.65*calm)*(.83+.17*Math.sin(a*1.18+i));
      ctx.globalAlpha=.58*strength;
      ctx.drawImage(sheets[i%3],-144,-72);
      ctx.globalAlpha=.46*strength;
      ctx.drawImage(sheets[(i+1)%3],-97+19*Math.sin(a*1.32+i),-46+9*Math.cos(a),192,96);
      ctx.restore();
    }
  }};
}
