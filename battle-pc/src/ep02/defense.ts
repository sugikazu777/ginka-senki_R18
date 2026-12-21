import type {BattleEvent} from '../engine/battle/api';
import type {Progress} from './progress';
import rows from './story.json';
import {asset} from './story';

export function battleCues(p:Progress,events:BattleEvent[],maxHp:number,opening=false){
  const seen=p.battleEvents??=[];
  const queue:number[]=[];
  function once(...numbers:number[]){
    if(seen.includes(numbers[0]))return;
    seen.push(numbers[0]);
    queue.push(...numbers);
  }
  if(opening)once(1,2,3,4);
  for(const e of events){
    if(e.type==='healed'&&(e.source==='staff'||e.source==='art')&&e.unit==='eris'){
      once(5);
      if(e.target==='lilia'){
        p.ch2_battle_healed=true;
        once(6,7);
      }
    }
    if(e.type==='strike'&&e.hit){
      if(e.target==='eris')once(8,9);
      if(e.target==='lilia'&&e.targetHp*2<maxHp){
        p.belowHalf=true;
        once(10);
      }
      if(e.defeated&&e.target.includes('#')&&!e.target.startsWith('vera#'))once(13,14);
    }
    if(e.type==='phaseStarted'&&e.side==='ally'&&e.round===4)once(11,12);
  }
  return queue;
}
export function defenseLine(n:number){
  const row=rows.find(r=>r.id==='BATTLE-'+String(n).padStart(3,'0'))!;
  const key=row.voice||row.se;
  const portrait=row.image??(row.role==='エリス'?'EP02_BATTLE-005_PT-ELIS':undefined);
  return {trigger:row.id,speaker:row.role,text:row.line,voice:key?asset(key):undefined,
    voiceMs:row.ms??(n===1?5400:1850),portrait:portrait?asset(portrait):undefined};
}
