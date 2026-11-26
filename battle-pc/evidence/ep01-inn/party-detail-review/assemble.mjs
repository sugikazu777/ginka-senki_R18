import fs from 'node:fs';
import {chromium} from '@playwright/test';
const poses=JSON.parse(fs.readFileSync('poses.json','utf8'));
const guides=JSON.parse(fs.readFileSync('guides.json','utf8'));
const browser=await chromium.launch({channel:'chrome'});
const uri=filename=>'data:image/png;base64,'+fs.readFileSync(filename).toString('base64');
fs.mkdirSync('frames',{recursive:true});
try{
 const page=await browser.newPage();
 for(const row of poses){
  const {key,box}=row,dest='frames/'+key+'.png';
  if(key==='lilia-armored-0'){
   fs.copyFileSync('../lilia-detail-trial/neutral-original-eyeshape.png',dest);
   continue;
  }
  const png=await page.evaluate(async({base,guide,box})=>{
   async function image(src){const i=new Image();i.src=src;await i.decode();return i}
   function context(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d',{willReadFrequently:true})}
   const [ox,oy,x1,y1]=box,w=(x1-ox)*2,h=(y1-oy)*2;
   const original=context(1024,1024);original.drawImage(await image(base),0,0);
   const target=original.getImageData(ox*2,oy*2,w,h);
   const ref=context(w,h),source=await image(guide);ref.imageSmoothingQuality='high';ref.drawImage(source,0,0,w,h);
   const rgba=ref.getImageData(0,0,w,h).data;
   // Register each generated guide against the adopted pixels before adding fine detail.
   let best=Infinity,offsetX=0,offsetY=0;
   for(let dy=-16;dy<=16;dy+=2)for(let dx=-16;dx<=16;dx+=2){
    let error=0,count=0;
    for(let y=28;y<h*.78;y+=4)for(let x=44;x<w-44;x+=4){
     const i=(y*w+x)*4,j=((y+dy)*w+x+dx)*4;
     if(target.data[i+3]<230)continue;
     error+=rgba[j+3]<150?90:Math.abs(target.data[i+1]-rgba[j+1]);count++;
    }
    if(count&&error/count<best){best=error/count;offsetX=dx;offsetY=dy}
   }
   const smooth=context(w,h);smooth.filter='blur(1.3px)';smooth.drawImage(ref.canvas,0,0);
   const low=smooth.getImageData(0,0,w,h).data;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4,sx=x+offsetX,sy=y+offsetY,j=(sy*w+sx)*4;
    if(sx<0||sx>=w||sy<0||sy>=h||target.data[i+3]<245||rgba[j+3]<245)continue;
    const fade=Math.max(0,Math.min(1,(1-Math.hypot((x-w/2)/(w*.48),(y-h*.48)/(h*.5)))*4));
    for(let c=0;c<3;c++)target.data[i+c]+=fade*Math.max(-10,Math.min(10,rgba[j+c]-low[j+c]));
   }
   original.putImageData(target,ox*2,oy*2);return original.canvas.toDataURL();
  },{base:uri('references/'+key+'-2x.png'),guide:uri(guides[key]),box});
  fs.writeFileSync(dest,Buffer.from(png.split(',')[1],'base64'));
 }
}finally{await browser.close()}
