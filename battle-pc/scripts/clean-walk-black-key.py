from pathlib import Path
import json,subprocess
import numpy as np
from PIL import Image
import imageio_ffmpeg
root=Path('assets/video/characters/lilia/battle/walk')
reports=json.loads((root/'processing.json').read_text())
for report in reports:
 d=root/report['direction']
 if report['direction'] in ['up','right']:
  for i in range(report['frames']):
   p=d/'keyed'/f'{i:03}.png';a=np.array(Image.open(p).convert('RGBA'))
   # Near-black gaps between hair strands are background too. Keep normal dark armor tones.
   strength=np.clip((a[:,:,:3].max(axis=2).astype(float)-12)/16,0,1)
   a[:,:,3]=(a[:,:,3]*strength).astype('uint8');Image.fromarray(a).save(p)
  report['alphaMethod']='near-black border key, interior-gap key, edge feather'
 else:report['alphaMethod']='green chroma key and edge despill'
 subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-v','error','-y','-framerate',str(report['fps']),'-i',str(d/'keyed/%03d.png'),'-frames:v',str(report['frames']),'-c:v','libvpx-vp9','-pix_fmt','yuva420p','-auto-alt-ref','0','-b:v','0','-crf','18','-an',str(root/'runtime'/f"walk_{report['direction']}.webm")],check=True)
 contact=Image.new('RGB',(768,512),(43,55,73))
 for i in range(4):
  im=Image.open(d/'keyed'/f"{i*report['frames']//4:03}.png").resize((384,256));contact.paste(im,(i%2*384,i//2*256),im)
 contact.save(d/'review.png')
(root/'processing.json').write_text(json.dumps(reports,indent=2))
