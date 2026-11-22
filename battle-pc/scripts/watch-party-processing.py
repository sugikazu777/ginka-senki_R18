from pathlib import Path
import json,subprocess,time,sys
root=Path('assets/video/characters/party/battle/walk')
while True:
 ready=[p for p in root.glob('*/*/0.mp4') if not (p.parent/'processing.json').exists()]
 if ready:
  r=subprocess.run([sys.executable,'-u','scripts/process-party-walk.py'],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
  with (root/'processing.log').open('a',encoding='utf8') as f:f.write(r.stdout)
  print('processed batch',len(ready),'status',r.returncode,flush=True)
  if r.returncode:print(r.stdout[-2500:]);break
 if len(list(root.glob('*/*/processing.json')))==20:print('ALL 20 PROCESSED',flush=True);break
 time.sleep(30)
