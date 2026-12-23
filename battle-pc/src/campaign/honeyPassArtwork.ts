import canopyUrl from '../../assets/images/collections/tactical-battle/ep04-canopy.png?url';
import {artWidth,artHeight} from './raisedBoard';

export const honeyPassMargin = {columns:2.2, top:80, side:260, bottom:72};

// 蜜蔵の屋根を残したまま、原画からはみ出す箱庭の四隅を樹冠でつなぐ。
export async function honeyPassArtwork(url:string) {
  const [art, canopy] = await Promise.all([url,canopyUrl].map(async src => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  }));
  const {side,top,bottom} = honeyPassMargin;
  const canvas = document.createElement('canvas');
  canvas.width = artWidth + 2*side;
  canvas.height = artHeight + top + bottom;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(side,top);
  ctx.drawImage(art,0,0,artWidth,artHeight);
  ctx.globalCompositeOperation = 'destination-out';
  for (const edge of [
    ctx.createLinearGradient(0,0,0,12), ctx.createLinearGradient(0,artHeight,0,artHeight-20),
    ctx.createLinearGradient(0,0,20,0), ctx.createLinearGradient(artWidth,0,artWidth-20,0),
  ]) {
    edge.addColorStop(0,'black');
    edge.addColorStop(1,'transparent');
    ctx.fillStyle = edge;
    ctx.fillRect(0,0,artWidth,artHeight);
  }
  ctx.globalCompositeOperation = 'destination-over';
  ctx.drawImage(canopy,830,-218,580,386);
  ctx.drawImage(canopy,-300,380,580,386);
  ctx.drawImage(canopy,1430,150,580,386);
  ctx.drawImage(canopy,350,730,580,386);
  return canvas;
}
