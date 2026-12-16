// The bridge sits upstream of the centre line of the crossing. Register the
// deck in master pixels, easing the displacement to zero along the banks.
export async function bridgeArtwork(url:string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image,0,0);
  const scale = canvas.width/1672;
  const radius = Math.round(123*scale);
  const left = Math.round(775*scale)-radius, top = Math.round(453*scale)-radius;
  const size = 2*radius;
  const source = ctx.getImageData(left,top,size,size);
  const patch = ctx.createImageData(size,size);
  patch.data.set(source.data);
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const distance = Math.hypot(x-radius,y-radius)/scale;
    if (distance >= 113) continue;
    const t = Math.min(1,(113-distance)/38);
    const weight = t*t*(3-2*t);
    const sx = x-9*scale*weight, sy = y-6*scale*weight;
    const ix = Math.floor(sx), iy = Math.floor(sy);
    const fx = sx-ix, fy = sy-iy;
    const offset = (iy*size+ix)*4;
    for (let c=0;c<3;c++) {
      const k = offset+c, row = size*4, pixels = source.data;
      patch.data[(y*size+x)*4+c] =
        (1-fy)*((1-fx)*pixels[k]+fx*pixels[k+4])+
        fy*((1-fx)*pixels[k+row]+fx*pixels[k+row+4]);
    }
  }
  ctx.putImageData(patch,left,top);
  return canvas;
}
