import {Texture} from 'pixi.js';
import motion from '../../assets/images/collections/tactical-battle/motion-v15/manifest.json';
const sources=import.meta.glob('../../assets/images/collections/tactical-battle/motion-v15/*-source.png',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const load=(url:string)=>new Promise<HTMLImageElement>((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=url});
/** Reconstruct native-source detail at load time; retain the registered atlas silhouette. */
export async function detailedAtlas(id:string,lowUrl:string):Promise<Texture>{
 const sourceId=id;
 const folder='images/collections/tactical-battle/motion-v15';
 const record=motion.assets.find(a=>a.id===sourceId);
 if(!record)throw new Error(`Missing motion atlas: ${id}`);
 const [source,mask]=await Promise.all([load(sources[`../../assets/${folder}/${sourceId}-source.png`]),load(lowUrl)]);
 const canvas=document.createElement('canvas');canvas.width=3072;canvas.height=1536;
 const ctx=canvas.getContext('2d')!;ctx.imageSmoothingQuality='high';
 const silhouette=document.createElement('canvas');silhouette.width=768;silhouette.height=512;const maskCtx=silhouette.getContext('2d',{willReadFrequently:true})!;
 const cell=document.createElement('canvas');cell.width=768;cell.height=512;const c=cell.getContext('2d',{willReadFrequently:true})!;c.imageSmoothingQuality='high';
 for(const frame of record.frames){
  const box=frame.sourceRectXYXY;
  const [x,y,r,b]=box, [dx,dy]=frame.offset,i=frame.frame;
  c.clearRect(0,0,768,512);c.globalCompositeOperation='source-over';
  c.drawImage(source,x,y,r-x,b-y,dx*2,dy*2,(r-x)*record.scale*2,(b-y)*record.scale*2);
  // Use the registered silhouette once: multiplying it by source alpha made hair/armor translucent.
  maskCtx.clearRect(0,0,768,512);maskCtx.drawImage(mask,i%4*384,Math.floor(i/4)*256,384,256,0,0,768,512);
  const pixels=c.getImageData(0,0,768,512),original=new Uint8ClampedArray(pixels.data),edge=maskCtx.getImageData(0,0,768,512).data;
  for(let y=0;y<512;y++)for(let x=0;x<768;x++){
   const k=(y*768+x)*4,alpha=edge[k+3]/255;
   const coverage=Math.max(0,Math.min(1,(alpha-.035)/.90));
   pixels.data[k+3]=original[k+3]>8?Math.round(255*coverage*coverage*(3-2*coverage)):0;
   if(pixels.data[k+3]===0)continue;
   // Restrained local contrast on opaque material only; never sharpen against transparent black.
   const neighbors=x>2&&x<765&&y>2&&y<509?[k-8,k+8,k-768*8,k+768*8]:[];
   const solid=neighbors.length===4&&neighbors.every(n=>edge[n+3]>220&&original[n+3]>150);
   // A narrow dark rim inside the silhouette separates the miniature from bright terrain.
   const rim=x>3&&x<764&&y>3&&y<508&&[k-12,k+12,k-768*12,k+768*12].some(n=>edge[n+3]<75);
   for(let channel=0;channel<3;channel++){
    const value=original[k+channel],average=solid?neighbors.reduce((sum,n)=>sum+original[n+channel],0)/4:value;
    const detail=Math.max(-18,Math.min(18,(value-average)*.85));
    pixels.data[k+channel]=Math.max(0,Math.min(255,((value+detail-128)*1.075+128)*(rim?.68:1)));
   }
  }
  c.putImageData(pixels,0,0);
  ctx.drawImage(cell,i%4*768,Math.floor(i/4)*512);
 }
 return Texture.from(canvas);
}
