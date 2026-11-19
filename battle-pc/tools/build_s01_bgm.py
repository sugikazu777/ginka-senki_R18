"""Preserve the original full MP3 and build an unprocessed repeat audition."""
from pathlib import Path
import argparse, hashlib, json, shutil, wave
import av
import numpy as np

ROOT=Path(__file__).resolve().parents[1]

def build(source):
    out=ROOT/'assets/s01-bgm';qa=ROOT/'evidence/s01-bgm'
    out.mkdir(exist_ok=True);qa.mkdir(exist_ok=True)
    shutil.copy2(source,out/'ginka-kaze-full.mp3')
    resampler=av.AudioResampler(format='fltp',layout='stereo',rate=48000);chunks=[]
    with av.open(str(source)) as c:
        for frame in c.decode(audio=0):chunks.extend(f.to_ndarray() for f in resampler.resample(frame))
        chunks.extend(f.to_ndarray() for f in resampler.resample(None))
    audio=np.concatenate(chunks,axis=1);duration=audio.shape[1]/48000
    audition=np.concatenate([audio[:,-8*48000:],audio[:,:8*48000]],axis=1)
    with wave.open(str(qa/'seam-full.wav'),'wb') as f:
        f.setnchannels(2);f.setsampwidth(2);f.setframerate(48000)
        f.writeframes((np.clip(audition,-1,1).T*32767).round().astype('<i2').tobytes())
    meta={'title':'銀花、風に立つ','sourceFile':source.name,
          'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),
          'sourceDurationSeconds':duration,'sourceStartSeconds':0,'sourceEndSeconds':duration,
          'mode':'full-track-no-crossfade','sampleRate':48000,
          'selected':{'beats':0,'crossfadeSeconds':0,'loopStartSeconds':0,'loopEndSeconds':duration}}
    (out/'loop.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('Full recording: 0 to',duration,'seconds, no crossfade.')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source',type=Path);build(p.parse_args().source)
