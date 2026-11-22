from pathlib import Path
import json,subprocess
import cv2,numpy as np,imageio_ffmpeg
from PIL import Image
root=Path('assets/video/characters/lilia/battle/walk');runtime=root/'runtime';runtime.mkdir(exist_ok=True)
reports=[]
for direction in ['up','down','left','right']:
 d=root/direction;job=json.loads((d/'job.json').read_text(encoding='utf-8-sig'))
 if job['status']!='succeeded':print(direction,'not ready');continue
 raw=d/job['outputs'][0]['filename'];capture=cv2.VideoCapture(str(raw));fps=capture.get(cv2.CAP_PROP_FPS);frames=[];boxes=[]
 while True:
  ok,bgr=capture.read()
  if not ok:break
  rgb=cv2.cvtColor(bgr,cv2.COLOR_BGR2RGB);f=rgb.astype(float);r,g,b=f[:,:,0],f[:,:,1],f[:,:,2]
  dominance=g-np.maximum(r,b)
  if direction in ['up','right']:
   # Only remove near-black pixels connected to the canvas border, preserving enclosed dark armor.
   dark=(np.max(f,axis=2)<32).astype('uint8');count,regions=cv2.connectedComponents(dark)
   border=np.unique(np.concatenate([regions[0],regions[-1],regions[:,0],regions[:,-1]]));border=border[border!=0]
   background=np.isin(regions,border);alpha=np.where(background,0,255).astype(float)
   edgeBand=cv2.dilate(background.astype('uint8'),np.ones((3,3),np.uint8))>0
   alpha=np.where(edgeBand,np.minimum(alpha,np.clip((np.max(f,axis=2)-14)/30,0,1)*255),alpha)
  else:
   key=np.clip((dominance-15)/55,0,1)*np.clip((g-40)/55,0,1);alpha=(1-key)*255
  # Suppress encoding specks without eroding hair or sword edges.
  mask=(alpha>100).astype('uint8');n,labels,stats,centers=cv2.connectedComponentsWithStats(mask)
  keep=np.zeros_like(mask)
  for k in range(1,n):
   if stats[k,cv2.CC_STAT_AREA]>20:keep[labels==k]=1
  alpha*=cv2.dilate(keep,np.ones((3,3),np.uint8));ys,xs=np.where(alpha>128)
  if len(xs)<100:raise RuntimeError(direction+' empty foreground')
  edge=alpha<250;f[:,:,1]=np.where(edge,np.minimum(g,np.maximum(r,b)),g)
  frames.append(np.dstack([f.clip(0,255).astype('uint8'),alpha.clip(0,255).astype('uint8')]));boxes.append([xs.min(),ys.min(),xs.max(),ys.max()])
 capture.release();boxes=np.array(boxes);reference=[np.array(Image.open(d/f'frame-{i}.png').convert('RGBA')) for i in range(4)]
 refBoxes=[]
 for a in reference:
  ys,xs=np.where(a[:,:,3]>128);refBoxes.append([xs.min(),ys.min(),xs.max(),ys.max()])
 ref=np.median(refBoxes,axis=0);med=np.median(boxes,axis=0);scale=(ref[3]-ref[1])/(med[3]-med[1]);targetX=(ref[0]+ref[2])/2
 normalized=[]
 for a,box in zip(frames,boxes):
  # Remove AI translation only; preserve proportions with one scale for the clip.
  dx=targetX-(box[0]+box[2])/2*scale;dy=460-box[3]*scale
  normalized.append(cv2.warpAffine(a,np.float32([[scale,0,dx],[0,scale,dy]]),(768,512),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT))
 # Pick an interior complete cycle with the closest visual seam, never ping-pong.
 small=[cv2.resize(a,(96,64)).astype(float)/255 for a in normalized];best=None
 for length in range(round(fps*.65),round(fps*1.4)+1):
  for start in range(round(fps),len(small)-length-round(fps)):
   end=start+length
   score=float(np.mean((small[start]-small[end])**2))
   motion=float(np.mean((small[start]-small[start+length//2])**2))
   if motion<.0002:continue
   value=score+.00003*abs(length/fps-.88)
   if best is None or value<best[0]:best=(value,start,length,score,motion)
 if best is None:raise RuntimeError(direction+' no moving loop found')
 _,start,length,seam,motion=best;loop=normalized[start:start+length];out=d/'keyed';out.mkdir(exist_ok=True)
 for i,a in enumerate(loop):Image.fromarray(a).save(out/f'{i:03}.png')
 ff=imageio_ffmpeg.get_ffmpeg_exe();subprocess.run([ff,'-v','error','-y','-framerate',str(fps),'-i',str(out/'%03d.png'),'-frames:v',str(length),'-c:v','libvpx-vp9','-pix_fmt','yuva420p','-auto-alt-ref','0','-b:v','0','-crf','18','-an',str(runtime/f'walk_{direction}.webm')],check=True)
 contact=Image.new('RGB',(768,512),(43,55,73))
 for i in range(4):
  im=Image.fromarray(loop[i*length//4]).resize((384,256));contact.paste(im,(i%2*384,i//2*256),im)
 contact.save(d/'review.png')
 reports.append({'direction':direction,'jobId':job['job_id'],'rawFrames':len(frames),'fps':fps,'loopStart':start/fps,'loopDuration':length/fps,'frames':length,'seamMSE':seam,'halfCycleMotionMSE':motion,'scale':scale,'rawPositionRange':(boxes.max(axis=0)-boxes.min(axis=0)).tolist(),'runtimeAnchor':[384,460],'alphaMethod':'green chroma key and edge despill','translationStabilized':True,'visualAdoption':'pending review'})
(root/'processing.json').write_text(json.dumps(reports,indent=2));print(json.dumps(reports,indent=2))

