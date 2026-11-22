import json,subprocess,urllib.request,time
from pathlib import Path
import imageio_ffmpeg
root=Path('assets/audio/sfx/inn/inn-foley-v1');base='http://192.168.1.34:8700'
token=Path(r'C:\Users\kazun\.agent_job_api\codex_token.txt').read_text().strip()
def call(path,data=None,kind='application/json'):
 req=urllib.request.Request(base+path,data=data,headers={'Authorization':'Bearer '+token,'Content-Type':kind})
 with urllib.request.urlopen(req,timeout=60) as r:return r.read()
def save(path,value):path.write_text(json.dumps(value,indent=2),encoding='utf-8')
sources={}
for name in ['cup','entry','cloth','lulu','ambient']:
 d=root/name;capture=json.loads((d/'capture.json').read_text());out=d/'reference.mp4'
 subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-v','error','-y','-i',capture['file'],'-t','6','-an','-vf','crop=1280:600:0:50','-c:v','libx264','-pix_fmt','yuv420p',str(out)],check=True)
 up=json.loads((d/'upload.json').read_text()) if (d/'upload.json').exists() else json.loads(call('/v1/uploads',out.read_bytes(),'video/mp4'));save(d/'upload.json',up);sources[name]=up['upload_id']
items=[('cup','cup','A single wooden cup gently set on a wooden table, short soft hollow knock, quiet room.'),('steps','entry','Four gentle measured leather boot footsteps on an indoor wooden floor, soft dry footfalls.'),('door','entry','A wooden inn door gently opens with a brief quiet hinge creak and a soft wooden latch click.'),('cloth','cloth','A brief delicate rustle of soft cotton clothing as a seated person turns, close dry cloth sound.'),('lulu','lulu','One tiny cute fantasy animal makes a short soft high pitched squeak, gentle curious chirp, quiet background.'),('hearth','ambient','Small fireplace burning gently, continuous low soft wood crackling, calm cozy indoor ambience.'),('room','ambient','Very quiet wooden inn dining room ambience, gentle distant indoor air, faint room creaks, calm still atmosphere.')]
for i,(name,source,prompt) in enumerate(items):
 d=root/name;d.mkdir(exist_ok=True)
 if (d/'sound.wav').exists():
  print(name,'already saved',flush=True);continue
 if name=='steps':prompt='Clear audible measured leather boot footsteps walking across wooden floor, four distinct soft thuds and floorboard creaks, close microphone.'
 if name=='room':prompt='Quiet inn room ambience with audible gentle wooden room creaks, distant dishes and soft air moving, steady low background sound.'
 request={'template':'hunyuan_foley','params':{'video':sources[source],'prompt':prompt,'negative_prompt':'speech, singing, humming, music, shouting, loud bangs, noisy, harsh','steps':50,'guidance_scale':4.5,'seed':2026111900+i}}
 if (d/'job.json').exists():
  prior=json.loads((d/'job.json').read_text());save(d/'previous-job.json',prior);request['params']['seed']+=100;request['params']['guidance_scale']=6.5
 save(d/'request.json',request)
 job=json.loads(call('/v1/jobs',json.dumps(request).encode()));save(d/'job.json',job);print(name,job['job_id'],flush=True)
 while job['status'] not in ['succeeded','failed','canceled']:
  job=json.loads(call('/v1/jobs/'+job['job_id']+'?wait=40'));save(d/'job.json',job);print(name,job['status'],job.get('progress'),flush=True)
 if job['status']!='succeeded':raise RuntimeError(name+': '+str(job.get('error')))
 for o in job['outputs']:(d/o['filename']).write_bytes(call('/v1/jobs/'+job['job_id']+'/result?index='+str(o['index'])))
print('ALL SEVEN COMPLETE',flush=True)
