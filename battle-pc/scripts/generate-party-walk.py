import os
from pathlib import Path
import json,urllib.request,urllib.error,time
root=Path(os.environ.get('PARTY_WALK_ROOT','assets/video/characters/party/battle/walk'));tasks=json.loads((root/'tasks.json').read_text());token=Path(r'C:\Users\kazun\.agent_job_api\codex_token.txt').read_text().strip();base='http://192.168.1.34:8700';last={};defer=0

def api(path,data=None,content='application/json'):
 req=urllib.request.Request(base+path,data=data,headers={'Authorization':'Bearer '+token,'Content-Type':content})
 with urllib.request.urlopen(req,timeout=60) as r:return r.read()
while True:
 active=0;done=0
 for task in tasks:
  d=Path(task['folder']);jp=d/'job.json'
  if not jp.exists():continue
  j=json.loads(jp.read_text(encoding='utf-8-sig'))
  if j['status'] not in ['succeeded','failed','canceled']:
   try:j=json.loads(api('/v1/jobs/'+j['job_id']));jp.write_text(json.dumps(j,indent=2))
   except Exception as e:print('poll retry',type(e).__name__,flush=True);active+=1;continue
  state=j['status'];key=task['character']+'/'+task['direction']
  if last.get(key)!=state:print(key,state,j.get('wait_reason') or '',flush=True);last[key]=state
  if state=='succeeded':
   for o in j['outputs']:
    p=d/o['filename']
    if not p.exists():
     try:p.write_bytes(api('/v1/jobs/'+j['job_id']+'/result?index='+str(o['index'])))
     except Exception as e:print('download retry',key,type(e).__name__,flush=True)
   if all((d/o['filename']).exists() for o in j['outputs']):done+=1
  elif state in ['failed','canceled']:done+=1
  else:active+=1
 if done==len(tasks):print('ALL JOBS TERMINAL',flush=True);break
 for task in tasks:
  if active>=4 or time.time()<defer:break
  d=Path(task['folder']);jp=d/'job.json'
  if jp.exists():continue
  try:
   requestPath=d/'request.json'
   if requestPath.exists():request=json.loads(requestPath.read_text())
   else:
    images=[json.loads(api('/v1/uploads',(d/f'ref-{i}.png').read_bytes(),'image/png'))['upload_id'] for i in range(task.get('referenceCount',4))]
    request={'template':'h3_r2v','params':{'images':images,'prompt':(d/'prompt.txt').read_text(encoding='utf8'),'aspect':'3:2','mode':'A','seed':task['seed']}};requestPath.write_text(json.dumps(request,indent=2))
   j=json.loads(api('/v1/jobs',json.dumps(request).encode()));jp.write_text(json.dumps(j,indent=2));active+=1;print(task['character']+'/'+task['direction'],'submitted',j['job_id'],flush=True)
  except urllib.error.HTTPError as e:
   if e.code==429:defer=time.time()+120;print('API rate/capacity limit; defer 120s without duplicate job',flush=True);break
   print('submit blocked',e.code,flush=True);defer=time.time()+60;break
  except Exception as e:print('submit uncertain; inspect API jobs before retry:',type(e).__name__,flush=True);raise
 time.sleep(20)
