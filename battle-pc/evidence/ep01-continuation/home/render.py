from pathlib import Path
import sys,subprocess as s,imageio_ffmpeg as ff
seed,q=sys.argv[1:3];p=Path('evidence/ep01-continuation/home')/f'{seed}-{q}'/('4k.mp4' if q=='high' else 'native.mp4')
s.run([ff.get_ffmpeg_exe(),'-hide_banner','-loglevel','error','-y','-ss','1.5','-i',str(p),'-an','-frames:v','324','-c:v','libx264','-crf','16','-threads','6','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart','assets/video/events/ep01/cinematics/return-home-'+q+'.mp4'],check=True)
