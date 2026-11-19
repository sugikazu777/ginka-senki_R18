from pathlib import Path
import subprocess,imageio_ffmpeg,cv2,json
from PIL import Image,ImageDraw
root=Path('evidence/s01-video-poc-v1');ff=imageio_ffmpeg.get_ffmpeg_exe()
# Both recordings are real Stage 1 renders with the same movement/undo controls.
for mode in ['sprite','video']:
 cap=cv2.VideoCapture(str(root/f'{mode}-game.webm'));print(mode,cap.get(cv2.CAP_PROP_FRAME_COUNT)/cap.get(cv2.CAP_PROP_FPS));cap.release()
starts={m:max(0,next(x['at'] for x in json.loads((root/f'{m}-check.json').read_text(encoding='utf8'))['samples'] if x['label'].startswith('UP'))/1000-.4) for m in ['sprite','video']}
graph='[0:v]scale=960:540,setsar=1,tpad=stop_mode=clone:stop_duration=3[a];[1:v]scale=960:540,setsar=1,tpad=stop_mode=clone:stop_duration=3[b];[a][b]hstack=shortest=1,pad=1920:580:0:40:color=0x152030,drawtext=text=SPRITE:fontcolor=white:fontsize=26:x=20:y=6,drawtext=text=R2V:fontcolor=white:fontsize=26:x=980:y=6[v]'
subprocess.run([ff,'-v','error','-y','-ss',str(starts['sprite']),'-i',str(root/'sprite-game.webm'),'-ss',str(starts['video']),'-i',str(root/'video-game.webm'),'-filter_complex',graph,'-map','[v]','-c:v','libx264','-crf','20','-preset','medium','-pix_fmt','yuv420p','-movflags','+faststart','-an',str(root/'comparison.mp4')],check=True)
im=Image.new('RGB',(1920,580),'#152030');draw=ImageDraw.Draw(im);draw.text((20,10),'SPRITE',fill='white');draw.text((980,10),'R2V',fill='white')
for i,mode in enumerate(['sprite','video']):im.paste(Image.open(root/f'{mode}-moving.png').resize((960,540)),(i*960,40))
im.save(root/'comparison.jpg')
