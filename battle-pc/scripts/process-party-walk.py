import os
from pathlib import Path
import json,subprocess
import cv2,numpy as np,imageio_ffmpeg
from PIL import Image
root=Path(os.environ.get('PARTY_WALK_ROOT','assets/video/characters/party/battle/walk'));runtime=root/'runtime';runtime.mkdir(exist_ok=True)
tasks=json.loads((root/'tasks.json').read_text())
reports=[]
for task in tasks:
 character=task['character'];direction=task['direction'];d=root/character/direction
 if (d/'processing.json').exists() or not (d/'0.mp4').exists():continue
 job=json.loads((d/'job.json').read_text(encoding='utf-8-sig'))
 if job['status']!='succeeded':print(direction,'not ready');continue
 raw=d/job['outputs'][0]['filename'];capture=cv2.VideoCapture(str(raw));fps=capture.get(cv2.CAP_PROP_FPS);frames=[];boxes=[]
 while True:
  ok,bgr=capture.read()
  if not ok or len(frames)>=round(fps*6):break
  rgb=cv2.cvtColor(bgr,cv2.COLOR_BGR2RGB);f=rgb.astype(float);r,g,b=f[:,:,0],f[:,:,1],f[:,:,2]
  dominance=g-np.maximum(r,b)
  if np.median(np.max(f[:20],axis=2))<65:
   # Some outputs fade the key color to a dark neutral background. Track its color
   # rather than use a fixed black threshold; clear enclosed bow/string gaps too.
   bg=np.median(np.concatenate([f[:20].reshape(-1,3),f[-20:].reshape(-1,3)]),axis=0)
   delta=np.max(np.abs(f-bg),axis=2)
   alpha=np.clip((delta-8)/18,0,1)*255
  else:
   if task['background'][0]==255:
    dominance=np.minimum(r,b)-g;key=np.clip((dominance-12)/45,0,1)*np.clip((np.minimum(r,b)-30)/50,0,1)
   else:key=np.clip((dominance-12)/45,0,1)*np.clip((g-30)/50,0,1)
   alpha=(1-key)*255
  if task['background'][0]==0:
   alpha*=1-np.clip((g-np.maximum(r,b)-5)/30,0,1)*np.clip((g-20)/40,0,1)
   greenDelta=g-np.maximum(r,b)
   alpha*=1-np.clip((greenDelta/np.maximum(g,1)-.08)/.22,0,1)*np.clip((greenDelta-2)/8,0,1)
  if task['background'][0]==255:
   bgColor=np.median(np.concatenate([f[:20].reshape(-1,3),f[-20:].reshape(-1,3)]),axis=0)
   alpha*=np.clip((np.max(np.abs(f-bgColor),axis=2)-8)/20,0,1)
  # Suppress encoding specks without eroding hair or sword edges.
  mask=(alpha>100).astype('uint8');n,labels,stats,centers=cv2.connectedComponentsWithStats(mask)
  keep=np.zeros_like(mask)
  for k in range(1,n):
   if stats[k,cv2.CC_STAT_AREA]>20 and (not (task.get('largestComponentOnly') or (character=='celia' and direction=='down')) or k==1+np.argmax(stats[1:,cv2.CC_STAT_AREA])):keep[labels==k]=1
  alpha*=cv2.dilate(keep,np.ones((3,3),np.uint8));ys,xs=np.where(alpha>128)
  if len(xs)<100:raise RuntimeError(direction+' empty foreground')
  edge=alpha<250
  if task['background'][0]==255:
   f[:,:,0]=np.where(edge,np.minimum(r,g+25),r);f[:,:,2]=np.where(edge,np.minimum(b,g+25),b)
  else:f[:,:,1]=np.minimum(g,np.maximum(r,b))
  frames.append(np.dstack([f.clip(0,255).astype('uint8'),alpha.clip(0,255).astype('uint8')]));boxes.append([xs.min(),ys.min(),xs.max(),ys.max()])
 capture.release();boxes=np.array(boxes);reference=[np.array(Image.open(d/f'frame-{i}.png').convert('RGBA')) for i in range(4)]
 refBoxes=[]
 for a in reference:
  ys,xs=np.where(a[:,:,3]>128);refBoxes.append([xs.min(),ys.min(),xs.max(),ys.max()])
 ref=np.median(refBoxes,axis=0);med=np.median(boxes,axis=0);scale=task.get("heightRatio",1)*(ref[3]-ref[1])/(med[3]-med[1]);targetX=(ref[0]+ref[2])/2
 normalized=[]
 for a,box in zip(frames,boxes):
  # Remove AI translation only; preserve proportions with one scale for the clip.
  dx=targetX-(box[0]+box[2])/2*scale;dy=460-box[3]*scale
  lean=task.get('forwardLean',0)
  if direction in ('up','right'):lean=-lean
  transform=np.float32([[scale,lean*scale,dx-lean*scale*box[3]],[0,scale,dy]])
  normalized.append(cv2.warpAffine(a,transform,(768,512),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT))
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
 ff=imageio_ffmpeg.get_ffmpeg_exe();subprocess.run([ff,'-v','error','-y','-framerate',str(fps),'-i',str(out/'%03d.png'),'-frames:v',str(length),'-c:v','libvpx-vp9','-pix_fmt','yuva420p','-auto-alt-ref','0','-b:v','0','-crf','18','-an',str(runtime/f'walk_{character}_{direction}.webm')],check=True)
 contact=Image.new('RGB',(768,512),(43,55,73))
 for i in range(4):
  im=Image.fromarray(loop[i*length//4]).resize((384,256));contact.paste(im,(i%2*384,i//2*256),im)
 contact.save(d/'review.png')
 reports.append({'character':character,'direction':direction,'jobId':job['job_id'],'rawFrames':len(frames),'fps':fps,'loopStart':start/fps,'loopDuration':length/fps,'frames':length,'seamMSE':seam,'halfCycleMotionMSE':motion,'scale':scale,'rawPositionRange':(boxes.max(axis=0)-boxes.min(axis=0)).tolist(),'runtimeAnchor':[384,460],'alphaMethod':'adaptive black/green/magenta key; internal black gaps; edge despill','translationStabilized':True,'visualAdoption':'pending review'})
 (d/'processing.json').write_text(json.dumps(reports[-1],indent=2));print(character,direction,'processed',flush=True)
 del frames,normalized,small
(root/'processing-latest.json').write_text(json.dumps(reports,indent=2));print(json.dumps(reports,indent=2))

