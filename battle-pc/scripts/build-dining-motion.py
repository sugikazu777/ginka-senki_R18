"""Build reusable dining loops from the original aligned six-cell character sheets."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json, subprocess, sys
import cv2
import imageio_ffmpeg
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets/video/events/silver-fawn-inn/motion-library"
# Head and hand pivots measured in a 160 x 160 thumbnail of each source cell.
SHEETS = [
 ("images/collections/inn-dining/breakfast/fiona-seated","fiona","eat lower surprise bashful laugh cup",[(80,23,85,36),(80,23,79,60),(80,23,81,72),(80,23,81,72),(80,23,81,72),(80,23,84,67)]),
 ("images/collections/inn-dining/breakfast/mina-seated","mina","sip inspect tease glance laugh rest",[(82,24,71,35),(69,27,61,76),(74,26,70,78),(83,24,72,79),(81,25,79,41),(78,24,80,73)]),
 ("images/collections/inn-dining/breakfast/lilia-seated","lilia","eat reach freeze straighten crumb fluster",[(76,21,64,36),(73,21,24,45),(74,21,29,46),(85,20,83,79),(84,21,90,39),(87,20,89,68)]),
 ("images/collections/inn-dining/dinner/serena","serena","eat lower ponder speak cup smile",[(83,25,64,38),(82,25,57,56),(82,25,57,52),(82,25,70,68),(82,25,73,63),(82,25,57,52)]),
 ("images/collections/inn-dining/dinner/elis","elis","cup pet-reach lift-lulu soothe-lulu listen eat",[(83,24,79,49),(83,24,63,64),(84,24,77,57),(84,24,75,58),(84,24,74,60),(84,24,64,37)]),
 ("images/collections/inn-dining/dinner/celia","celia","eat smile listen tease laugh cup",[(74,22,56,36),(74,22,54,54),(74,22,70,72),(73,23,65,61),(73,23,68,73),(73,22,66,73)]),
 ("images/collections/inn-dining/lilia-reaction/lilia-relief","lilia","watch-left watch-center reflect share listen-evening relief",[(72,21,80,73),(73,21,80,73),(77,21,80,73),(82,21,82,73),(82,21,82,73),(82,24,82,73)]),
 ("ch01-spatial-v1/celia-plain-v4","celia","stand-smile greet turn",[(75,16,75,62),(67,17,40,38),(79,16,90,51)]),
 ("images/collections/inn-dining/dinner/landlady","landlady","offer speak look-right",[(80,20,80,69),(72,20,63,68),(85,20,90,68)]),
]
FPS, COUNT = 24, 72
# Source-pixel eye centres, half widths and slope, traced on open-eye drawings.
EYES={
 ("fiona","surprise"):[(251,69,8,-.12),(273,71,4,-.14)],
 ("mina","tease"):[(213,82,7,-.32),(242,72,9,-.34)],
 ("serena","ponder"):[(239,73,4,-.10),(266,69,9,-.12)],
 ("lilia","share"):[(269,60,8,-.10),(290,59,3,-.12)],
 ("celia","tease"):[(216,82,5,-.34),(235,75,7,-.36)],
}
def blink_map(xx,yy,eyes,amount):
    shift=np.zeros_like(xx)
    for cx,cy,r,slope in eyes:
        x=(xx-cx)/r
        y=yy-cy-slope*(xx-cx)
        # Map the original upper lash into the lowered lid. The outside skin
        # absorbs the displacement smoothly, leaving brow and face contour fixed.
        across=np.maximum(0,1-x*x)**.7
        centre=2.0*amount
        weight=np.maximum(0,1-np.abs(y-centre)/np.where(y<centre,10,5))**1.3
        shift+=amount*4.8*across*weight
    return shift
def build(args):
    sheet, actor, action, cell, pivots = args
    src=ROOT/"assets"/(sheet+".png")
    with Image.open(src) as atlas:
        w,h=atlas.width//3,atlas.height//2
        x,y=cell%3*w,cell//3*h
        rgba=np.array(atlas.crop((x,y,x+w,y+h)).convert("RGBA"))
    # Interpolate premultiplied colors to keep fine transparent hair edges clean.
    alpha=rgba[:,:,3:4].astype(np.float32)/255
    surface=rgba.copy()
    surface[:,:,:3]=np.rint(surface[:,:,:3]*alpha).astype(np.uint8)
    hx,hy,kx,ky=pivots
    yy,xx=np.mgrid[:h,:w].astype(np.float32)
    X,Y=xx*160/w,yy*160/h
    def influence(x,y,rx,ry):
        return np.exp(-((X-x)/rx)**2-((Y-y)/ry)**2)
    torso=influence(hx,hy+27,20,30)
    head=influence(hx,hy,22,21)
    hand=influence(kx,ky,15,14)
    hair=influence(hx+(10 if actor in ["serena","celia","elis"] else -12),hy+24,13,21)
    active=action in ("eat","sip","cup","lower","reach","lift-lulu","soothe-lulu","crumb","offer")
    target=OUT/actor/(action+".webm")
    target.parent.mkdir(exist_ok=True,parents=True)
    cmd=[imageio_ffmpeg.get_ffmpeg_exe(),"-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgba","-s",f"{w}x{h}","-r",str(FPS),"-i","-","-c:v","libvpx-vp9","-threads","2","-row-mt","1","-cpu-used","5","-b:v","0","-crf","21","-pix_fmt","yuva420p","-auto-alt-ref","0",str(target)]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as encoder:
        for i in range(COUNT):
            phase=i*2*np.pi/COUNT
            breath=np.sin(phase)
            beat=np.sin(phase/2)**4
            if action=="laugh": beat*=.72+.28*np.cos(3*phase)
            tilt=1.1 if action in ("inspect","ponder","listen","bashful","relief") else .45
            glance=-1 if action in ("watch-left","glance","inspect","turn") else 1
            dx=.22*breath*torso+glance*tilt*beat*head+.55*np.sin(phase-.3)*hair
            dy=-.58*breath*torso+(1.15 if action in ("laugh","bashful","ponder","inspect","listen") else -.48)*beat*head
            if action=="nod":
                dy+=2.6*beat*head
                dx+=.6*beat*head
            if active:
                dx+=(1.9 if action in ("reach","pet-reach") else .78)*beat*hand
                dy+=(2.2 if action=="lower" else -2.0)*beat*hand
            map_x=xx-dx.astype("f")*w/160
            map_y=yy-dy.astype("f")*h/160
            eyes=EYES.get((actor,action))
            if eyes and 37<=i<=42:
                map_y-=blink_map(map_x,map_y,eyes,(0,.55,1,.90,.45,0)[i-37])
            out=cv2.remap(surface,map_x,map_y,cv2.INTER_LINEAR)
            a=out[:,:,3:4].astype("f")
            out[:,:,:3]=np.clip(out[:,:,:3]*(255/np.maximum(a,1)),0,255).astype("uint8")
            encoder.stdin.write(out.tobytes())
        encoder.stdin.close()
        if encoder.wait():raise RuntimeError(str(target))
    return dict(actor=actor,action=action,atlas=sheet.split("/")[-1],source=str(src.relative_to(ROOT).as_posix()),frame=cell,clip=str(target.relative_to(OUT).as_posix()),fps=FPS,frames=COUNT,loop=True)

if __name__=="__main__":
    cv2.setNumThreads(1)
    tasks=[(s,a,k,i,p[i]) for s,a,keys,p in SHEETS for i,k in enumerate(keys.split())]
    tasks.append(("images/collections/inn-dining/dinner/celia","celia","nod",2,(74,22,70,72)))
    if "--nod" in sys.argv: tasks=tasks[-1:]
    if "--eyes" in sys.argv:
        tasks=[t for t in tasks if (t[1],t[2]) in EYES]
    with ThreadPoolExecutor(max_workers=5) as pool: entries=list(pool.map(build,tasks))
    if "--nod" in sys.argv:
        entries=[e for e in json.loads((OUT/"manifest.json").read_text()) if e["action"]!="nod"]+entries
    if "--eyes" not in sys.argv: (OUT/"manifest.json").write_text(json.dumps(entries,indent=2))
    print(len(entries),"clips")
