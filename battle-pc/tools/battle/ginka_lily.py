"""Offline silver lily compositor. Input = clean A movie (not the UI recording).
python tools/battle/ginka_lily.py path/to/Ginka-Ryusei-A-Cut.mp4 result.mp4
Requires av, numpy, opencv-python, imageio-ffmpeg. No runtime GPU or extra layer.
"""
import argparse
from math import cos, sin, pi, exp
from pathlib import Path
import subprocess
import av
import cv2
import imageio_ffmpeg
import numpy as np


# Time in seconds relative to the sword impact. Space in fractions of frame,
# except stroke radii in pixels on the reference 1280 x 720 canvas.
IMPACT = 131 / 24
CENTER = (.600, .640)
DIAMETER = .105
OPEN = .08
HOLD = .09
RELEASE = OPEN + HOLD
DURATION = .75
PETALS, CHIPS, SILVER, GOLD = 6, 12, 28, 15
BRIGHTNESS, VELOCITY = 1., 1.
ARROW_RADIUS, BLADE_RADIUS, AFTERGLOW = 1.55, 2.8, .31
# C03: keep the outline feathery and let the spark outlive the stamens.
RIM_LIGHT = .28
BLOOM_TURN = 5 * pi / 180
CORE_LIGHT, CORE_TAIL = .96, .14
FPS = 48


def ease(u):
    u = np.clip(u, 0, 1)
    return u * u * (3 - 2 * u)


def glow(rgb, x, y, radius, color):
    # Local, soft light with a shoulder. Keep texture even at peak brightness.
    h, w = rgb.shape[:2]
    l, r = max(0, int(x-3*radius)), min(w, int(x+3*radius)+1)
    t, b = max(0, int(y-3*radius)), min(h, int(y+3*radius)+1)
    if r <= l or b <= t:
        return
    yy, xx = np.mgrid[t:b,l:r].astype('f')
    falloff = np.exp(-((xx-x)**2 + (yy-y)**2) / (radius*radius))
    area = rgb[t:b,l:r]
    area += (1-area) * falloff[...,None] * np.clip(np.array(color,'f')*BRIGHTNESS,0,1)


def trails(rgb, x, y, t):
    # Reconstructed from A playtest frames 341-343. Both curved spines
    # share their origin and tangent angles with the original crossing.
    yy, xx = np.indices(rgb.shape[:2], dtype='f')
    xx -= x
    yy -= y
    for blade, angle, width, tint in (
            (False, -.36, ARROW_RADIUS, (.99,.57,.115)),
            (True, .83, BLADE_RADIUS, (.47,.78,1.))):
        u = xx*cos(angle) + yy*sin(angle)
        v = yy*cos(angle) - xx*sin(angle)
        peak = exp(-(t/.073)**2)
        if blade:
            # The silver stroke meets the arrow on its way down.
            advance = (t+.021)*7900
            bend = -.00017*u**2 + t*65*np.tanh(u/180)
            taper = ease((u+435)/350)*ease((550-u)/380)
            ramp = ease((t+.124)/.113)
        else:
            advance = (t+.305)*3560
            bend = .000021*u**2
            taper = ease((u+930)/610)*ease((730-u)/550)
            ramp = ease((t+.455)/.21)
        taper *= ease((advance-u+45)/85)
        power = ramp*(1-ease((t+.012)/AFTERGLOW))
        radius = width*(.25+.75*taper)*(1+.65*peak)
        dist = (v-bend)/radius
        aura = (.52*np.exp(-.15*dist**2) + .28*np.exp(-.009*dist**2)
                + .12*np.exp(-.0016*dist**2))
        # Wisps of reflected light separate gently from the core.
        for j in (-1,1):
            offset = j*(.8+3*np.sin(u/155+t*5+j)**2)
            aura += .18*np.exp(-((dist-offset)/.48)**2)
        core = 1.95*np.exp(-dist**2)
        light = (aura[...,None]*np.array(tint,'f') +
                 core[...,None]*np.array((.88,.97,1.) if blade else (1.,.87,.51),'f'))
        rgb += (1-rgb)*(1-np.exp(-light*(taper*power*BRIGHTNESS)[...,None]))
        rng = np.random.default_rng(79+blade)
        for i in range(34):
            along = rng.uniform(-820,530)+t*rng.uniform(360,1100)
            across = rng.normal()*rng.uniform(2,15)+along**2*(-.00017 if blade else .000021)
            px = x+along*cos(angle)-across*sin(angle)
            py = y+along*sin(angle)+across*cos(angle)
            if along < advance and 0 <= int(py) < len(rgb) and 0 <= int(px) < len(rgb[0]):
                k = power*taper[int(py),int(px)]*(.6+.38*sin(i+t*28))
                glow(rgb,px,py,rng.uniform(.9,2.6),np.array(tint)*k)


def petal(rgb, x, y, length, angle, opening, roll, alpha, seed, edge_light):
    """Project a cupped petal, with a turned-back tip and a translucent rim."""
    if alpha <= .001 or length < 1:
        return
    # Surface coordinates from throat to tip and across the blade. The rear
    # petals stand up, the front tier bows toward the viewer then falls away.
    samples = max(48, int(5*length))
    s = np.linspace(0,1,samples,dtype='f')[:,None]
    u = np.linspace(-1,1,samples//2,dtype='f')[None,:]
    arch = np.sin(pi*s).clip(0)
    lateral = cos(angle)
    width = (.302+.021*cos(seed*pi))*arch**.73*(.95+.104*s)
    width *= (.55+.45*opening)*(1+.025*np.sin(14*s+seed))
    cup = .43*arch+.18*s - .35*s**5
    twist = roll + .18*sin(seed*4)*s + .16*s**3
    cross = width*u
    ridge = width*(.28*u*u - .065*np.exp(-12*u*u))
    side = cross*np.cos(twist) - ridge*np.sin(twist)
    side += .032*arch*sin(seed*2.8)
    height = cup + cross*np.sin(twist) + ridge*np.cos(twist)
    axis = (.29+.71*opening)*(1.14*s-.135*s**9)
    axis = axis + .055*arch*(1-u*u)
    # A slight upward view into the corolla. The outer lip curves toward
    # the ground on both sides, with a fine hook at its very end.
    px = 1.066*(axis*cos(angle)-side*sin(angle))
    py = .928*(axis*sin(angle)+side*cos(angle)) - .22*height
    py += lateral**2*(.39*s**7 - .137*s**22)*opening
    # Curl the outer pairs and tilt the back tier slightly into the light.
    py -= .135*s*max(0.,-sin(angle))*lateral**2
    px += .047*s**6*lateral + .032*s**3*sin(seed*1.85)
    py += .054*arch*sin(seed*2.7)

    surface = np.stack(np.broadcast_arrays(px,py,height),axis=-1)
    normal = np.cross(np.gradient(surface,axis=0),np.gradient(surface,axis=1))
    normal /= np.maximum(1e-10,np.linalg.norm(normal,axis=-1,keepdims=True))
    sun = np.abs(normal @ np.array([.32,-.58,.75],'f'))
    # Broad silk highlights, cool reflected sky on the backs, warm deep throat.
    throat = np.exp(-s*4.8)
    veins = (.5+.5*np.cos(18*u+1.9*np.sin(4*s)*u))**7
    value = (.813+.161*sun + .066*arch - .054*u*u - .014*veins
             - .039*np.exp(-110*u*u) - .26*throat
             + .082*np.abs(u)**10 + .053*np.exp(-((s-.61)/.20)**2)
             - .078*ease((s-.74)/.22) + .090*ease((s-.957)/.043))
    tint = np.stack([value+.028+.118*throat, value+.009+.098*throat,
                     value+.061-.076*throat],axis=-1).clip(0,1)

    # Splat subpixel samples into a local 2x buffer. Filter premultiplied
    # colors so the rolled edge blends into the light behind it.
    left = max(0,int(x+px.min()*length)-6)
    top = max(0,int(y+py.min()*length)-6)
    right = min(rgb.shape[1],int(x+px.max()*length)+7)
    bottom = min(rgb.shape[0],int(y+py.max()*length)+7)
    h, w = bottom-top, right-left
    if min(h,w) <= 0:
        return
    ix = ((px*length+x-left)*2).astype(int)
    iy = ((py*length+y-top)*2).astype(int)
    valid = (ix>=0)&(iy>=0)&(ix<2*w)&(iy<2*h)
    key = (iy*2*w+ix)[valid]
    def gather(v=None):
        return np.bincount(key, v, minlength=4*w*h).reshape(h*2,w*2).astype('f')
    coverage = gather()
    colors = np.stack([gather(tint[:,:,i][valid]) for i in range(3)],axis=-1)
    colors /= np.maximum(1,coverage[...,None])
    buf = cv2.GaussianBlur(np.dstack([colors,coverage.clip(0,1)]),(0,0),1.24)
    buf = cv2.resize(buf,(w,h),interpolation=cv2.INTER_AREA)
    mask = buf[:,:,3:4]
    region = rgb[top:bottom,left:right]
    soft = cv2.GaussianBlur(mask,(0,0),max(1.,length*.046))[...,None]
    region *= 1 - soft*alpha*.213
    region += (buf[:,:,:3]-region*mask)*alpha*.938
    region += (1-region)*soft*alpha*.07
    if edge_light > 0:
        # Confine the silver light to the silhouette, preserving the vein shadows.
        tight = cv2.GaussianBlur(mask, (0,0), 1.35)[...,None]
        fringe = 4*tight*(1-tight) + 1.55*soft*(1-soft)
        region += (1-region)*np.array([.82,.92,1.],'f')*np.clip(
            fringe*alpha*edge_light, 0, 1)


def pollen(rgb, x, y, radius, t):
    amount = ease(t/OPEN)*(1-ease((t-RELEASE)/.05))
    if amount <= 0:
        return
    # Fine curved filaments rise out of the throat. Soft gold anthers.
    r = int(radius)+2
    cx, cy = round(x), round(y)
    region = rgb[cy-r:cy+r,cx-r:cx+r]
    if region.shape[:2] != (2*r,2*r):
        return
    k = 4
    layer = np.zeros((2*r*k,2*r*k,4),'f')
    center = np.array([r,r])
    for i,(dx,dy) in enumerate([(-.226,-.345),(.125,-.49),(-.14,-.506),
                                (.241,-.372),(.012,-.607),(-.045,-.405)]):
        v = np.linspace(0,1,25)[:,None]
        tip = radius*amount*np.array([dx,dy])
        curve = center + tip*v - v*(1-v)*radius*[dx*.72,.17]
        cv2.polylines(layer,[np.int32(curve*k)],False,(.68,.57,.36,1),3)
        cv2.ellipse(layer,tuple(np.int32((center+tip)*k)),(7,13),dx*132,0,360,
                    (.70,.55,.37,1) if i!=4 else (.85,.70,.48,1),-1)
    layer = cv2.resize(layer,(2*r,2*r),interpolation=cv2.INTER_AREA)
    layer = cv2.GaussianBlur(layer,(0,0),.65)
    region += amount*(layer[:,:,:3]-layer[:,:,3:]*region)


def platinum_core(rgb, x, y, t):
    # The last spark stays at the crossing as the petals separate.
    tail = 1-ease((t-RELEASE)/CORE_TAIL)
    strength = CORE_LIGHT*ease(t/(OPEN*.72))*tail
    if strength <= 0:
        return
    glow(rgb,x,y,16.,np.array([.55,.39,.14])*strength)
    glow(rgb,x,y,8.,np.array([.96,.77,.34])*strength)
    glow(rgb,x,y,3.9,np.array([1.,1.,.94])*strength)


def bloom(frame,t):
    if t < -.455 or t >= DURATION:
        return frame
    rgb = frame.astype('f')/255.
    x, y = CENTER[0]*rgb.shape[1], CENTER[1]*rgb.shape[0]
    radius = DIAMETER*rgb.shape[1]/2
    if t < AFTERGLOW:
        trails(rgb,x,y,t)
    light = exp(-(t/.037)**2)
    halo = ease((t+.015)/OPEN)*(1-ease((t-RELEASE)/.19))
    glow(rgb,x,y,radius*1.23,(.48*light+.22*halo,.42*light+.21*halo,.28*light+.25*halo))
    glow(rgb,x,y,19,(light,light,.87*light))
    if t <= 0:
        return np.rint(rgb*255).astype('uint8')

    rng = np.random.default_rng(172)
    # Six independent trajectories. Air drag slows the initial sweep,
    # then gravity takes over. Depth modulates projected size and focus.
    # A single angular offset keeps the six petals together as they unfurl.
    turn = BLOOM_TURN*(ease((t-.018)/(OPEN+.009))-.68)
    edge_light = RIM_LIGHT*ease(t/OPEN)*(1-ease((t-RELEASE)/.12))
    layers = [*range(0,PETALS,2), *range(1,PETALS,2)]
    for i in range(PETALS+CHIPS):
        large = i < PETALS
        seed = layers[i] if large else i % PETALS
        theta = -1.69+seed*2*pi/PETALS+rng.uniform(-.11,.11)
        depth = rng.uniform(-.78,.88)
        delay = rng.uniform(0,.019)
        opening = ease((t-delay)/(OPEN-delay))
        age = max(0,t-RELEASE-delay)
        travel = (1-exp(-5.1*age))*VELOCITY
        fade = 1-ease((t-RELEASE-.119)/(DURATION-RELEASE-.119-rng.uniform(0,.145)))
        if not large:
            theta += rng.uniform(-1.6,1.6)
            fade *= ease(age/.055)
        speed = rng.uniform(144,316)*(1+.33*depth)
        # Blade is moving screen left and down, with a few pieces escaping right.
        dx = speed*(cos(theta)-.69)+rng.uniform(-43,43)
        dy = speed*(sin(theta)*.78+.25)+rng.uniform(-45,45)
        # Lilia's face moves left as she lands. Keep the updraft below her chin.
        if -350 < dx < -60:
            dy = max(-72., dy)
        px = x+travel*dx
        py = y+travel*dy+215*age**2
        spin = rng.uniform(-5,5)
        angle = -pi/2 + seed*2*pi/PETALS + .039*sin(seed*3.4)
        angle += .12*(opening-1)+spin*age+.46*travel + turn*(1-travel)
        roll = (.044*sin(seed)+age*rng.uniform(6,14)) * (-1)**seed
        size = radius*rng.uniform(1.016,1.081) if large else rng.uniform(13,32)
        size *= (1+depth*travel)* (1-.44*travel)
        petal(rgb,px,py,size,angle,opening,roll,fade*ease(t/.04),seed,
              edge_light if large else 0.)
    pollen(rgb,x,y,radius,t)
    platinum_core(rgb,x,y,t)

    rng = np.random.default_rng(173)
    for i in range(SILVER+GOLD):
        age = t-RELEASE-rng.uniform(-.033,.05)
        theta = rng.uniform(0,2*pi)
        speed = rng.uniform(125,470)
        travel = VELOCITY*speed*(1-exp(-6*age))
        px = x+travel*(cos(theta)-.65)
        py = y+travel*(.71*sin(theta)+.17)+94*age**2
        tint = np.array((.76,.91,1) if i<SILVER else (1,.68,.21))
        strength = ease(age/.04)*(1-ease(age/rng.uniform(.22,.42)))
        r = rng.uniform(1.6,4.0)
        if strength > 0:
            glow(rgb,px,py,3*r,tint*.68*strength)
            glow(rgb,px,py,r,tint*strength)
    return np.rint(rgb*255).astype('uint8')


def render(source, dest):
    # 2 FX samples for each 24 fps source frame. Preserve camera timing
    # and copy the AAC track verbatim, including its original priming.
    with av.open(str(source)) as movie:
        video = movie.streams.video[0]
        if (video.width,video.height) != (1280,720):
            raise ValueError('Expected the 1280x720 A cut')
        command = [imageio_ffmpeg.get_ffmpeg_exe(), '-loglevel','error','-n',
                   '-f','rawvideo','-pix_fmt','yuv420p','-s','1280x720','-r',str(FPS),
                   '-i','pipe:0','-i',str(source),'-map','0:v','-map','1:a',
                   '-c:a','copy','-c:v','libx264','-preset','fast','-crf','14',
                   '-movflags','+faststart',str(dest)]
        with subprocess.Popen(command,stdin=subprocess.PIPE) as encoder:
            for i, frame in enumerate(movie.decode(video=0)):
                if abs(frame.time-i/24) > .0001:
                    raise ValueError('Expected 24 fps source')
                for j in range(FPS//24):
                    t = frame.time+j/FPS-IMPACT
                    if -.455 <= t < DURATION:
                        result = bloom(frame.to_ndarray(format='rgb24'),t)
                        yuv = cv2.cvtColor(result,cv2.COLOR_RGB2YUV_I420)
                    else:
                        yuv = frame.to_ndarray(format='yuv420p')
                    encoder.stdin.write(yuv.tobytes())
            encoder.stdin.close()
            if encoder.wait():
                raise RuntimeError("Encoding failed")


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source',type=Path)
    cli.add_argument('dest',type=Path)
    args = cli.parse_args()
    render(args.source,args.dest)