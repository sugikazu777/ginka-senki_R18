import {propImages} from '../s01/art';
import {apiaryGrid} from './apiary';
import canopyUrl from '../../assets/images/collections/tactical-battle/ep04-canopy.png?url';

// Recenter the extended rectangle within the 1672 px canvas. Shift the
// original painting and grid together, leaving the tactical map unchanged.
const shift = 56;
export const boardGrid = {...apiaryGrid,ox:apiaryGrid.ox-shift};
export const apiaryMargin = {columns:4.25, top:144};

// Composite the cover markers once, below the interactive grid and units.
export async function apiaryArtwork(url:string, rows:string[]) {
  const [art, fence, canopy] = await Promise.all([url, propImages.fence, canopyUrl].map(async src => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  }));
  const canvas = document.createElement('canvas');
  canvas.width = art.naturalWidth;
  canvas.height = art.naturalHeight + apiaryMargin.top;
  const ctx = canvas.getContext('2d')!;
  const {ox,oy,dx,dy} = apiaryGrid;
  ctx.translate(-shift,apiaryMargin.top);
  ctx.drawImage(art,0,0);
  // Feather just the margins above the altar and beyond the beehives.
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (const edge of [ctx.createLinearGradient(0,0,0,32),ctx.createLinearGradient(1672,0,1628,0)]) {
    edge.addColorStop(0,'black');
    edge.addColorStop(1,'transparent');
    ctx.fillStyle = edge;
    ctx.fillRect(0,0,art.width,art.height);
  }
  ctx.globalCompositeOperation = 'destination-over';
  ctx.drawImage(canopy,820,-218,580,386);
  ctx.drawImage(canopy,1600,105,510,340);
  ctx.restore();
  rows.forEach((row,y) => [...row].forEach((tile,x) => {
    if (tile !== 'H') return;
    ctx.save();
    ctx.translate(ox+(x+y)*dx,oy+(y-x)*dy);
    if (x > 6) ctx.scale(-1,1);
    ctx.shadowColor = '#281a06aa';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 3;
    ctx.drawImage(fence,-30,-33,60,51);
    ctx.restore();
  }));
  return canvas;
}
