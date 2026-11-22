import json,wave
from pathlib import Path
import numpy as np
root=Path('assets/audio/sfx/inn/inn-foley-v1');out=root/'runtime';out.mkdir(exist_ok=True)
manifest=[]
for name,seconds in [('spoon',1.1),('cup',1.2),('steps',.95),('door',2.1),('cloth',.7),('lulu',.9),('hearth',None),('room',None)]:
 source=Path('assets/audio/sfx/inn/spoon-foley-v1/sound.wav') if name=='spoon' else root/name/'sound.wav'
 with wave.open(str(source),'rb') as w:
  rate=w.getframerate();assert w.getsampwidth()==2 and w.getnchannels()==1
  x=np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').astype(float)/32768
 x-=x.mean();originalPeak=float(np.max(np.abs(x)));assert originalPeak>1e-5
 start=0
 if seconds:
  # Place the strongest event at the start of the cue, retaining its attack.
  peak=int(np.argmax(np.abs(x)));start=max(0,peak-int(rate*.09))
  if name=='steps':
   window=int(rate*.02);energy=np.array([np.sqrt(np.mean(v*v)) for v in np.array_split(x,len(x)//window)])
   active=np.flatnonzero(energy>energy.max()*.22);start=max(0,int(active[0]*window)-int(rate*.04))
  x=x[start:min(len(x),start+int(rate*seconds))]
  n=min(int(rate*.02),len(x)//4);x[:n]*=np.linspace(0,1,n);x[-n:]*=np.linspace(1,0,n)
  gain=min(.7/np.max(np.abs(x)),128);x*=gain
 else:
  n=int(rate*.4);blend=x[-n:]*np.linspace(1,0,n)+x[:n]*np.linspace(0,1,n);x=np.concatenate([x[n:-n],blend])
  x=np.tanh(x/max(1e-6,3*np.sqrt(np.mean(x*x))))
  gain=min(.65/np.max(np.abs(x)),.16/np.sqrt(np.mean(x*x)));x*=gain
 assert np.max(np.abs(x))<1
 with wave.open(str(out/(name+'.wav')),'wb') as w:
  w.setnchannels(1);w.setsampwidth(2);w.setframerate(rate);w.writeframes(np.rint(x*32767).astype('<i2').tobytes())
 manifest.append({'id':name,'source':str(source),'startSeconds':start/rate,'duration':len(x)/rate,'gainDb':float(20*np.log10(gain)),'peak':float(np.max(np.abs(x))),'rms':float(np.sqrt(np.mean(x*x))),'ambientCompression':seconds is None,'loopCrossfadeSeconds':.4 if seconds is None else 0,'listeningVerified':False})
(root/'manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8');print(json.dumps(manifest,indent=2))
labels={'spoon':'スプーン','cup':'カップ','steps':'木床の足音','door':'木の扉','cloth':'衣擦れ','lulu':'ルル','hearth':'暖炉','room':'食堂の環境音'}
html='<!doctype html><html lang="ja"><meta charset="utf-8"><title>銀花戦記 食堂効果音</title><style>body{background:#20252d;color:#f5e9d4;font:17px/1.8 system-ui;max-width:850px;margin:32px auto;padding:20px}audio{width:100%}section{margin:24px 0}</style><h1>食堂の効果音</h1><p>生成音をゲーム用に切り出し、音量とループの継ぎ目を調整しました。各音を個別に試聴できます。</p>'
for m in manifest:html+=f'<section><b>{labels[m["id"]]}</b> · {m["duration"]:.2f}秒<audio controls src="runtime/{m["id"]}.wav"></audio></section>'
html+='<script>document.querySelectorAll("audio").forEach(a=>a.onplay=()=>document.querySelectorAll("audio").forEach(b=>{if(a!==b)b.pause()}))</script></html>'
(root/'index.html').write_text(html,encoding='utf-8')
