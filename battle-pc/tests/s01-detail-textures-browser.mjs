import {chromium} from '@playwright/test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const browser=await chromium.launch();const page=await browser.newPage({viewport:{width:1600,height:1000}});
try{
 await page.goto('http://127.0.0.1:4191/');
 const results=await page.evaluate(async()=>{
  const {detailedAtlas}=await import('/src/s01/detailTextures.ts');
  const rows=[];
  for(const id of ['lilia','fiona','mina','serena','elis','celia'].flatMap(id=>[id,`${id}-left`])){
   const folder='s01-motion-v15',name=id;
   const tex=await detailedAtlas(id,`/assets/${folder}/${name}.webp`),canvas=tex.source.resource;
   const ctx=canvas.getContext('2d');let occupied=0,edgePixels=0;
   for(let f=0;f<12;f++){
    const data=ctx.getImageData(f%4*768,Math.floor(f/4)*512,768,512).data;let count=0;
    for(let y=0;y<512;y++)for(let x=0;x<768;x++)if(data[(y*768+x)*4+3]>20){count++;if(x===0||x===767||y===0||y===511)edgePixels++}
    if(count>1000)occupied++;
   }
   rows.push({id,width:tex.width,height:tex.height,occupied,edgePixels});tex.destroy(true);
  }
  return rows;
 });
 for(const row of results){assert.equal(row.width,3072);assert.equal(row.height,1536);assert.equal(row.occupied,12);assert.equal(row.edgePixels,0)}
 fs.writeFileSync('evidence/s01-motion-v15/atlas-results.json',JSON.stringify(results,null,2));
}finally{await browser.close()}
