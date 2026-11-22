"""Editable SVG components reconstructed from the concept's navy/gold visual language."""
from pathlib import Path
import json
OUT=Path(__file__).resolve().parents[1]/'assets/images/collections/tactical-battle/v2'
OUT.mkdir(parents=True,exist_ok=True)

def svg(name,body,view='0 0 200 200'):
    aspect=' preserveAspectRatio="none"' if name=='hp-frame' else ''
    (OUT/f'{name}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}"{aspect} fill="none">{body}</svg>\n',encoding='utf-8')

for name,color,light in [('panel-frame','#c3a46c','#f5dfaa'),('card-frame','#b89c69','#ffdf9e'),('selected-frame','#5aa8ef','#e3f6ff')]:
    corners=''
    ornament=f'''<g stroke="{light}" stroke-width="1.3" stroke-linecap="round">
      <path d="M5 31C6 21 12 19 18 18S25 10 27 5M8 26C16 23 23 16 25 8M10 10C3 4 4 18 17 17C17 7 9 4 10 10Z"/>
      <path d="M5 20C1 13 4 9 8 12M20 5C13 1 9 4 12 8M18 18L24 24"/>
      <path d="M22 13Q27 9 31 10Q29 15 22 13ZM13 22Q9 27 10 31Q15 29 13 22Z" fill="{color}"/>
      <circle cx="19" cy="19" r="2" fill="{light}"/>
    </g>'''
    for x,y,rotation in [(0,0,0),(200,0,90),(200,200,180),(0,200,270)]:
        corners+=f'<g transform="translate({x} {y}) rotate({rotation})">{ornament}</g>'
    body=f'''<path d="M31 5H169Q177 5 181 12L188 19Q195 23 195 31V169Q195 177 188 181L181 188Q177 195 169 195H31Q23 195 19 188L12 181Q5 177 5 169V31Q5 23 12 19L19 12Q23 5 31 5Z" stroke="{color}" stroke-width="2"/>
    <path d="M31 9H169M191 31V169M169 191H31M9 169V31" stroke="{light}" stroke-width=".7" opacity=".7"/>{corners}'''
    svg(name,body)

svg('command-frame','''<defs><linearGradient id="p" x2="0" y2="1"><stop stop-color="#f7f2e9"/><stop offset=".5" stop-color="#ded8ce"/><stop offset="1" stop-color="#bdb7b3"/></linearGradient></defs>
<path d="M23 3H277L297 35L277 67H23L3 35Z" fill="url(#p)" stroke="#e7ca8f" stroke-width="2"/>
<path d="M26 7H274L291 35L274 63H26L9 35Z" stroke="#5e5d69" stroke-width="1"/>
<path d="M13 35l9-6-3 6 3 6ZM287 35l-9-6 3 6-3 6Z" fill="#9c8051"/>''','0 0 300 70')
svg('crest','''<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#fff1c5"/><stop offset="1" stop-color="#b58d53"/></linearGradient></defs>
<path d="M32 4C18 18 23 26 28 35C21 19 9 17 7 29C5 40 20 42 24 37L27 43H20V48H28L23 56L32 61L41 56L36 48H44V43H37L40 37C44 42 59 40 57 29C55 17 43 19 36 35C41 26 46 18 32 4Z" fill="url(#g)" stroke="#f4dca5" stroke-width="1"/>''','0 0 64 64')
svg('rose','''<path d="M32 3L42 11L54 12L55 25L62 34L53 43L51 55L38 55L28 62L19 53L7 50L9 37L3 27L13 19L16 7L28 9Z" fill="#532e4a" stroke="#d5b4be" stroke-width="2"/>
<path d="M34 16C49 19 48 35 41 41C39 53 23 49 19 39C9 29 20 16 29 19C36 12 47 24 39 31C34 38 24 32 28 27C32 21 40 30 32 32M19 39Q27 42 32 37M41 41Q37 35 39 31" stroke="#f0b1c6" stroke-width="3"/>''','0 0 64 64')

icons={
 'sword':'M43 5L49 11L24 37L18 31Z M14 27L28 41 M19 36L8 47 M5 45L11 51',
 'shield':'M28 5L47 13V28Q43 44 28 53Q13 44 9 28V13Z M28 12V45 M16 20H40',
 'bow':'M15 6Q53 27 15 50L26 28Z M12 28H48 M40 21L48 28L40 35',
 'staff':'M30 20L17 51 M33 5L36 14L45 18L35 23L31 33L26 23L17 19L27 14Z',
 'heal':'M27 6V48 M10 23H44 M27 6L22 11 M27 6L32 11 M27 48L22 43 M27 48L32 43',
 'move':'M20 7L39 11L34 29L44 39L42 47H11Q5 42 10 37L20 31Z M19 18L36 22 M15 47H43',
 'wait':'M14 7H42 M14 49H42 M18 7Q15 20 28 28Q41 36 38 49 M38 7Q41 20 28 28Q15 36 18 49 M22 43L28 36L34 43Z',
 'skill':'M28 4L34 22L51 28L34 34L28 52L22 34L5 28L22 22Z',
}
for name,path in icons.items():
    svg('icon-'+name,f'<path d="{path}" stroke="#e9d8b4" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>','0 0 56 56')
svg('hp-frame','<rect x="1" y="1" width="118" height="12" rx="5" fill="#12293a" stroke="#ddcc9c"/><path d="M5 4H115" stroke="#f2e5c4" opacity=".6"/>','0 0 120 14')
print('Wrote reusable SVG frames, crests, role/command icons and HP frame')
registry=OUT/'manifest.json'
if registry.exists():
    data=json.loads(registry.read_text(encoding='utf-8'))
    data['uiAssets']=[{'name':p.stem,'output':p.name,'method':'editable-svg-reconstruction','reference':'docs/s01-reference/concept.png','generator':'battle-pc/tools/build_s01_ui.py'} for p in sorted(OUT.glob('*.svg'))]
    registry.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
