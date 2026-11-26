"""Build the speaker manifests and render missing first-episode inn dialogue with Irodori."""
from pathlib import Path
import json, os, time, urllib.request, wave, io, hashlib, argparse

base = Path(__file__).resolve().parents[1]
out = base / 'assets/audio/dialogue/ep01/inn'
out.mkdir(parents=True, exist_ok=True)
rows = json.loads((base / 'src/ep01/inn-dialogue.json').read_text(encoding='utf8'))
cast = {r['id']: r for r in json.loads((base/'assets/audio/voices/muse-handoff/muse-cast.json').read_text(encoding='utf-8-sig'))['characters']}
neutral = {
 'inn-03-03':'先に、隊付き従者をそちらへ向かわせます。物資の管理や装備の手入れ、日々の雑務については、彼に任せてください。',
 'inn-03-11':'本日より、お世話になります。',
 'inn-03-12':'こちらこそ、よろしくお願いします。',
 'inn-04-03':'ありがとうございます。荷物の片付けまでしていただいたばかりなのに……',
 'inn-04-04':'ねえ、一緒に食べないの？　ずっと動きっぱなしだったんでしょ？',
 'inn-05-13':'女将さんに、とてもおいしかったとお伝えいただけますか？',
}
def write(path, data):
 tmp=path.with_suffix('.tmp')
 tmp.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
 tmp.replace(path)
def call(path, data=None):
 req=urllib.request.Request(os.getenv('GINKA_JOB_API','http://192.168.1.14:8700')+'/v1/'+path,
   headers={'Authorization':'Bearer '+(Path.home()/'.agent_job_api/codex_token.txt').read_text().strip(),'Content-Type':'application/json'},
   data=json.dumps(data).encode() if data is not None else None)
 with urllib.request.urlopen(req,timeout=60) as r:return r.read()
def render():
 submit=argparse.ArgumentParser()
 submit.add_argument('--render',action='store_true')
 active=submit.parse_args().render
 jobs=[]
 for actor in ['lilia','mina','celia']:
  lines=[];ids=[]
  for row in [line for scene in rows for line in scene if line['actor']==actor]:
   caption=cast[actor]['acting_direction']
   words=neutral.get(row['id'],row['text']).replace('白銀騎士団','しろがね騎士団').replace('《銀の小鹿亭》','ぎんのこじかてい').replace('隊付き','たいつき').replace('蜂蜜','はちみつ')
   assert '【' not in words
   line={'text':words,'caption':caption+' '+row['direction'],'seed':20481}
   if actor in cast:line['voice']=cast[actor]['voice_id']
   ids.append(row['id']);lines.append(line)
  params={'template':'irodori_tts','params':{'model':'large','lines':lines,'seed':20481}}
  write(out/(actor+'-manifest.json'),{'ids':ids,'request':params})
  if not active:continue
  digest=hashlib.sha256(json.dumps(params).encode()).hexdigest()[:16]
  cache=Path(os.getenv('TEMP','.'))/('ginka-inn-'+digest+'.job')
  if not cache.exists():cache.write_text(json.loads(call('jobs',params))['job_id'])
  jobs.append((cache.read_text(),ids))
 for jid,ids in jobs:
  while True:
   job=json.loads(call('jobs/'+jid))
   if job['status']=='succeeded':break
   if job['status'] in ('failed','cancelled','canceled'):raise RuntimeError((jid,job['status']))
   time.sleep(6)
  assert len(job['outputs'])==len(ids)
  for result in job['outputs']:
   n=result['index'];raw=call(f'jobs/{jid}/result?index={n}')
   with wave.open(io.BytesIO(raw)) as w:assert w.getnframes()>0
   dest=out/(ids[n]+'.wav');tmp=dest.with_suffix('.tmp');tmp.write_bytes(raw);tmp.replace(dest)
  print(jid,len(ids),'ready',flush=True)
 if active:
  durations={}
  for _,ids in jobs:
   for key in ids:
    with wave.open(str(out/(key+'.wav'))) as w:durations[key]=round(1000*w.getnframes()/w.getframerate())
  write(out/'duration.json',durations)
if __name__=='__main__':render()
