"""Reproducible atlas slicing; shared scale per character, feet registered per pose."""
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
import cv2
import json, hashlib, shutil

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'assets/images/collections/tactical-battle/motion-v1'
EVIDENCE=ROOT/'evidence/s01-motion-v1'
SOURCE=Path(r'C:\Users\kazun\.codex\generated_images\01a1e404-8aad-77d1-add2-a2fbcc9f5a52')
ids={'lilia':'f44fbd97-97a9-4f14-981d-8312f5542368','fiona':'cb067f6d-4d2f-46d0-b584-4caf0f940441','mina':'b61b1252-46bd-44b6-a994-55fac05802f3','serena':'c2d3a185-df2c-4a6a-acc8-a0bd9bce297c','elis':'c84614de-5cf8-416c-9991-6745a5dcd6ad','celia':'ac488223-3816-4425-84ba-3ef788809001'}
manifest={'cellSize':[384,256],'anchor':[.5,.8984375],'rows':['walk-front','walk-back','attack'],'assets':[]}
contact=Image.new('RGB',(2304,1536),'#50684f')
for n,(name,fileid) in enumerate(ids.items()):
 source=OUT/f'{name}-source.png'
 if not source.exists(): shutil.copy2(SOURCE/f'exec-{fileid}.png',source)
 im=Image.open(source).convert('RGBA');frames=[];boxes=[];source_boxes=[]
 for i in range(12):
  # Mina's raised bow extends above the nominal attack row. Recover its tip
  # from the gutter, then remove disconnected fragments from adjacent poses.
  pad=24 if name=='mina' else 0
  box=(i%4*362,i//4*362-pad,(i%4+1)*362,(i//4+1)*362+pad)
  frame=im.crop(box)
  frame.putalpha(frame.getchannel('A').point(lambda a:0 if a<=180 else min(255,round((a-180)*255/60))))
  if name=='mina':
   alpha=np.array(frame.getchannel('A'))
   count,labels,stats,_=cv2.connectedComponentsWithStats((alpha>0).astype('uint8'),8)
   largest=1+np.argmax(stats[1:,cv2.CC_STAT_AREA])
   frame.putalpha(Image.fromarray(np.where(labels==largest,alpha,0).astype('uint8')))
  source_boxes.append(box)
  frames.append(frame);boxes.append(frame.getbbox())
 scale=188/float(np.median([b[3]-b[1] for b in boxes[:8]]))
 atlas=Image.new('RGBA',(1536,768));records=[]
 for i,frame in enumerate(frames):
  b=boxes[i];a=np.array(frame.getchannel('A'));ys,xs=np.where((a>200)&(np.indices(a.shape)[0]>b[3]-45))
  footx=float(np.median(xs));bottom=b[3]
  scaled=frame.resize((round(frame.width*scale),round(frame.height*scale)),Image.Resampling.LANCZOS)
  dx=round(192-footx*scale);dy=round(230-bottom*scale)
  cell=Image.new('RGBA',(384,256));cell.alpha_composite(scaled,(dx,dy))
  atlas.alpha_composite(cell,(i%4*384,i//4*256))
  records.append({'frame':i,'sourceRect':source_boxes[i],'foot':[footx,bottom],'offset':[dx,dy]})
  if i in [0,2,4,6,8,10]:
   col=[0,2,4,6,8,10].index(i);contact.paste(cell,(col*384,n*256),cell)
 atlas.save(OUT/f'{name}.webp',lossless=True,method=6)
 manifest['assets'].append({'id':name,'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'scale':scale,'frames':records,'output':f'{name}.webp','alphaCutoff':180})
 draw=ImageDraw.Draw(contact);draw.text((8,n*256+8),name,fill='white')
 # Animated evidence uses exactly the game cells and row sequence.
 previews=[]
 for i in [0,1,2,3]*2+[4,5,6,7]*2+[8,9,10,11]*2:
  cell=atlas.crop((i%4*384,i//4*256,(i%4+1)*384,(i//4+1)*256))
  bg=Image.new('RGB',(384,256),'#50684f');bg.paste(cell,(0,0),cell);previews.append(bg)
 previews[0].save(EVIDENCE/f'{name}.gif',save_all=True,append_images=previews[1:],duration=150,loop=0)
contact.save(EVIDENCE/'contact-sheet.png')
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
print('Built six atlases, 72 registered poses and six animated previews')
