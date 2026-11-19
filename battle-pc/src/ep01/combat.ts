import {StageOne} from '../s01/battle';
import {load,store,initial} from './progress';
export function episodeBattle(resume:boolean){
 const battle=new StageOne(true);
 battle.units=battle.units.filter(u=>['lilia','mina','w1','w2','w3'].includes(u.id));
 for(const ally of battle.living('ally'))ally.growth={name:ally.name,level:1,exp:0,speed:0};
 for(const wolf of battle.living('enemy')){wolf.name=wolf.name.replace('魔狼','狼');wolf.hp=wolf.maxHp=18;wolf.atk=7}
 battle.log=['リリアは隣のマスへ剣で攻撃。ミーナの弓は3マス先まで届きます。'];
 const saved=load();if(resume&&saved?.scene===7&&saved.battle)Object.assign(battle,saved.battle);
 return battle;
}
export function saveCombat(b:StageOne){
 const s=load()??initial();if(s.scene!==7)return;
 const {round,phase,units,selectedUnitId,activeCommand,pendingMove,skillUses,log,lastAction}=b;
 s.battle={round,phase,units,selectedUnitId,activeCommand,pendingMove,skillUses,log,lastAction};
 s.result=phase==='victory'||phase==='defeat'?phase:undefined;store(s);
}
export function leaveCombat(b:StageOne){
 const s=load()??initial();s.scene=5;s.line=0;s.eastFarmWolvesRepelled=true;s.result='victory';
 s.allies=b.units.filter(u=>u.team==='ally');delete s.battle;store(s);
 location.href='./chapter01.html?resume=ep01';
}
