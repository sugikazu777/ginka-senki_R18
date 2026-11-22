from pathlib import Path
from PIL import Image
import imageio_ffmpeg, subprocess, json
root=Path("assets/production/fiona/shield-walk")
out=Path("evidence/s01-fiona-lace-walk")
out.mkdir(parents=True,exist_ok=True)
clips=[]
for direction in ("right","down","up","left"):
    folder=root/"fiona"/direction
    count=json.loads((folder/"processing.json").read_text())["frames"]
    frames=[]
    for i in range(count):
        with Image.open(folder/"keyed"/f"{i:03}.png") as image:
            frames.append(image.convert("RGBA").crop((120,0,648,512)))
    clips.append(frames)
with subprocess.Popen([imageio_ffmpeg.get_ffmpeg_exe(),"-v","error","-y","-f","rawvideo","-pixel_format","rgb24","-video_size","1056x1024","-framerate","24","-i","-","-an","-c:v","libx264","-crf","17","-pix_fmt","yuv420p","-movflags","+faststart",str(out/"fiona-four-directions.mp4")],stdin=subprocess.PIPE) as encoder:
    for index in range(144):
        sheet=Image.new("RGB",(1056,1024),(43,55,73))
        for slot,frames in enumerate(clips):
            frame=frames[index%len(frames)]
            sheet.paste(frame,(slot%2*528,slot//2*512),frame)
        encoder.stdin.write(sheet.tobytes())
        if index==12: sheet.resize((528,512)).save(out/"preview.png")
    encoder.stdin.close()
    if encoder.wait(): raise RuntimeError("Video encoding failed")
