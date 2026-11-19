from pathlib import Path
import json,subprocess,imageio_ffmpeg
root=Path('evidence/s01-party-walk-v1');root.mkdir(exist_ok=True);ff=imageio_ffmpeg.get_ffmpeg_exe()
for name in ['fiona','mina','serena','elis','celia']:
 d=root/name
 if not (d/'video-check.json').exists() or (d/'comparison.mp4').exists():continue
 starts={m:max(0,next(x['at'] for x in json.loads((d/f'{m}-check.json').read_text(encoding='utf8'))['samples'] if x['busy'])/1000-.25) for m in ['sprite','video']}
 graph='[0:v]scale=960:540,setpts=PTS-STARTPTS[a];[1:v]scale=960:540,setpts=PTS-STARTPTS[b];[a][b]hstack=shortest=1,pad=1920:580:0:40:color=0x152030,drawtext=text=SPRITE:fontcolor=white:fontsize=26:x=20:y=6,drawtext=text=R2V:fontcolor=white:fontsize=26:x=980:y=6[v]'
 subprocess.run([ff,'-v','error','-y','-ss',str(starts['sprite']),'-i',str(d/'sprite-game.webm'),'-ss',str(starts['video']),'-i',str(d/'video-game.webm'),'-filter_complex',graph,'-map','[v]','-c:v','libx264','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart','-an',str(d/'comparison.mp4')],check=True)
 print(name,'comparison ready')
