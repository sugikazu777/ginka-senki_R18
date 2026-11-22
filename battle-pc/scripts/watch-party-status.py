from pathlib import Path
import json,time
root=Path('assets/video/characters/party/battle/walk');out=Path('evidence/s01-party-walk-v1')
while True:
 result={}
 for actor in ['fiona','mina','serena','elis','celia']:
  paths=[root/actor/d for d in ['up','down','left','right']]
  result[actor]={'generated':sum((p/'0.mp4').exists() for p in paths),'processed':sum((p/'processing.json').exists() for p in paths),'comparisonReady':(out/actor/'comparison.mp4').exists()}
 (out/'status.json').write_text(json.dumps(result,indent=2))
 if all(v['comparisonReady'] for v in result.values()):break
 time.sleep(30)
