import grainUrl from '../../assets/images/collections/tactical-battle/diorama-soil-faces.webp?url';

export const boardPadding = 96;
export type ScenicMargin = {columns:number; top:number; side?:number; bottom?:number};
export const artWidth = 1672, artHeight = 941;
// Use the same fraction of a cell after each map's independent vertical scaling.
const plinthHeight = 3.2; // In vertical grid steps (dy), five times the original .64.

// Left to right in padded art coordinates, with the nearest corner at max y.
// Only explicit original-art previews keep their own base.
type Vertex = readonly [number,number];
type Rim = readonly [Vertex,Vertex,Vertex,...Vertex[]];
export type BakedBoard = {composite:string; rim:Rim | false; lightTint?:string};

async function loadImage(src:string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

function drawPlinth(ctx:CanvasRenderingContext2D, grain:HTMLImageElement, rim:Rim, depth:number) {
  const front = rim.reduce((tip,p,i) => p[1] > rim[tip][1] ? i : tip,0);
  for (let i=1; i<rim.length; i++) {
    const [x,y]=rim[i-1], [end,bottom]=rim[i];
    const right = i > front;
    const start = right ? rim[front][0] : rim[0][0];
    const span = (right ? rim[rim.length-1][0] : rim[front][0])-start;
    // Sample the same continuous grain around bends in the right face.
    ctx.save();
    ctx.transform(1,(bottom-y)/(end-x),0,depth,x,y);
    const width = end-x;
    const row = grain.height/2;
    ctx.drawImage(grain,(x-start)/span*grain.width,right ? row : 0,
      width/span*grain.width,row,0,0,width,1);
    // Rounded walnut lip, recessed brass hairline and a dark lower bevel.
    const shade = ctx.createLinearGradient(0,0,0,1);
    shade.addColorStop(0,'#21140df2');
    shade.addColorStop(.08,'#9b6038b0');
    shade.addColorStop(.145,right ? '#dcad788a' : '#ffe0aebd');
    shade.addColorStop(.23,'#824a2e8c');
    shade.addColorStop(.32,'#28151594');
    shade.addColorStop(.55,'#4c271e78');
    shade.addColorStop(.71,'#34190eb0');
    shade.addColorStop(.76,'#1f0e0bd9');
    shade.addColorStop(.805,right ? '#bd884ea3' : '#efd193cf');
    shade.addColorStop(.85,'#2d1814de');
    shade.addColorStop(.93,'#683821a6');
    shade.addColorStop(1,'#160f0bf2');
    ctx.fillStyle=shade;
    ctx.fillRect(0,0,width,1);
    if (right) {
      ctx.fillStyle='#190e122e';
      ctx.fillRect(0,0,width,1);
    }
    ctx.restore();
  }
}

// Paint the existing registered picture onto a raised board. Coordinates and
// unit anchors stay in the original 1672 x 941 art coordinate system.
export async function raisedBoard(art:BakedBoard | string | HTMLCanvasElement, width:number, height:number,
  originX:number, originY:number, dx:number, dy:number, margin?:ScenicMargin) {
  const baked = typeof art !== 'string' && 'composite' in art;
  const [picture, grain] = await Promise.all([
    baked ? loadImage(art.composite) : typeof art === 'string' ? loadImage(art) : art,
    loadImage(grainUrl)
  ]);
  const canvas = document.createElement('canvas');
  const side = margin?.side ?? 0;
  const widthWithSides = artWidth + 2*side;
  const resolution = Math.min(3, Math.max(baked ? 1 : 2,picture.width/widthWithSides));
  const inset = Math.max(boardPadding,margin?.top ?? 0);
  const point = (x:number,y:number) => ({x:side+originX+dx*(x+y), y:inset+originY+dy*(y-x)});
  const back = width+.5+(margin?.columns ?? 0);
  const left = point(-1.5,-1.5), top = point(back,-1.5);
  const right = point(back,height+.5), front = point(-1.5,height+.5);
  // Grow only below the picture. The grid, treetops and sunlight keep their original scale.
  const depth = dy*plinthHeight;
  const rim = baked ? art.rim : [[left.x,left.y],[front.x,front.y],[right.x,right.y]] as const;
  const paintedHeight = artHeight + 2*boardPadding;
  const tip = rim ? Math.max(...rim.map(p=>p[1])) + depth : 0;
  const drawHeight = Math.max(paintedHeight, Math.ceil(tip) + 2);
  canvas.width = Math.round(widthWithSides * resolution);
  canvas.height = Math.round(drawHeight * resolution);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(canvas.width/widthWithSides,canvas.height/drawHeight);
  if (baked) {
    if (rim) {
      // Clip away only the old base. Leave the treetops and cliffs unmasked.
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0,0);
      ctx.lineTo(0,rim[0][1]);
      for (const [x,y] of rim) ctx.lineTo(x,y+1);
      ctx.lineTo(widthWithSides,rim[rim.length-1][1]);
      ctx.lineTo(widthWithSides,0);
      ctx.clip();
    }
    ctx.drawImage(picture,0,0,widthWithSides,paintedHeight);
    if (art.lightTint) {
      // Light the terrain once, preserving the silhouette and the shared wooden base.
      ctx.save();
      ctx.globalCompositeOperation='multiply';
      ctx.fillStyle=art.lightTint;
      ctx.fillRect(0,0,widthWithSides,paintedHeight);
      ctx.globalCompositeOperation='destination-in';
      ctx.drawImage(picture,0,0,widthWithSides,paintedHeight);
      ctx.restore();
    }
    if (rim) {
      ctx.restore();
      drawPlinth(ctx,grain,rim,depth);
    }
    return {canvas,drawHeight};
  }
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(left.x,left.y);
  for (const p of [top,right,front]) ctx.lineTo(p.x,p.y);
  ctx.closePath();
  ctx.clip();
  const extra = margin?.top ?? 0;
  ctx.drawImage(picture,0,inset-extra,widthWithSides,artHeight+extra+(margin?.bottom ?? 0));
  if (!extra) {
    // The outer scenic margin can cross the original painting's upper edge.
    ctx.save();
    ctx.translate(0,inset);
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
    ctx.fillRect(0,0,widthWithSides,paintedHeight);
  }
  ctx.restore();
  if (rim) drawPlinth(ctx,grain,rim,depth);
  return {canvas,drawHeight};
}
