from pathlib import Path
import json,urllib.request,time,wave,io
root=Path("assets/audio/dialogue/ep01")
cast={e["id"]:e for e in json.loads(Path("assets/audio/voices/muse-handoff/muse-cast.json").read_text(encoding="utf-8-sig"))["characters"]}
token=(Path.home()/".agent_job_api/codex_token.txt").read_text().strip()
def call(path,data=None):
 req=urllib.request.Request("http://192.168.1.34:8700/v1/"+path,headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"},data=json.dumps(data).encode() if data else None)
 while True:
  try:
   with urllib.request.urlopen(req,timeout=50) as r:return r.read()
  except urllib.error.HTTPError as err:
   if err.code!=429:raise
   time.sleep(20)
scenes=json.loads(Path("src/ep01/dialogue.json").read_text(encoding="utf8"))
jobs=[]
for i,scene in enumerate(scenes):
 lines=[]
 for e in scene:
  c=cast.get(e["actor"]);direction=["朝の道で住民に丁寧に。","羊を案じて落ち着いて話す。","森の入口、初対面の相手に。","すぐ近くに狼がいる。短く緊張感を持って。","戦闘後、安堵から自然な感謝へ。","夕暮れの帰り道で気楽に。"][i]
  if e["id"] in ["s05-11","s05-12","s05-14"]:direction="突然真っすぐに褒められて言葉につまり、照れたまま早口で取り繕う。同じ声で。"
  ln=dict(text=e["text"],caption=(c["acting_direction"] if c else "農家の大人の女性。素朴で温かな落ち着いた中音域。")+direction,seed=18001 if not c else 18001+len(lines))
  if c:ln["voice"]=c["voice_id"]
  lines.append(ln)
 file=root/f"job-{i+1}.json"
 j=json.loads(file.read_text()) if file.exists() else json.loads(call("jobs",{"template":"irodori_tts","params":{"model":"large","lines":lines,"seed":18001+i}}))
 file.write_text(json.dumps(j));jobs.append((j["job_id"],scene));print(i+1,j["job_id"],flush=True)
dur={}
for job,scene in jobs:
 while True:
  j=json.loads(call("jobs/"+job))
  if j["status"] in ("failed","canceled"):raise RuntimeError(j["status"])
  if j["status"]=="succeeded":break
  time.sleep(8)
 for item in j["outputs"]:
  i=item["index"];p=root/(scene[i]["id"]+".wav");raw=call("jobs/"+job+"/result?index="+str(i));p.write_bytes(raw)
  with wave.open(io.BytesIO(raw)) as w:dur[scene[i]["id"]]=round(1000*w.getnframes()/w.getframerate())
 print("downloaded",job,flush=True)
(root/"duration.json").write_text(json.dumps(dur))
