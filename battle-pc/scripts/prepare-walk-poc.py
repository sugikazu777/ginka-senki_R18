from pathlib import Path
from PIL import Image
import json,subprocess,imageio_ffmpeg
root=Path('assets/video/characters/lilia/battle/walk')
directions={'up':('lilia',4,'back three-quarter view, facing diagonally upper right'),'down':('lilia-left',0,'front three-quarter view, facing diagonally lower left'),'left':('lilia-left',4,'back three-quarter view, facing diagonally upper left'),'right':('lilia',0,'front three-quarter view, facing diagonally lower right')}
report={}
for name,(atlas,first,description) in directions.items():
 d=root/name;d.mkdir(exist_ok=True);sheet=Image.open(root/(atlas+'-rendered.png')).convert('RGBA')
 for n in range(4):
  i=first+n;frame=sheet.crop((i%4*768,i//4*512,i%4*768+768,i//4*512+512));frame.save(d/f'frame-{n}.png')
  bg=Image.new('RGBA',frame.size,(0,255,0,255));bg.alpha_composite(frame);bg.convert('RGB').save(d/f'ref-{n}.png')
 # Four original cycles at 110 ms/frame, matching STEP_MS=440.
 listing=''.join(f"file 'ref-{i%4}.png'\nduration 0.11\n" for i in range(16))+"file 'ref-3.png'\n"
 (d/'frames.txt').write_text(listing)
 subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-v','error','-y','-f','concat','-safe','0','-i',str(d/'frames.txt'),'-t','1.76','-r','100','-c:v','libx264','-pix_fmt','yuv420p',str(d/'previz.mp4')],check=True)
 prompt=f'''One single full-body silver-haired female knight, exactly the character in all four reference images. The four images are successive walking phases of ONE character, not four characters. Preserve the exact face, white flower and blue ribbon, silver armor, blue cape, short white skirt, boots and sword. Preserve the exact {description}. Locked orthographic isometric game camera. Stationary treadmill walking in place, NO translation across the image. Constant size and foot anchor at x=50%, y=89.84%, matching references. Repeat a restrained natural alternating walk cycle, opposing arm and leg, slight cloth and hair follow-through, little vertical bounce. Keep the sword in the original hand, do not mirror the costume. Exactly solid pure chroma green RGB 0,255,0 background, no floor, no cast shadow, no gradient, no scenery. Entire figure and sword inside frame at all times. Seamless repeating motion. No camera motion, no zoom, no turning, no transition, no duplicate people, no additional limbs, no design changes. Silent.'''
 (d/'prompt.txt').write_text(prompt,encoding='utf-8')
 report[name]={'atlas':atlas,'frames':list(range(first,first+4)),'frameMs':110,'cell':[768,512],'anchor':[.5,230/256],'description':description,'alpha':True,'api':'h3_r2v','videoInput':False}
(root/'source-audit.json').write_text(json.dumps(report,indent=2))
