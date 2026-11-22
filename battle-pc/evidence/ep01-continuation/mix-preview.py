from pathlib import Path
import imageio_ffmpeg as ff,subprocess as sp,json,tempfile
base=Path('assets/video/events/ep01/cinematics')
cfg=json.loads(Path('src/ep01/return-review.json').read_text())
shots=[];voices=[];clock=0
for name in ['answer','road','look-back','banter','homeward']:
 if name in cfg:
  lines=cfg[name]
  for l in lines:voices.append((l['id'],clock+l['start']/24+l['lead']/1000))
  duration=sum(l['frames'] for l in lines)/24
  fn='return-answer-field-high' if name=='answer' else f'return-{name}-high'
 else:
  duration=6 if name=='look-back' else 13.5
  if name=='look-back':voices.append(('s06-05',clock+.95))
  fn='return-home-high' if name=='homeward' else name
 shots.append((base/(fn+'.mp4'),duration));clock+=duration
def ffmpeg(args):sp.run([ff.get_ffmpeg_exe(),'-hide_banner','-loglevel','error','-y',*args],check=True)
with tempfile.TemporaryDirectory() as d:
 d=Path(d);parts=[]
 for i,(p,duration) in enumerate(shots):
  dest=d/f'{i}.mp4';vf='scale=1600:900:force_original_aspect_ratio=decrease,pad=1600:900:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=24,tpad=stop_mode=clone:stop_duration=1'
  if i==4:vf+=',fade=t=out:st=12.57:d=.93'.replace('=.93','=0.93')
  ffmpeg(['-i',str(p),'-t',str(duration),'-vf',vf,'-an','-c:v','libx264','-threads','6','-crf','18','-preset','veryfast','-pix_fmt','yuv420p',str(dest)])
  parts.append("file '"+dest.as_posix()+"'")
 listing=d/'parts.txt';listing.write_text('\n'.join(parts),encoding='utf8')
 args=['-f','concat','-safe','0','-i',str(listing),'-stream_loop','-1','-i','assets/audio/music/inn/dinner-yue2-full/song.mp3'];filters=[f'[1:a]volume=0.12,afade=t=out:st={clock-1.7}:d=1.7[bg]'];inputs=['[bg]']
 for i,(v,at) in enumerate(voices,2):
  args+=['-i','assets/audio/dialogue/ep01/'+v+'.wav'];filters.append(f'[{i}:a]adelay={round(at*1000)}:all=1[v{i}]');inputs.append(f'[v{i}]')
 filters.append(''.join(inputs)+f'amix=inputs={len(inputs)}:normalize=0[a]')
 ffmpeg(args+['-filter_complex',';'.join(filters),'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-t',str(clock),'-movflags','+faststart','evidence/ep01-continuation/field-and-home-review.mp4'])
