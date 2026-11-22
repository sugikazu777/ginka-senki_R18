from pathlib import Path
import json,shutil,wave
import numpy as np
root=Path('assets/audio/voices/dinner-six-v1')
job=json.loads((root/'job.json').read_text(encoding='utf-8-sig'))
if job['status']!='succeeded':raise SystemExit('Generation is not complete; no runtime change.')
lines=json.loads((root/'line-map.json').read_text(encoding='utf8'));req=json.loads((root/'request.json').read_text(encoding='utf8'));manifest={};validation=[]
for item in lines:
 i=item['index'];output=job['outputs'][i];source=root/output['filename'];target=root/(item['beat']+'.wav');shutil.copyfile(source,target)
 with wave.open(str(target)) as w:
  rate=w.getframerate();a=np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').astype(float)/32768
 ms=round(len(a)/rate*1000);assert len(a)>0 and np.sqrt(np.mean(a*a))>.005
 manifest[item['beat']]={'file':target.name,'durationMs':ms,'voiceId':req['params']['lines'][i]['voice'],'text':item['text'],'character':item['character'],'jobId':job['job_id'],'index':i}
 validation.append({'beat':item['beat'],'durationMs':ms,'peak':float(abs(a).max()),'rms':float(np.sqrt(np.mean(a*a))),'clippedSamples':int((abs(a)>=.9999).sum())})
(root/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8');(root/'validation.json').write_text(json.dumps(validation,indent=2));print(json.dumps(validation))
p=Path('src/adv/spatial/dinner.ts');s=p.read_text(encoding='utf8')
if 'sixVoiceManifest' not in s:
 s="import sixVoiceManifest from '../../../assets/audio/voices/dinner-six-v1/manifest.json';\n"+s
 s=s.replace('const groups:',"const sixVoiceFiles=import.meta.glob('../../../assets/audio/voices/dinner-six-v1/*.wav',{eager:true,query:'?url',import:'default'}) as Record<string,string>;\nconst groups:")
 s=s.replace('  return beat;',"  const sixClip=sixVoiceManifest[b.id as keyof typeof sixVoiceManifest];if(sixClip)beat.voice={src:sixVoiceFiles[`../../../assets/audio/voices/dinner-six-v1/${sixClip.file}`],durationMs:sixClip.durationMs};\n  return beat;")
 p.write_text(s,encoding='utf8')
