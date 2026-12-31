import soilUrl from '../../assets/images/collections/tactical-battle/diorama-soil-faces.webp?url';

export const boardPadding = 96;
export type ScenicMargin = {columns:number; top:number; side?:number; bottom?:number};
export const artWidth = 1672, artHeight = 941;
const soilDepth = 18;

// Precomposed boards already include the soil faces, skyline and padding.
export type BakedBoard = {composite:string};

type Point = {x:number,y:number};

async function loadImage(src:string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

function drawSoil(ctx:CanvasRenderingContext2D, soil:HTMLImageElement,
  left:Point, front:Point, right:Point, depth:number) {
  for (const [index,[a,b]] of [[left,front],[front,right]].entries()) {
    ctx.save();
    ctx.transform(b.x-a.x,b.y-a.y,0,depth,a.x,a.y);
    ctx.drawImage(soil,0,index*soil.height/2,soil.width,soil.height/2,0,0,1,1);
    ctx.fillStyle = 'rgba(210, 169, 116, 0.16)';
    ctx.fillRect(0,0,1,1);
    const fade = ctx.createLinearGradient(0,.7,0,1);
    fade.addColorStop(0,'transparent');
    fade.addColorStop(1,'black');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = fade;
    ctx.fillRect(0,0,1,1);
    ctx.restore();
  }
}

// Paint the existing registered picture onto a raised board. Coordinates and
// unit anchors stay in the original 1672 x 941 art coordinate system.
export async function raisedBoard(art:BakedBoard | string | HTMLCanvasElement, width:number, height:number,
  originX:number, originY:number, dx:number, dy:number, margin?:ScenicMargin) {
  if (typeof art !== 'string' && 'composite' in art) {
    const image = await loadImage(art.composite);
    const board = document.createElement('canvas');
    board.width = image.naturalWidth;
    board.height = image.naturalHeight;
    board.getContext('2d')!.drawImage(image,0,0);
    return board;
  }
  const [picture, soil] = await Promise.all([typeof art === 'string' ? loadImage(art) : art,loadImage(soilUrl)]);
  const canvas = document.createElement('canvas');
  const side = margin?.side ?? 0;
  const widthWithSides = artWidth + 2*side;
  const resolution = Math.min(3, Math.max(1,picture.width/widthWithSides));
  canvas.width = Math.round(widthWithSides * resolution);
  canvas.height = Math.round((artHeight + 2*boardPadding) * resolution);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(canvas.width/widthWithSides,canvas.height/(artHeight+2*boardPadding));
  const inset = Math.max(boardPadding,margin?.top ?? 0);
  ctx.translate(side,inset);
  const point = (x:number,y:number) => ({x:originX+dx*(x+y), y:originY+dy*(y-x)});
  const back = width+.5+(margin?.columns ?? 0);
  const left = point(-1.5,-1.5), top = point(back,-1.5);
  const right = point(back,height+.5), front = point(-1.5,height+.5);
  drawSoil(ctx,soil,left,front,right,soilDepth);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(left.x,left.y);
  for (const p of [top,right,front]) ctx.lineTo(p.x,p.y);
  ctx.closePath();
  ctx.clip();
  const extra = margin?.top ?? 0;
  ctx.drawImage(picture,-side,-extra,widthWithSides,artHeight+extra+(margin?.bottom ?? 0));
  if (!extra) {
    // The outer scenic margin can cross the original painting's upper edge.
    ctx.save();
    ctx.scale(1,-1);
    ctx.drawImage(picture,0,0,artWidth,artHeight);
    ctx.restore();
  }
  // Feather inward from the two rear edges in painting coordinates.
  ctx.globalCompositeOperation = 'destination-out';
  for (const [a,b] of [[left,top],[top,right]]) {
    const ex = b.x-a.x, ey = b.y-a.y, length = Math.hypot(ex,ey);
    const fade = ctx.createLinearGradient(a.x,a.y,a.x-8*ey/length,a.y+8*ex/length);
    fade.addColorStop(0,'black');
    fade.addColorStop(1,'transparent');
    ctx.fillStyle = fade;
    ctx.fillRect(-side,-inset,widthWithSides,artHeight+2*boardPadding);
  }
  ctx.restore();
  return canvas;
}
