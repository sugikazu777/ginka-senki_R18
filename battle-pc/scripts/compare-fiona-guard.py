from pathlib import Path
import json,subprocess,imageio_ffmpeg
out=Path('evidence/s01-fiona-guard')
sources=[Path('evidence/s01-party-walk-v1/fiona'),out]
args=[]
for p in sources:
 samples=json.loads((p/'video-check.json').read_text(encoding='utf8'))['samples']
 start=next(x['at'] for x in samples if x['busy'])/1000
 args+=['-ss',str(max(0,start-.25)),'-i',str(p/'video-game.webm')]
graph='[0:v]scale=960:540,setpts=PTS-STARTPTS[a];[1:v]scale=960:540,setpts=PTS-STARTPTS[b];[a][b]hstack=shortest=1[v]'
subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-y','-v','error',*args,'-filter_complex',graph,'-map','[v]','-an','-c:v','libx264','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',str(out/'before-after.mp4')],check=True)
