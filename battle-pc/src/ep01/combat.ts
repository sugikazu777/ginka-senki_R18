import {StageOne} from '../s01/battle';
import {ApiStage,type StageSave} from '../s01/apiStage';
import {BATTLES} from '../engine/battle/index';
import {load,store,initial} from './progress';
const firstLog='リリアは隣のマスへ剣で攻撃。ミーナの弓は3マス先まで届きます。';
/** 旧実装の第1話の戦闘(比較用。?battle=old で使う) */
export function oldEpisodeBattle(resume:boolean){
 const battle=new StageOne(true);
 battle.units=battle.units.filter(u=>['lilia','mina','w1','w2','w3'].includes(u.id));
 for(const ally of battle.living('ally'))ally.growth={name:ally.name,level:1,exp:0,speed:0};
 for(const wolf of battle.living('enemy')){wolf.name=wolf.name.replace('魔狼','狼');wolf.hp=wolf.maxHp=18;wolf.atk=7}
 battle.log=[firstLog];
 const saved=load();if(resume&&saved?.scene===7&&saved.battle)Object.assign(battle,saved.battle);
 return battle;
}
/** 第1話の戦闘。共通エンジンの戦闘API(戦闘定義 ep01-east-farm)で進める。保存データの形は旧実装と同じ */
export function apiEpisodeBattle(resume:boolean){
 const battle=new ApiStage(BATTLES['ep01-east-farm'],true,firstLog);
 const saved=load();if(resume&&saved?.scene===7&&saved.battle)battle.restoreSave(saved.battle as StageSave);
 return battle;
}
/** ?battle=old を付けると旧実装で動く(比較用) */
export function episodeBattle(resume:boolean):StageOne{
 const old=typeof location!=='undefined'&&new URLSearchParams(location.search).get('battle')==='old';
 return old?oldEpisodeBattle(resume):apiEpisodeBattle(resume);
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
 location.href='./chapter01.html?resume=ep01'+(new URLSearchParams(location.search).get('battle')==='old'?'&battle=old':'');
}
