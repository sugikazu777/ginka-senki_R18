from pathlib import Path
import json,subprocess,imageio_ffmpeg
root=Path('evidence/s01-attack-video-v1');ff=imageio_ffmpeg.get_ffmpeg_exe()
for d in ['right','left']:
 starts={m:max(0,next(x['at'] for x in json.loads((root/f'{m}-{d}.json').read_text(encoding='utf8'))['samples'] if x['busy'])/1000-.25) for m in ['sprite','video']}
 graph='[0:v]scale=960:540,setpts=2*(PTS-STARTPTS),tpad=stop_mode=clone:stop_duration=1[a];[1:v]scale=960:540,setpts=2*(PTS-STARTPTS),tpad=stop_mode=clone:stop_duration=1[b];[a][b]hstack=shortest=1,pad=1920:580:0:40:color=0x152030,drawtext=text=SPRITE:fontcolor=white:fontsize=26:x=20:y=6,drawtext=text=R2V:fontcolor=white:fontsize=26:x=980:y=6[v]'
 subprocess.run([ff,'-v','error','-y','-ss',str(starts['sprite']),'-i',str(root/f'sprite-{d}.webm'),'-ss',str(starts['video']),'-i',str(root/f'video-{d}.webm'),'-filter_complex',graph,'-map','[v]','-c:v','libx264','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart','-an',str(root/f'comparison-{d}.mp4')],check=True)
