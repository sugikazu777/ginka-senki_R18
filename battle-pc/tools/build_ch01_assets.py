"""Reproducible atlas extraction; generated alpha, not RGB keying, defines cutouts."""
from pathlib import Path
from PIL import Image
import numpy as np
import cv2
import json,hashlib,shutil
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'assets/images/collections/chapter-finale/dialogue';OUT.mkdir(exist_ok=True)
SRC=Path.home()/'.codex/generated_images/01a1e404-8aad-77d1-add2-a2fbcc9f5a52'
images={
 'dining':'8af6bf8e-ffbb-4308-81ae-556a75b7822e',
 'courtyard':'05c9a5a6-c536-49d4-b5a4-481e5f25b378',
 'street':'04a75efb-62a0-4e45-aa9e-f2d463e4f51f',
 'field':'2312f1d9-8f1c-4581-9d5a-71210847d72a',
 'lilia':'46289f65-ba14-43b1-afb2-b6e716a40ef0',
 'fiona':'6efaad92-fbf9-47b4-aaeb-be8568a20d78',
 'mina':'cefac99e-4bec-40cf-8aab-25f9c1fab661',
 'serena':'de70a3ba-8944-4ba2-81ce-bf761d9b1947',
 'elis':'24b38a38-a392-4eba-ba32-cd0f565bd0fb',
 'celia':'e0e90274-0d7e-4001-b3d8-631abc58febd'}
manifest=[]
for name,id in images.items():
 source=SRC/f'exec-{id}.png';im=Image.open(source).convert('RGBA')
 originals=OUT/'sources';originals.mkdir(exist_ok=True);shutil.copy2(source,originals/f'{name}.png')
 outputs=[]
 if name in ['dining','courtyard','street','field']:
  dest=f'bg-{name}.webp';im.convert('RGB').save(OUT/dest,quality=93);outputs.append(dest)
 else:
  # Remove faint generated background residue using alpha only; opaque costume colors survive.
  a=np.array(im);alpha=a[:,:,3].astype(float);a[:,:,3]=np.clip((alpha-180)*255/73,0,255).astype('uint8');im=Image.fromarray(a)
  w,h=im.size
  boxes=[]
  for i in range(6):
   cell=im.crop((round(i%3*w/3),round(i//3*h/2),round((i%3+1)*w/3),round((i//3+1)*h/2)))
   mask=(np.array(cell)[:,:,3]>32).astype('uint8')
   count,labels,stats,_=cv2.connectedComponentsWithStats(mask)
   largest=1+np.argmax(stats[1:,cv2.CC_STAT_AREA]);x,y,bw,bh,_=stats[largest];box=(int(x),int(y),int(x+bw),int(y+bh))
   if not box:raise ValueError(name)
   boxes.append((cell,box))
  # Preserve common framing across expressions, don't resize each face independently.
  top=min(b[1] for _,b in boxes);bottom=max(b[3] for _,b in boxes)
  bottom=round(top+(bottom-top)*(.69 if name in ['lilia','fiona','celia'] else .85))
  common_width=max(b[2]-b[0] for _,b in boxes)+16
  for i,(cell,box) in enumerate(boxes):
   center=(box[0]+box[2])/2;left=round(center-common_width/2)
   cell=cell.crop((left,top,left+common_width,bottom));scale=890/cell.height
   cell=cell.resize((round(cell.width*scale),round(cell.height*scale)),Image.Resampling.LANCZOS)
   canvas=Image.new('RGBA',(600,900));canvas.alpha_composite(cell,((600-cell.width)//2,10))
   dest=f'{name}-{i}.png';canvas.save(OUT/dest);outputs.append(dest)
 manifest.append({'id':name,'source':f'sources/{name}.png','sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'canonical':f'docs/s01-reference/characters/{name}.png' if len(outputs)==6 else 'battle-pc/assets/images/collections/bridge-battle/s01-farm-v1.png','outputs':outputs,'method':'builtin imagegen; alpha-only cleanup and 3x2 extraction' if len(outputs)==6 else 'builtin imagegen; WebP quality93'})
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Created',sum(len(m['outputs']) for m in manifest),'runtime images')
