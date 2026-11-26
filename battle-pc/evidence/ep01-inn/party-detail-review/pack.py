from pathlib import Path
from PIL import Image, ImageChops
import json
root=Path('../../..')
rows=json.loads(Path('poses.json').read_text())
for start in range(0,24,6):
    atlas=Image.new('RGBA',(3072,2048))
    for row in rows[start:start+6]:
        key=row['key']
        im=Image.open('frames/'+key+'.png').convert('RGBA')
        assert im.size==(1024,1024)
        if key!='lilia-armored-0':
            base=Image.open('references/'+key+'-2x.png').convert('RGBA')
            assert not ImageChops.difference(im.getchannel('A'),base.getchannel('A')).getbbox(),key
            box=tuple(x*2 for x in row['box'])
            assert ImageChops.difference(im.crop(box).convert('RGB'),base.crop(box).convert('RGB')).getbbox(),key
        i=row['frame']
        atlas.paste(im,(i%3*1024,i//3*1024))
    path=root/'assets/images/characters'/row['who']/'actions'/(row['fn']+'-hd.webp')
    atlas.save(path,lossless=True,method=2)
    assert Image.open(path).size==atlas.size
    print(path,path.stat().st_size)
