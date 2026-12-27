import type {BattleState, Unit} from '../engine/types';
import {TECH2} from '../engine/arts2';
import {ARTS} from '../engine/arts';

type Highlight = {turn:number; text:string; priority:number; amount:number};

// Pick one memory per fighter, independently of the score used for the award.
// Prefer a joint action over a solo one. Keep the first equal entry.
export function highlights(s:Pick<BattleState,'units'|'log'>, name:(u:Unit)=>string) {
  const units=new Map(s.units.map(u=>[u.uid,u]));
  const result=new Map<string,Highlight>();
  const offer=(id:string,turn:number,text:string,priority:number,amount=0)=>{
    if(units.get(id)?.team!=='player')return;
    const last=result.get(id);
    if(!last || priority>last.priority || (priority===last.priority && amount>last.amount))
      result.set(id,{turn,text,priority,amount});
  };
  for(const e of s.log) {
    switch(e.type) {
      case 'tech':
      case 'combo': {
        const actor=units.get(e.unit);
        const partner=e.partner && units.get(e.partner);
        const skill=e.type==='tech'?'「'+TECH2[e.id].name+'」':'合体奥義';
        if(actor && partner) {
          offer(actor.uid,e.t,name(partner)+'と'+skill+'を放った',8);
          offer(partner.uid,e.t,name(actor)+'と'+skill+'を放った',8);
        } else if(!e.partner)offer(e.unit,e.t,skill+'を発動した',5);
        break;
      }
      case 'art':
        offer(e.unit,e.t,'「'+ARTS[e.art].name+'」を発動した',5);
        break;
      case 'cover': {
        const ally=units.get(e.for),enemy=units.get(e.by);
        if(ally && enemy)offer(e.unit,e.t,name(enemy)+'の攻撃から'+name(ally)+'を守った',7);
        break;
      }
      case 'heal': {
        const patient=units.get(e.tgt);
        if(patient?.team==='player' && e.unit!==e.tgt && e.amt>0 && (e.src==='staff'||e.src==='art'))
          offer(e.unit,e.t,name(patient)+'のHPを'+e.amt+'回復した',6,e.amt);
        break;
      }
      case 'strike': {
        const enemy=units.get(e.tgt);
        if(!enemy || enemy.team!=='enemy' || !e.hit || e.dmg<=0)break;
        const how=e.crit?'必殺の一撃で':e.role==='counter'||e.role==='counterFollow'?'反撃で':e.role==='follow'?'追撃で':'';
        const action=e.kill?'を撃破した':'に'+e.dmg+'ダメージを与えた';
        offer(e.att,e.t,how+name(enemy)+action,e.kill?(enemy.boss?9:4):e.crit?3:2,e.dmg);
        break;
      }
      case 'levelup':
        offer(e.unit,e.t,'レベル'+e.lv+'に成長した',1,e.lv);
        break;
    }
  }
  return result;
}
