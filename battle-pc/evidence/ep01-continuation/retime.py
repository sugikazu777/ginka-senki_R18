from pathlib import Path
import sys,subprocess as sp,json
import cv2 as cv,numpy as np,imageio_ffmpeg
g,seed,quality=sys.argv[1:4]
root=Path('evidence/ep01-continuation')
folder=root/g/f'{seed}-{quality}'
lines=json.loads(Path('src/ep01/return-review.json').read_text())['answer' if g=='answer-field' else g]
total=sum(l['frames'] for l in lines)
ff=imageio_ffmpeg.get_ffmpeg_exe()
def pcm(path):
 return np.frombuffer(sp.check_output([ff,'-loglevel','error','-i',str(path),'-vn','-ac','1','-ar','12000','-f','f32le','-']),dtype='<f4')
def features(samples):
 samples=np.pad(samples,(250,750))
 windows=np.lib.stride_tricks.sliding_window_view(samples,1000)[::500]
 energy=np.abs(np.fft.rfft(windows*np.hanning(1000)))**2
 features=np.stack([np.log1p(energy[:,a:b].sum(axis=1)) for a,b in [(15,65),(65,150),(150,320)]],axis=1)
 lo,hi=np.percentile(features,[20,92],axis=0)
 return np.clip((features-lo)/np.maximum(hi-lo,.001),0,1)
target=np.zeros(total*500,np.float32)
for line in lines:
 samples=pcm(Path('assets/audio/dialogue/ep01')/(line['id']+'.wav'))
 at=line['start']*500+line['lead']*12
 target[at:at+len(samples)]=samples
src=features(pcm(folder/'native.mp4'));dst=features(target)
# Anchor turns to reviewed native performance; match speech energy and pauses locally.
knots=np.array(list(map(int,sys.argv[4:]))) if sys.argv[4:] else np.rint(np.linspace(0,360,len(lines)+1)).astype(int)
assert len(knots)==len(lines)+1
sequence=[]
for line,a,b in zip(lines,knots,knots[1:]):
 n=line['frames'];out=np.unique(np.r_[np.arange(0,n,4),n-1]);nom=np.interp(out,[0,n-1],[a,b]);cost={a:0};history=[]
 for i in range(1,len(out)):
  step=nom[i]-nom[i-1];curr={};parents={}
  for j in ([b] if i==len(out)-1 else range(max(a,round(nom[i])-10),min(b,round(nom[i])+10)+1)):
   candidates=[(v+.1*((j-p-step)/max(step,1))**2,p) for p,v in cost.items() if 0<=j-p<=max(4,step*2.7)]
   if not candidates:continue
   best,p=min(candidates);curr[j]=best+.38*np.abs(src[min(j,len(src)-1)]-dst[line['start']+out[i]]).mean()+.0025*(j-nom[i])**2;parents[j]=p
  cost=curr;history.append(parents)
 j=b;path=[j]
 for h in reversed(history):j=h[j];path.append(j)
 sequence.extend(np.rint(np.interp(np.arange(n),out,path[::-1])).astype(int))
(folder/'timing.json').write_text(json.dumps({'sourceCuts':knots.tolist(),'outputFrames':list(map(int,sequence))}))
source=folder/('4k.mp4' if quality=='high' else 'native.mp4')
std=not (quality=='high' and (folder/'lip-edit.json').exists())
envelope=np.sqrt(np.mean(target.reshape(-1,500)**2,axis=1))
envelope=np.clip((envelope-.006)/max(.03,np.percentile(envelope,85)),0,1)
if not std:
 track=np.array(json.loads((folder/'track.json').read_text()))
 opt=json.loads((folder/'lip-edit.json').read_text());poses=[]
 for j in range(2):
  keys=np.array(opt[j]['keys'],float)
  vals=np.column_stack([np.interp(range(362),keys[:,0],col) for col in keys.T[1:]])
  # Local annotated coordinates at 2x the 752-wide proxy.
  vals[:,:2]=track[j]+(vals[:,:2]-[52,44])/2
  poses.append(vals)
v=cv.VideoCapture(str(source));W,H=[int(v.get(i)) for i in (3,4)];sx=W/752;sy=H/416
def fix(frame,actor,k,amp):
 x,y,width,angle=poses[actor][k]
 x*=sx;y*=sy;width*=sx;theta=np.deg2rad(angle)
 c,s=np.cos(theta),np.sin(theta)
 radius=int(width*1.05)
 x0,y0=round(x)-radius,round(y)-radius
 yy,xx=np.mgrid[y0:y0+2*radius+1,x0:x0+2*radius+1].astype('f')
 u=(c*(xx-x)+s*(yy-y))/width
 z=(-s*(xx-x)+c*(yy-y))/width
 # Compress or release the lip opening within this exact pose and camera angle.
 # The inverse mapping stays monotone and equals the identity at the boundary.
 gain=1.85-1.07*amp
 t=np.abs(z)/.68
 scaled=np.sign(z)*.68*np.where(t<1,t*gain/(1+(gain-1)*t),t)
 shift=(scaled-z)*width*np.clip(1-(u/.86)**4,0,1)
 roi=frame[y0:y0+xx.shape[0],x0:x0+xx.shape[1]]
 roi[:]=cv.remap(frame,(xx-s*shift).astype('f'),(yy+c*shift).astype('f'),cv.INTER_LINEAR)

v.set(1,0);at=-1
dest=Path('assets/video/events/ep01/cinematics')/f'return-{g}-{quality}.mp4'
p=sp.Popen([ff,'-loglevel','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r','24','-i','-','-an','-c:v','libx264','-threads','6','-crf','17','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart',str(dest)],stdin=sp.PIPE)
for i,k in enumerate(sequence):
 while at<k:
  ok,fr=v.read();assert ok;at+=1
 f=fr
 if not std:
  f=fr.copy()
  if k<opt[0].get("until",153):fix(f,0,k,envelope[i] if i<lines[1]['start'] else 0)
  if k<opt[1].get("until",319):fix(f,1,k,envelope[i] if i>=lines[1]['start'] else 0)
 p.stdin.write(f.tobytes())
p.stdin.close();assert p.wait()==0
v.release();vv=cv.VideoCapture(str(dest));assert int(vv.get(7))==total
print(dest,total,W,H)
