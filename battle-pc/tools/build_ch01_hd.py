"""Assemble native-resolution generated portraits with an invariant body per costume.
No enlargement or sharpening. Generated expression faces are registered to their base.
"""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np,cv2,json,hashlib
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'assets/images/collections/chapter-finale/portraits-hd'
RECORDS=json.loads((OUT/'generation.json').read_text(encoding='utf-8'))
EYES={'lilia':(388,185),'fiona':(345,180),'mina':(360,175),'serena':(383,197),'elis':(356,175),'celia':(357,171)}
FACE={'lilia':(390,210,105,93),'fiona':(345,209,112,98),'mina':(367,208,107,96),'serena':(383,220,110,100),'elis':(358,205,108,98),'celia':(358,202,108,102)}
def split(record):
 im=np.array(Image.open(OUT/record['source']).convert('RGBA'));h,w=im.shape[:2]
 assert (w,h)==(1536,1024),(record['source'],w,h)
 return [im[:,:w//2].copy(),im[:,w//2:].copy()]
raw={}
for r in RECORDS:
 for slot,img in zip(r['slots'],split(r)):raw[(r['id'],slot)]=img

def register(base,target,actor):
 # Use unchanged hair/ornaments, not the expression, to align the new face.
 mask=np.zeros(base.shape[:2],np.uint8);mask[:350]=255
 x,y,rx,ry=FACE[actor];cv2.ellipse(mask,(x,y),(rx+12,ry+12),0,0,360,0,-1)
 mask[base[:,:,3]<200]=0
 sift=cv2.SIFT_create();g=lambda im:cv2.cvtColor(im[:,:,:3],cv2.COLOR_RGB2GRAY)
 ka,da=sift.detectAndCompute(g(base),mask);kb,db=sift.detectAndCompute(g(target),None)
 matches=cv2.BFMatcher().knnMatch(db,da,k=2);good=[m for m,n in matches if m.distance<.72*n.distance]
 assert len(good)>=8,(actor,len(good))
 src=np.float32([kb[m.queryIdx].pt for m in good]);dst=np.float32([ka[m.trainIdx].pt for m in good])
 affine,inliers=cv2.estimateAffinePartial2D(src,dst,method=cv2.RANSAC,ransacReprojThreshold=2)
 assert affine is not None
 scale=float(np.hypot(affine[0,0],affine[0,1]));assert .94<scale<1.06,(actor,scale)
 warped=cv2.warpAffine(target,affine,(base.shape[1],base.shape[0]),flags=cv2.INTER_LANCZOS4)
 return warped,{'matches':len(good),'inliers':int(inliers.sum()),'scale':scale,'transform':affine.tolist()}

manifest=[]
for actor in EYES:
 for slot in range(6):
  base_slot=0 if actor!='elis' or slot<3 else 3
  base=raw[(actor,base_slot)].copy();target=raw[(actor,slot)]
  alignment=None;result=base.copy()
  if slot!=base_slot:
   warped,alignment=register(base,target,actor)
   x,y,rx,ry=FACE[actor];mask=np.zeros(base.shape[:2],np.float32);cv2.ellipse(mask,(x,y),(rx,ry),0,0,360,1,-1)
   mask=cv2.GaussianBlur(mask,(25,25),4);mask[mask<.001]=0;mask=mask[:,:,None]
   result[:,:,:3]=np.rint(base[:,:,:3]*(1-mask)+warped[:,:,:3]*mask).astype('uint8')
   assert np.array_equal(result[:,:,:3][mask[:,:,0]==0],base[:,:,:3][mask[:,:,0]==0])
  # Alpha-only cleanup of model backdrop residue, preserving opaque fabric colors.
  alpha=result[:,:,3].astype(float);result[:,:,3]=np.clip((alpha-180)*255/73,0,255).astype('uint8')
  eye_x,eye_y=EYES[actor];dx=512-eye_x;dy=228-eye_y
  canvas=Image.new('RGBA',(1024,1152));canvas.alpha_composite(Image.fromarray(result),(dx,dy))
  # Crop ends below dialogue panel; do not cut off hair or shoulders horizontally.
  name=f'{actor}-{slot}.png';canvas.save(OUT/name)
  bbox=canvas.getbbox();assert bbox[0]>0 and bbox[2]<1024 and bbox[1]>0
  manifest.append({'id':f'{actor}-{slot}','file':name,'nativePanel':[768,1024],'outputCanvas':[1024,1152],'enlargement':False,'baseSlot':base_slot,'eyeAnchor':[512,228],'opaqueBounds':bbox,'alignment':alignment,'sha256':hashlib.sha256((OUT/name).read_bytes()).hexdigest()})
(OUT/'manifest.json').write_text(json.dumps({'method':'builtin imagegen pairs; SIFT face registration; invariant base body; native pixel padding, no enlargement','canonical':'docs/s01-reference/characters/','assets':manifest},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
# Contact sheet is QA only, no enlargement; all 36 faces and expression labels.
sheet=Image.new('RGB',(1200,6*235),(22,34,49));draw=ImageDraw.Draw(sheet)
for row,actor in enumerate(EYES):
 for slot in range(6):
  im=Image.open(OUT/f'{actor}-{slot}.png');crop=im.crop((382,120,642,355));crop.thumbnail((190,200),Image.Resampling.LANCZOS)
  sheet.paste(crop,(slot*200+5,row*235+25),crop);draw.text((slot*200+6,row*235+5),f'{actor} {slot}',fill=(235,220,185))
sheet.save(ROOT/'evidence/ch01-adv-hd-v2/faces.jpg',quality=96)
print('36 native portraits assembled; identical body outside face masks; transparent margins verified')
