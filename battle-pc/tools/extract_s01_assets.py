"""Deterministic crops and alpha cleanup requested for the S01 asset kit.

No generative repainting: original image_gen PNGs and supplied sheets are retained.
Run from any directory with Pillow installed. Rectangles use the original sheet pixels.
"""
from pathlib import Path
import hashlib
import json
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/images/collections/tactical-battle/v2'
SHEETS = ROOT.parent / 'docs/s01-reference/characters'
OUT.mkdir(parents=True, exist_ok=True)
manifest = {'version': 2, 'status': 'implemented-reference-derived', 'assets': []}

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def record(name, source, method, **extra):
    manifest['assets'].append({'name': name, 'source': str(source.relative_to(ROOT.parent)).replace('\\', '/'), 'sourceSha256': sha(source), 'method': method, **extra})

def clean_alpha(im, cutoff=12, opaque=240):
    im=im.convert('RGBA')
    im.putalpha(im.getchannel('A').point(lambda a: 0 if a<=cutoff else 255 if a>=opaque else round((a-cutoff)*255/(opaque-cutoff))))
    bbox=im.getchannel('A').getbbox()
    if bbox is None:
        raise ValueError('Empty cutout')
    return im.crop(bbox), bbox

# Large portrait regions deliberately exclude every caption/name/statistic.
# All sources are 1672x941 except Fiona/Celia; coordinates are scaled from that reference.
portraits = {
 'lilia': (190, 0, 465, 480), 'serena': (185, 0, 465, 480),
 'mina': (180, 0, 465, 480), 'elis': (180, 0, 477, 480),
 'fiona': (20, 20, 375, 452), 'celia': (184, 0, 495, 458),
}
for name, box in portraits.items():
    source=SHEETS/f'{name}.png'
    im=Image.open(source).convert('RGB')
    rect=tuple(round(v*(im.width/1672 if i%2==0 else im.height/941)) for i,v in enumerate(box))
    crop=im.crop(rect)
    crop.save(OUT/f'portrait-{name}.png')
    crop.save(OUT/f'portrait-{name}.webp', quality=95)
    record(f'portrait-{name}', source, 'sheet-crop-no-upscale', rect=rect, output=f'portrait-{name}.webp', size=crop.size)

for name in ['lilia','fiona','mina','serena','elis','celia','wolf']:
    source=OUT/f'unit-{name}-source.png'
    im, bbox=clean_alpha(Image.open(source))
    im.thumbnail((620,800), Image.Resampling.LANCZOS)
    # Tight alpha canvas: pixel-center anchor metadata is specified separately in art.ts.
    im.save(OUT/f'unit-{name}.png')
    im.save(OUT/f'unit-{name}.webp', quality=94, method=6)
    ref=SHEETS/f'{name}.png' if name!='wolf' else ROOT.parent/'docs/s01-reference/concept.png'
    record(f'unit-{name}',source,'imagegen-reference-remake-alpha-trim',reference=str(ref.relative_to(ROOT.parent)).replace('\\','/'),referenceSha256=sha(ref),alphaCutoff=12,rect=bbox,output=f'unit-{name}.webp',size=im.size)

props=Image.open(OUT/'farm-props-source.png')
for index,name in enumerate(['wheat','fence','cart','tree','barn','tools']):
    x=index%3;y=index//3
    box=(round(x*props.width/3),round(y*props.height/2),round((x+1)*props.width/3),round((y+1)*props.height/2))
    # The generated kit has faint semi-transparent scenery residue (<180 alpha).
    # Remove only the low-alpha residue; do not chroma-key white flowers/stone.
    im, bbox=clean_alpha(props.crop(box),180,240)
    im.thumbnail((620,620),Image.Resampling.LANCZOS)
    im.save(OUT/f'prop-{name}.png')
    im.save(OUT/f'prop-{name}.webp',quality=94,method=6)
    record(f'prop-{name}',OUT/'farm-props-source.png','atlas-crop-alpha-cleanup',rect=box,alphaCutoff=180,output=f'prop-{name}.webp',size=im.size)

(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

# A contact sheet for visual QA over opaque colors, not used by the game.
contact=Image.new('RGB',(1400,820),'#d6dfdc');draw=ImageDraw.Draw(contact)
names=['lilia','fiona','mina','serena','elis','celia','wolf']
for i,name in enumerate(names):
    unit=Image.open(OUT/f'unit-{name}.png');unit.thumbnail((185,310),Image.Resampling.LANCZOS)
    contact.paste(unit,(i*200+(200-unit.width)//2,330-unit.height),unit)
    draw.text((i*200+20,340),name,fill='#233450')
    if name!='wolf':
        portrait=Image.open(OUT/f'portrait-{name}.png');portrait.thumbnail((150,220),Image.Resampling.LANCZOS)
        contact.paste(portrait,(i*200+25,370))
for i,name in enumerate(['wheat','fence','cart','tree','barn','tools']):
    prop=Image.open(OUT/f'prop-{name}.png');prop.thumbnail((180,180),Image.Resampling.LANCZOS)
    contact.paste(prop,(i*220+20,810-prop.height),prop)
contact.save(ROOT/'evidence/s01-art-v2/asset-contact-sheet.png')
print(f'Wrote {len(manifest["assets"])} assets with source hashes and crop rectangles')
