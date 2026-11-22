from pathlib import Path
import os,subprocess,time,sys,json
root=Path('assets/video/characters/party/battle/walk');out=Path('evidence/s01-party-walk-v1')
while True:
 for actor in ['fiona','mina','serena','elis','celia']:
  if (out/actor/'browser-summary.json').exists():continue
  if not all((root/actor/d/'processing.json').exists() for d in ['up','down','left','right']):continue
  env={**os.environ,'WALK_ACTOR':actor}
  r=subprocess.run(['node','tests/s01-party-walk-browser.mjs'],env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf8')
  (out/f'{actor}-test.log').write_text(r.stdout,encoding='utf8');print(actor,'browser tests',r.returncode,flush=True)
  if r.returncode:print(r.stdout[-2000:]);sys.exit(r.returncode)
  subprocess.run([sys.executable,'scripts/build-party-comparison.py'],check=True)
 if all((out/a/'comparison.mp4').exists() for a in ['fiona','mina','serena','elis','celia']):print('ALL COMPARISONS COMPLETE',flush=True);break
 time.sleep(30)
