from pathlib import Path
import subprocess,re,json
import imageio_ffmpeg
root=Path(__file__).resolve().parents[1]/'evidence/ep01'
ff=imageio_ffmpeg.get_ffmpeg_exe()
def duration(file):
    result=subprocess.run([ff,'-hide_banner','-i',str(file)],capture_output=True)
    h,m,s=map(float,re.search(rb'Duration: (\d+):(\d+):([\d.]+)',result.stderr).groups())
    return h*3600+m*60+s
video=root/'screen.webm'
audio=root/'play-audio.webm'
difference=duration(video)-duration(audio)
# Audio capture starts inside the review wrapper after the video page is created.
delay=round(max(0,difference-.18)*1000)
dest=root/'episode01-playthrough.mp4'
subprocess.run([ff,'-loglevel','error','-y','-i',str(video),'-i',str(audio),'-map','0:v','-map','1:a','-af',f'adelay={delay}:all=1,alimiter=limit=0.91:level=0,apad','-shortest','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-movflags','+faststart',str(dest)],check=True)
assert abs(duration(dest)-duration(video))<.12
print(dest,duration(dest),delay,flush=True)
