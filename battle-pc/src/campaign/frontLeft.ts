// The older left-facing set has a longer body relative to the head than v15.
// Bind the head to the neck in each pose, keeping the boots registered at y=230.
// Measurements are in 384 x 256 cell coordinates, from rest through recovery.
type Rig = { scale: number; neck: [number, number][] };
const rigs: Record<string, Rig> = {
  lilia:  { scale: 1.10, neck: [[216,82],[213,87],[216,94],[207,88]] },
  mina:   { scale: 1.07, neck: [[225,82],[229,84],[233,82],[229,83]] },
  elis:   { scale: 1.15, neck: [[180,82],[183,84],[212,84],[175,85]] },
  fiona:  { scale: 1.08, neck: [[223,80],[231,80],[228,87],[221,80]] },
  rosa:   { scale: 1.21, neck: [[241,88],[233,89],[238,92],[224,85]] },
  serena: { scale: 1.12, neck: [[205,82],[213,83],[223,84],[205,84]] },
};

const strips = new Map<string,string>();
export function frontLeftStrip(id: string, sheet: HTMLImageElement, waiting = false) {
  const rig = rigs[id];
  if (!rig) return sheet.src;
  // Mina turns her back to draw. Her forward stride faces the target at rest.
  const stride = waiting && id === 'mina';
  const key = sheet.src + (stride ? ':ready' : '');
  const cached = strips.get(key);
  if (cached) return cached;
  const strip = document.createElement('canvas');
  strip.width = 1536;
  strip.height = 256;
  const ctx = strip.getContext('2d',{willReadFrequently:true})!;
  // Draw on a fine grid so the transition to the shoulders is continuous.
  // The influence falls off before the sword, staff and outside of the cape.
  rig.neck.forEach(([x,y], i) => {
    const ox = 384*i;
    const ready = stride && i === 0;
    if (ready) x = 211;
    const raised = i === 1 && (id === 'rosa' || id === 'lilia');
    const top = 40;
    const settle = (rig.scale-1)*(y-top);
    const neck = y+settle;
    const bodyY = (230-neck)/(230-y);
    const rowY = ready ? 0 : 512;
    ctx.drawImage(sheet,ox,rowY,384,256,ox,0,384,256);
    const source = ctx.getImageData(ox,0,384,256);
    ctx.clearRect(ox,0,384,256);
    ctx.drawImage(sheet,ox,rowY,384,256,ox,230*(1-bodyY),384,256*bodyY);
    // Keep the entire raised sword on the same rigid transform as the hand.
    const radius = raised ? 91 : 44;
    const src = ctx.getImageData(ox+x-radius,0,radius*2,Math.ceil(neck)+8);
    const dest = ctx.createImageData(src.width,src.height);
    const smooth = (t:number) => t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t);
    for(let v=0;v<src.height;v++) for(let u=0;u<src.width;u++) {
      const dx=u-radius, dy=v-neck;
      const crown = raised ? 1 : smooth((v-10)/25);
      const weight=smooth((radius-Math.abs(dx))/18)*crown*smooth((7-dy)/12);
      const sx=u+dx*(1/rig.scale-1)*weight;
      const sy=230+(v-230)/bodyY + dy*(1/rig.scale-1/bodyY)*weight;
      const p=4*(v*src.width+u);
      const ix=Math.floor(sx), iy=Math.floor(sy);
      const fx=sx-ix, fy=sy-iy, row=4*source.width, q=iy*row+(x-radius+ix)*4;
      if(!weight || iy<0) {
        for(let c=0;c<4;c++) dest.data[p+c]=src.data[p+c];
        continue;
      }
      const a=source.data;
      for(let c=0;c<4;c++) dest.data[p+c]=
        (a[q+c]*(1-fx)+a[q+c+4]*fx)*(1-fy)+(a[q+c+row]*(1-fx)+a[q+c+row+4]*fx)*fy;
    }
    ctx.putImageData(dest,ox+x-radius,0);
  });
  // Match the local contrast and dark silhouette of the detailed v15 idle.
  const pixels = ctx.getImageData(0,0,strip.width,strip.height);
  const data = pixels.data, raw = data.slice(), strideY = strip.width*4;
  for(let p=strideY; p<data.length-strideY; p+=4) {
    if(!raw[p+3]) continue;
    const edge = Math.min(raw[p-1],raw[p+7],raw[p-strideY+3],raw[p+strideY+3])<80;
    for(let c=p;c<p+3;c++) {
      const mean=(raw[c-4]+raw[c+4]+raw[c-strideY]+raw[c+strideY])/4;
      const detail=edge?0:Math.min(24,Math.max(-24,1.15*(raw[c]-mean)));
      data[c]=((raw[c]-128)*1.13+122+detail)*(edge ? .78 : 1);
    }
  }
  ctx.putImageData(pixels,0,0);
  const url=strip.toDataURL();
  strips.set(key,url);
  return url;
}
