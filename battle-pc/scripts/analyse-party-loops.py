from pathlib import Path
import json,numpy as np
from PIL import Image
root=Path('assets/video/characters/party/battle/walk');r=[]
for p in root.glob('*/*/processing.json'):
 j=json.loads(p.read_text(encoding='utf8'));frames=[np.array(Image.open(p.parent/'keyed'/f'{i:03}.png')) for i in range(j['frames'])];a=frames[0][:,:,3]>128;b=frames[-1][:,:,3]>128
 r.append({'character':j['character'],'direction':j['direction'],'frames':len(frames),'loopSeconds':j['loopDuration'],'seamAlphaIoU':float((a&b).sum()/(a|b).sum()),'fileBytes':(root/'runtime'/f"walk_{j['character']}_{j['direction']}.webm").stat().st_size})
Path('evidence/s01-party-walk-v1/loop-quality.json').write_text(json.dumps(r,indent=2));print('analysed',len(r),'loops')
