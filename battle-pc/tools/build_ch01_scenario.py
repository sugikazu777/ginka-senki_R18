"""Lossless source-line mapping and deterministic executable ADV conversion."""
from pathlib import Path
import re,json,hashlib
ROOT=Path(__file__).resolve().parents[1]
src=ROOT.parent/'docs/ch01-source/ginka_ch01_adv_scenario_draft2.md'
names={'リリア':'lilia','フィオナ':'fiona','ミーナ':'mina','セレナ':'serena','エリス':'elis','セリア':'celia','ルル':'lulu','ハンス':'hans','ゴブリン':'goblin','【プレイヤー名】':'player'}
sections={k:[] for k in ['scene1','optional','scene2','scene3','round2','round3']}
bg={'scene1':'dining','optional':'courtyard','scene2':'street','scene3':'field','round2':'field','round3':'field'}
music={'scene1':'morning','optional':'morning','scene2':'town','scene3':'ominous','round2':'battle','round3':'battle'}
section=None;speaker=None;direction='';expr='neutral';meta=False;records=[]
def expression(s):
 for key,words in [('blush','照れ 赤く 赤くし ニヤニヤ'),('surprise','驚 慌て 目を丸 息を呑 はっと'),('smile','笑 穏やか ほっと 無邪気 嬉 輝か 明るく'),('worried','眠た 不満 唇を噛 眉をひそ'),('serious','引き締 凛 決意 揺るぎ 剣 杖 きっちり')]:
  if any(w in s for w in words.split()):return key
 return 'neutral'
for line_no,raw in enumerate(src.read_text(encoding='utf-8').splitlines(),1):
 if not raw.strip():continue
 line=raw.strip();kind='metadata';text='';actor=None;stage='';se=None
 if line.startswith('## 第1場'):section='scene1';kind='scene'
 elif line.startswith('## 【任意'):section='optional';kind='scene'
 elif line.startswith('## 第2場'):section='scene2';kind='scene'
 elif line.startswith('## 第3場'):section='scene3';kind='scene'
 elif line.startswith('### ◆ ROUND 2'):section='round2';kind='scene'
 elif line.startswith('### ◆ ROUND 3'):section='round3';kind='scene'
 elif line.startswith('## 【参考】'):section=None
 elif section:
  match=re.fullmatch('('+ '|'.join(re.escape(x) for x in names)+r')(?:（(.*)）)?',line)
  if line.startswith('【背景】') or line.startswith('【場所】'):kind='background'
  elif line.startswith('【BGM】'):kind='music'
  elif line=='【演出指示】':kind='direction';meta=True
  elif line.startswith('→ 戦術'):kind='transition';se='battle-start'
  elif line.startswith('「') and line.endswith('」'):kind='dialogue';text=line[1:-1];actor=speaker;stage=direction
  elif match:
   kind='speaker';speaker=names[match[1]];direction=match[2] or '';expr=expression(direction);actor=speaker;stage=direction
  elif line.startswith('（※') or line.startswith('※'):kind='direction';stage=line
  elif meta:kind='direction' if 'フラッシュ' in line else 'metadata';stage=line
  elif not line.startswith('#'):kind='narration';text=line
 if kind=='scene':speaker=None;direction='';expr='neutral';meta=False
 if 'ガサガサ' in line:se='rustle'
 elif '低い唸り声' in line:se='growl'
 elif '金属音' in line:se='draw-sword'
 elif '駆け込んで' in line:se='footsteps'
 node={'id':f'ch01-L{line_no:03d}','sourceLine':line_no,'raw':raw,'kind':kind,'scene':section,'speaker':actor,'text':text,'expression':expr if actor else None,'bg':bg.get(section),'bgm':music.get(section),'se':se,'stage_direction':stage,'choice':None,'next':None}
 if section=='scene2' and kind!='scene' and ('駆け込んで' in line or actor=='hans'):music['scene2']='urgent';node['bgm']='urgent'
 if section=='scene3' and se=='draw-sword':music['scene3']='battle';node['bgm']='battle'
 if kind=='direction' and 'フラッシュ' in line:node['se']='battle-start';node['effect']='flash'
 if kind=='speaker':
  node['effect']='shake' if any(x in direction for x in ['慌て','赤く','驚']) else 'nod' if '頷' in direction else 'enter'
 records.append(node)
 if section:sections[section].append(node['id'])
# A UI choice from the supplied optional-branch instruction, no invented dialogue.
choice={'id':'ch01-choice','sourceLine':None,'raw':'','kind':'choice','scene':'scene1','speaker':None,'text':'出発前のひととき','expression':None,'bg':'dining','bgm':'morning','se':None,'stage_direction':'','choice':[{'text':'すぐに出発準備を終える（第2場へ直行）','next':sections['scene2'][0]},{'text':'宿の軒先・中庭の様子を少し見る（任意会話）','next':sections['optional'][0]}],'next':None}
records.append(choice);sections['scene1'].append(choice['id']);byid={n['id']:n for n in records}
ends={'scene1':None,'optional':sections['scene2'][0],'scene2':sections['scene3'][0],'scene3':'battle','round2':None,'round3':None}
for scene,ids in sections.items():
 for i,id in enumerate(ids):
  n=byid[id]
  if n['kind']=='choice':continue
  n['next']='battle' if n['kind']=='transition' else ids[i+1] if i+1<len(ids) else ends[scene]
out={'source':'docs/ch01-source/'+src.name,'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'entries':{k:v[0] for k,v in sections.items()},'sections':sections,'nodes':records}
(ROOT/'src/adv/scenario.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print({kind:sum(n['kind']==kind for n in records) for kind in sorted(set(n['kind'] for n in records))})
