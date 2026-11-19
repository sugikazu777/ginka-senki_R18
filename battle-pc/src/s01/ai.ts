import {StageOne} from './battle';
import {distance,type Unit,type Pos} from './data';
/** Pure deterministic planner; presentation owns delays and the interrupt prompt. */
export function planEnemy(b:StageOne,e:Unit):{to:Pos;target?:Unit}{
 const allies=b.living('ally');const cells=[...b.range(e).values()].map(p=>p[p.length-1]);
 let best={to:{x:e.x,y:e.y},target:undefined as Unit|undefined,score:-Infinity};
 for(const p of cells){const targets=allies.filter(a=>distance(a,p)<=e.range&&distance(a,p)>0).sort((a,c)=>a.hp-c.hp);const target=targets[0];const score=target?100+b.prediction(e,target).amount+(target.id==='lilia'?2:0):-Math.min(...allies.map(a=>distance(a,p)))*10-distance(e,p)*.1;if(score>best.score)best={to:p,target,score};}
 return best;
}
