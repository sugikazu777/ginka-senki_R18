"""Build the user-provided S01 BGM loop and short seam auditions."""
from pathlib import Path
import argparse, hashlib, json, subprocess, wave
import av
import imageio_ffmpeg
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/s01-bgm'
QA = ROOT / 'evidence/s01-bgm'
RATE = 48000
START, END, BEAT = 5.429, 170.0, .448

def wav(path, samples):
    with wave.open(str(path), 'wb') as f:
        f.setnchannels(2); f.setsampwidth(2); f.setframerate(RATE)
        f.writeframes((np.clip(samples, -1, 1).T * 32767).round().astype('<i2').tobytes())

def build(source):
    OUT.mkdir(exist_ok=True); QA.mkdir(exist_ok=True)
    converter = av.AudioResampler(format='fltp', layout='stereo', rate=RATE)
    chunks = []
    with av.open(str(source)) as container:
        for frame in container.decode(audio=0):
            chunks.extend(f.to_ndarray() for f in converter.resample(frame))
        chunks.extend(f.to_ndarray() for f in converter.resample(None))
    audio = np.concatenate(chunks, axis=1)
    segment = audio[:, round(START*RATE):round(END*RATE)]
    reports = []
    for beats in (1, 2):
        fade = round(beats * BEAT * RATE)
        result = segment.copy()
        # Complementary gain avoids a correlated-signal boost at the join.
        ramp = np.linspace(0, 1, fade)
        result[:, -fade:] = segment[:, -fade:]*(1-ramp) + segment[:, :fade]*ramp
        # First playback starts at START. Subsequent loops skip the head already
        # heard during the crossfade, continuing at START + crossfadeSeconds.
        audition = np.concatenate([result[:, -8*RATE:], result[:, fade:fade+8*RATE]], axis=1)
        wav(QA / f'seam-{beats}-beat.wav', audition)
        report = {'beats': beats, 'crossfadeSeconds': fade/RATE,
                  'loopStartSeconds': fade/RATE, 'loopEndSeconds': result.shape[1]/RATE,
                  'peak': float(np.max(np.abs(result))),
                  'boundaryStep': float(np.max(np.abs(result[:, -1]-result[:, fade])))}
        reports.append(report)
        if beats == 2:
            temp = QA / 'loop-master.wav'; wav(temp, result)
            subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-y', '-v', 'error', '-i', str(temp),
                            '-c:a', 'libvorbis', '-q:a', '6', str(OUT/'ginka-kaze-loop.ogg')], check=True)
    metadata = {'title':'銀花、風に立つ', 'sourceFile':source.name,
                'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),
                'sourceDurationSeconds':audio.shape[1]/RATE,
                'sourceStartSeconds':START, 'sourceEndSeconds':END,
                'estimatedBpm':60/BEAT, 'sampleRate':RATE,
                'selected':reports[1], 'auditions':reports}
    (OUT/'loop.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(metadata,ensure_ascii=False,indent=2))

if __name__ == '__main__':
    p=argparse.ArgumentParser();p.add_argument('source',type=Path);build(p.parse_args().source)
