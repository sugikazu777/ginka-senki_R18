"""Export the two browser captures with their live BGM, voices and foley."""
import bisect,json,subprocess,sys
from pathlib import Path
import imageio_ffmpeg
root=Path(__file__).resolve().parents[1]/"evidence/event-motion-v1"
for scene in sys.argv[1:]:
    work=Path((root/(scene+"-work.txt")).read_text())
    data=json.loads((work/"frames.json").read_text())
    frames=data["frames"]
    times=[f["t"] for f in frames]
    begin,end=data["start"],data["end"]
    assert times[0]<=begin and times[-1]>=end-.5,(times[0],begin,end,times[-1])
    length=end-begin
    fade=max(0,length-.55)
    cmd=[imageio_ffmpeg.get_ffmpeg_exe(),"-loglevel","error","-y","-f","image2pipe","-framerate","24","-c:v","mjpeg","-i","-","-i",str(work/"audio.webm"),"-map","0:v","-map","1:a","-c:v","libx264","-preset","fast","-crf","18","-pix_fmt","yuv420p","-vf",f"fade=t=out:st={fade}:d=0.55","-c:a","aac","-b:a","192k","-af",f"volume={0.75 if scene=='dinner' else 1},apad,afade=t=out:st={fade}:d=0.55","-t",str(length),"-movflags","+faststart",str(root/(scene+".mp4"))]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as encoder:
        for i in range(round(length*24)):
            idx=max(0,bisect.bisect_right(times,begin+i/24)-1)
            encoder.stdin.write(Path(frames[idx]["file"]).read_bytes())
        encoder.stdin.close()
        if encoder.wait():raise RuntimeError(scene)
    print(scene,length,flush=True)
