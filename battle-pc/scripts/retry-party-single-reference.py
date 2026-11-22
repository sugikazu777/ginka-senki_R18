from pathlib import Path
import json,shutil,sys
actor,direction=sys.argv[1:3];root=Path('assets/video/characters/party/battle/walk');d=root/actor/direction
attempt=1
while (d/f'attempt-{attempt}').exists():attempt+=1
if attempt>=3:raise SystemExit('Three-candidate cap reached; manual review required')
old=d/f'attempt-{attempt}';old.mkdir()
req=json.loads((d/'request.json').read_text(encoding='utf8'));req['params']['images']=req['params']['images'][:1];req['params']['seed']+=100
req['params']['prompt']=(d/'prompt.txt').read_text(encoding='utf8').replace('All four references show successive walking phases of ONE character.','The single reference shows the only character. Generate exactly ONE character in every frame, never a sprite sheet or motion trail.').replace('No new characters, no duplicates','No ghosts, no echoes, no motion trails, no montage, no clones. No new characters, no duplicates')
(old/'rejection.json').write_text(json.dumps({'reason':'Multiple character copies or ghost figures. Rejected after visual inspection.','retry':'One original reference; same character identity and orientation.'},indent=2))
for name in ['request.json','prompt.txt','0.mp4','processing.json','review.png']:
 if (d/name).exists():shutil.move(str(d/name),str(old/name))
if (d/'keyed').exists():shutil.move(str(d/'keyed'),str(old/'keyed'))
p=root/'runtime'/f'walk_{actor}_{direction}.webm'
if p.exists():shutil.move(str(p),str(old/p.name))
(d/'request.json').write_text(json.dumps(req,indent=2));(d/'prompt.txt').write_text(req['params']['prompt'],encoding='utf8');shutil.move(str(d/'job.json'),str(old/'job.json'))
print(actor,direction,'rejected; retry prepared; runtime removed.')
