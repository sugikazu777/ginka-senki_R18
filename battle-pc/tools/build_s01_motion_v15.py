"""Dedicated left-facing art: crop/register only, never mirror any pixels."""
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
import cv2
import json, hashlib, shutil

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'assets/images/collections/tactical-battle/motion-v15'
QA=ROOT/'evidence/s01-motion-v15'
SOURCE=Path(r'C:\Users\kazun\.codex\generated_images\01a1e404-8aad-77d1-add2-a2fbcc9f5a52')
sources=json.loads((OUT/'generation.json').read_text())['sources']

OUT.mkdir(exist_ok=True);QA.mkdir(exist_ok=True)
manifest={'version':15,'cellSize':[384,256],'anchor':[.5,230/256],'mirrored':False,'assets':[]}
contact=Image.new('RGB',(1536,256*len(sources)),'#50684f')
for row,(name,fileid) in enumerate(sources.items()):
 src=OUT/f'{name}-source.png'
 if not src.exists():shutil.copy2(fileid,src)
 im=Image.open(src).convert('RGBA');cw=im.width/4;ch=im.height/3
 frames=[];records=[]
 for i in range(12):
  # Recover weapons extending into gutters. Keep the connected figure nearest
  # the cell center, excluding fragments from neighboring poses.
  box=(round(i%4*cw)-48,round(i//4*ch)-30,round((i%4+1)*cw)+48,round((i//4+1)*ch)+30)
  frame=im.crop(box);alpha=np.array(frame.getchannel('A'))
  alpha=np.clip((alpha.astype(float)-180)*255/60,0,255).astype('uint8')
  _,labels,stats,_=cv2.connectedComponentsWithStats((alpha>0).astype('uint8'),8)
  component=1+np.argmax(stats[1:,cv2.CC_STAT_AREA]);alpha=np.where(labels==component,alpha,0).astype('uint8')
  frame.putalpha(Image.fromarray(alpha));frames.append(frame);records.append({'frame':i,'sourceRectXYXY':box})
 scale=188/float(np.median([f.getbbox()[3]-f.getbbox()[1] for f in frames[:8]]))
 atlas=Image.new('RGBA',(1536,768));cells=[]
 for i,f in enumerate(frames):
  b=f.getbbox();alpha=np.array(f.getchannel('A'));ys,xs=np.where((alpha>200)&(np.indices(alpha.shape)[0]>b[3]-45))
  footx=float(np.median(xs));dx=round(192-footx*scale);dy=round(230-b[3]*scale)
  scaled=f.resize((round(f.width*scale),round(f.height*scale)),Image.Resampling.LANCZOS)
  cell=Image.new('RGBA',(384,256));cell.alpha_composite(scaled,(dx,dy))
  bbox=cell.getbbox();assert bbox[0]>1 and bbox[1]>1 and bbox[2]<383 and bbox[3]<255,(name,i,bbox)
  atlas.alpha_composite(cell,(i%4*384,i//4*256));cells.append(cell)
  records[i].update(foot=[footx,b[3]],offset=[dx,dy])
 atlas.save(OUT/f'{name}.webp',lossless=True,method=6)
 ref=ROOT.parent/'docs/s01-reference/characters'/f'{name.split("-")[0]}.png'
 manifest['assets'].append({'id':name,'sourceSha256':hashlib.sha256(src.read_bytes()).hexdigest(),'referenceSha256':hashlib.sha256(ref.read_bytes()).hexdigest(),'scale':scale,'alphaCutoff':180,'frames':records})
 for col,i in enumerate([0,4,9,10]):contact.paste(cells[i],(col*384,row*256),cells[i])
 ImageDraw.Draw(contact).text((8,row*256+8),name,fill='white')
 preview=[]
 for i in [0,1,2,3]*2+[4,5,6,7]*2+[8,9,10,11]*2:
  bg=Image.new('RGB',(384,256),'#50684f');bg.paste(cells[i],(0,0),cells[i]);preview.append(bg)
 preview[0].save(QA/f'{name}.gif',save_all=True,append_images=preview[1:],duration=150,loop=0)
contact.save(QA/'contact-sheet.png')
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
print('Built 12 v15 atlases / 144 poses; no mirroring.')
