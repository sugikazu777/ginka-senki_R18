from pathlib import Path
import json,sys,subprocess
import cv2,numpy as np,imageio_ffmpeg
from PIL import Image
root=Path('assets/production/battle/attack-atlas');runtime=root/'runtime';runtime.mkdir(exist_ok=True)
config=json.loads((root/'segments.json').read_text())
for direction in sys.argv[1:] or config.keys():
 cfg=config[direction];d=root/direction;cap=cv2.VideoCapture(str(root/cfg['file']));frames=[];boxes=[];feet=[]
 windup=np.concatenate([np.linspace(cfg['start'],cfg['windupEnd'],14),[cfg['hit']]]) if 'windupEnd' in cfg else np.linspace(cfg['start'],cfg['hit'],15)
 times=np.concatenate([windup,np.linspace(cfg['hit'],cfg['end'],10)[1:]])
 for t in times:
  cap.set(cv2.CAP_PROP_POS_MSEC,float(t)*1000);ok,bgr=cap.read()
  if not ok:raise RuntimeError('decode failed')
  rgb=cv2.cvtColor(bgr,cv2.COLOR_BGR2RGB);f=rgb.astype(float);r,g,b=f[:,:,0],f[:,:,1],f[:,:,2];maximum=np.max(f,axis=2)
  green=np.clip((g-np.maximum(r,b)-8)/35,0,1)*np.clip((g-12)/25,0,1)
  dark=1-np.clip((maximum-18)/22,0,1);alpha=(1-np.maximum(green,dark))*255
  mask=(alpha>128).astype('uint8');n,labels,stats,_=cv2.connectedComponentsWithStats(mask);keep=np.zeros_like(mask)
  for k in range(1,n):
   if stats[k,cv2.CC_STAT_AREA]>25:keep[labels==k]=1
  alpha*=cv2.dilate(keep,np.ones((3,3),np.uint8));ys,xs=np.where(alpha>128)
  if len(xs)<100:raise RuntimeError('empty foreground')
  box=[xs.min(),ys.min(),xs.max(),ys.max()];boxes.append(box);bottom=box[3];feet.append(float(np.mean(xs[ys>bottom-25])))
  f[:,:,1]=np.minimum(g,np.maximum(r,b));frames.append(np.dstack([f.astype('uint8'),alpha.clip(0,255).astype('uint8')]))
 cap.release();ref=np.array(Image.open(d/'frame-0.png').convert('RGBA'));ys,xs=np.where(ref[:,:,3]>128);referenceHeight=ys.max()-ys.min();referenceFoot=float(np.mean(xs[ys>ys.max()-25]));scale=referenceHeight/(boxes[0][3]-boxes[0][1]);out=d/'keyed';out.mkdir(exist_ok=True);atlas=Image.new('RGBA',(768*6,512*4))
 for i,(a,box,foot) in enumerate(zip(frames,boxes,feet)):
  matrix=np.float32([[scale,0,referenceFoot-foot*scale],[0,scale,460-box[3]*scale]])
  im=Image.fromarray(cv2.warpAffine(a,matrix,(768,512),flags=cv2.INTER_LINEAR));im.save(out/f'{i:03}.png');atlas.paste(im,(i%6*768,i//6*512))
 atlas.save(runtime/f'attack_{direction}.webp',lossless=True,method=4)
 subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-v','error','-y','-framerate','25','-i',str(out/'%03d.png'),'-frames:v','24','-c:v','libvpx-vp9','-pix_fmt','yuva420p','-auto-alt-ref','0','-b:v','0','-crf','18','-an',str(runtime/f'attack_{direction}.webm')],check=True)
 contact=Image.new('RGB',(1152,512),(43,55,73))
 for j,i in enumerate([0,5,10,14,18,23]):
  im=Image.open(out/f'{i:03}.png').resize((384,256));contact.paste(im,(j%3*384,j//3*256),im)
 contact.save(d/'processed-review.png');(d/'processing.json').write_text(json.dumps({'direction':direction,'source':cfg,'sourceTimes':times.tolist(),'frameCount':24,'contactFrame':14,'gameImpactProgress':.62,'constantScale':scale,'footStabilized':True,'runtimeFormat':'video-derived RGBA atlas; same frames as alpha VP9 preview'},indent=2))
