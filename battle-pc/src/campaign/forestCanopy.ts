import atlasUrl from '../../assets/images/collections/tactical-battle/forest-canopies.webp?url';
import floor1 from '../../assets/images/collections/tactical-battle/ep01-forest-floor.webp?url';
import floor3 from '../../assets/images/collections/tactical-battle/ep03-forest-floor.webp?url';
import floor4 from '../../assets/images/collections/tactical-battle/ep04-forest-floor.webp?url';
import floor5 from '../../assets/images/collections/tactical-battle/ep05-forest-floor.webp?url';
import floor7 from '../../assets/images/collections/tactical-battle/ep07-forest-floor.webp?url';
import floor8 from '../../assets/images/collections/tactical-battle/ep08-forest-floor.webp?url';
import floor9 from '../../assets/images/collections/tactical-battle/ep09-forest-floor.webp?url';
import floor10 from '../../assets/images/collections/tactical-battle/ep10-forest-floor.webp?url';
import floor11 from '../../assets/images/collections/tactical-battle/ep11-forest-floor.webp?url';
import {artHeight, artWidth, boardPadding} from './raisedBoard';
import type { Pos } from '../engine/battle/api';

// Rows run left to right by episode. The forest gate has no playable forest tiles.
const canopy = [
  {index:0, floor:floor1}, {index:1}, {index:2, floor:floor3},
  {index:3, floor:floor4}, {index:4, floor:floor5}, null,
  {index:5, floor:floor7}, {index:6, floor:floor8}, {index:7, floor:floor9},
  {index:8, floor:floor10}, {index:9, floor:floor11}, {index:10}, {index:11},
];

async function load(src:string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

// Compose once on the raised terrain, beneath the grid, actors and weather.
// The context already accounts for the resolution of the standard or HD painting.
export async function drawForest(
  board: HTMLCanvasElement, stage: number, cells: Pos[],
  grid: {ox:number; oy:number; dx:number; dy:number}, side: number, inset: number
) {
  const spec = canopy[stage];
  if (!spec || !cells.length) return;
  const {index,floor} = spec;
  const [atlas,underlay] = await Promise.all([load(atlasUrl), floor && load(floor)]);
  const ctx = board.getContext('2d')!;
  // Small, feathered meadow patches cover trunks baked into the original maps.
  // Keep the cut-out edges of the diorama intact.
  if (underlay) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.drawImage(underlay,0,0,artWidth+side*2,artHeight+boardPadding*2);
    ctx.restore();
  }
  const {ox,oy,dx,dy} = grid;
  // Two old treetops projected beyond the rear cliff of the ravine.
  // Trim only those tips, along the original ledge, before planting the new ones.
  if (stage === 6) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.moveTo(221,524);
    ctx.lineTo(346,465);
    ctx.lineTo(346,412);
    ctx.lineTo(221,412);
    ctx.closePath();
    ctx.moveTo(669,267);
    ctx.lineTo(795,202);
    ctx.lineTo(795,158);
    ctx.lineTo(669,158);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Match the approved 196 × 154 crown at the 130% board spacing.
  const halfWidth = 72 * 1.3, halfHeight = halfWidth / Math.SQRT2;
  const sx = (index % 4) * 362 + 2, sy = Math.floor(index / 4) * 362 + 32;
  const sprite = document.createElement('canvas');
  sprite.width = 392;
  sprite.height = 338; // Include the last 15px of contact shadow below the roots.
  const tree = sprite.getContext('2d')!;
  tree.scale(2,2);
  tree.translate(98,85);
  tree.save();
  tree.translate(0,47);
  tree.scale(1,.36);
  const shade = tree.createRadialGradient(0,0,0,0,0,98);
  shade.addColorStop(0,'#150f05bf');
  shade.addColorStop(1,'#150f0500');
  tree.fillStyle = shade;
  tree.fillRect(-98,-98,196,196);
  tree.restore();
  if (stage === 11) tree.filter = 'brightness(80%)';
  if (stage === 2 || stage === 6) tree.filter = 'brightness(115%) contrast(108%)';
  tree.drawImage(atlas,sx,sy,358,287,-98,-85,196,154);
  cells.sort((a,b) => (a.y-a.x) - (b.y-b.x));
  for (const {x,y} of cells) {
    ctx.save();
    ctx.translate(side+ox+dx*(x+y),inset+oy+dy*(y-x));
    ctx.scale(dx/halfWidth,dy/halfHeight);
    if ((x*3+y*5+x*y)%7 < 3) ctx.scale(-1,1);
    ctx.drawImage(sprite,-98,-85,196,169);
    ctx.restore();
  }
}
