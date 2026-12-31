import { bridgeReviewEngine, bridgeArtGrid } from './bridgeReview';
import { bridgeArtwork } from './bridgeArtwork';
import { boardPadding, raisedBoard, artWidth, artHeight } from './raisedBoard';
import valley from '../../assets/images/collections/tactical-battle/east-farm-valley-panorama.webp?url';
import { campaignEngine, gameId } from './encounter';
import { idleMapFrame, feetAnchorY, mapSpriteHeight } from '../s01/detailTextures';
import { enemyIdleArt } from '../s01/enemyArt';
import background from '../../assets/images/collections/tactical-battle/ep03-berna-footpaths.webp?url';

const canvas = document.querySelector('canvas')!;
const ctx = canvas.getContext('2d')!;
const grid = document.querySelector<HTMLInputElement>('#grid')!;
const units = document.querySelector<HTMLInputElement>('#units')!;
const info = document.querySelector('output')!;
const { core } = bridgeReviewEngine(campaignEngine.cfg);
const battle = core.createBattle(2, core.standardRoster(2), 1);
const {ox,oy,dx,dy} = bridgeArtGrid;
function point(x:number, y:number) {
  return { x:ox + dx*(x+y), y:oy + dy*(y-x) };
}
async function loadImage(url:string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
async function start() {
  const floating = new URLSearchParams(location.search).get('art') === 'floating-bridge';
  const painting = await bridgeArtwork(background);
  const ground = floating ? await raisedBoard(painting,battle.w,battle.h,ox,oy,dx,dy)
    : {canvas:painting,drawHeight:artHeight};
  const scenery = floating ? await loadImage(valley) : undefined;
  const scale = floating ? .87 : 1;
  const marginX = (1-scale)*canvas.width/2, marginY = (1-scale)*canvas.height/2;
  const sprites = await Promise.all(battle.units.map(async unit => {
    const id = gameId(unit.id);
    const enemy = enemyIdleArt.get(unit.id);
    const image = enemy ? await loadImage(enemy.url) : await idleMapFrame(id);
    const width = enemy ? enemy.width*dx/93.6 : mapSpriteHeight(id)*dx/93.6*image.width/image.height;
    const height = width*image.height/image.width;
    return {image, width, height, anchor:enemy ? 1 : feetAnchorY, pos:point(unit.x,unit.y)};
  }));
  sprites.sort((a,b)=>a.pos.y-b.pos.y);
  function draw() {
    ctx.setTransform(1,0,0,1,0,0);
    if (scenery) ctx.drawImage(scenery,0,0,canvas.width,canvas.height);
    ctx.setTransform(scale,0,0,scale,marginX,marginY);
    ctx.drawImage(ground.canvas,0,floating ? -boardPadding : 0,artWidth,ground.drawHeight);
    if (grid.checked) {
      ctx.beginPath();
      for (let y=0;y<battle.h;y++) for (let x=0;x<battle.w;x++) {
        const p=point(x,y);
        ctx.moveTo(p.x-dx,p.y); ctx.lineTo(p.x,p.y-dy); ctx.lineTo(p.x+dx,p.y);
        ctx.lineTo(p.x,p.y+dy); ctx.closePath();
      }
      ctx.strokeStyle='rgba(255,248,209,.62)'; ctx.stroke();
    }
    if (units.checked) for (const s of sprites)
      ctx.drawImage(s.image,s.pos.x-s.width/2,s.pos.y-s.height*s.anchor,s.width,s.height);
  }
  grid.onchange=units.onchange=draw;
  canvas.onclick=e=>{
    const rect=canvas.getBoundingClientRect();
    const a=(((e.clientX-rect.left)*canvas.width/rect.width-marginX)/scale-ox)/dx;
    const b=(((e.clientY-rect.top)*canvas.height/rect.height-marginY)/scale-oy)/dy;
    const x=Math.round((a-b)/2), y=Math.round((a+b)/2);
    if(x<0 || y<0 || x>=battle.w || y>=battle.h){info.value='8ターン防衛';return;}
    const u=core.unitAt(battle,x,y);
    info.value='('+x+', '+y+')　'+core.terrain(battle,x,y).name+(u?'　'+(enemyIdleArt.get(u.id)?.name??u.name):'');
  };
  draw();
  canvas.dataset.ready='true';
}
void start();
