import type { BattleState, Unit } from '../engine/types';
import type { BattleEvent, Pos } from '../engine/battle/api';

// Unsaved episode-five rehearsal. Feed scripted events to the ordinary
// renderer without spending a turn, rolling battle RNG or touching saves.
export async function atmospherePreview(s:BattleState, play:(events:BattleEvent[])=>Promise<unknown>,
  prepare:()=>Promise<void>, caption:(text:string)=>void) {
  const original=s.units;
  const unit=(id:string)=>original.find(u=>u.uid===id)!;
  const lilia=unit('lilia'), mina=unit('mina'), eris=unit('eris');
  const [wolf,second]=original.filter(u=>u.id==='soldier');
  const boss=original.find(u=>u.boss)!;
  const places:[Unit,number,number][]=[
    [lilia,4,5],[mina,4,6],[eris,3,5],[unit('fiona'),2,3],[unit('serena'),2,6],[unit('rosa'),1,4],
    [wolf,6,3],[second,7,6],[boss,8,4]
  ];
  const saved=places.map(([u])=>({u,x:u.x,y:u.y,hp:u.hp}));
  const pause=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
  async function move(u:Unit, path:Pos[]) {
    const to=path.at(-1)!;
    await play([{type:'moved',unit:u.uid,from:{x:u.x,y:u.y},to,path,provisional:false}]);
    Object.assign(u,to);
  }
  async function strike(a:Unit,b:Unit,hp:number) {
    await play([{type:'strike',attacker:a.uid,target:b.uid,hit:true,role:'active',skill:null,
      shield:false,crit:false,damage:b.hp-hp,targetHp:hp,defeated:hp===0}]);
    b.hp=hp;
  }
  try {
    s.units=places.map(([u,x,y])=>Object.assign(u,{x,y}));
    boss.hp=16;
    await prepare();
    caption('開戦　草を渡る風と鳥の声');
    await pause(3100);
    await move(wolf,[{x:5,y:3},{x:4,y:3},{x:4,y:4}]);
    await move(second,[{x:6,y:6},{x:5,y:6},{x:5,y:5}]);
    caption('乱戦　土埃と遠くの剣戟');
    await strike(wolf,lilia,lilia.hp-6);
    await pause(1150);
    await strike(second,lilia,5);
    caption('窮地　遠のく森の音');
    await pause(2600);
    await play([{type:'healed',source:'staff',unit:eris.uid,target:lilia.uid,amount:16,targetHp:21}]);
    lilia.hp=21;
    caption('反撃　息を吹き返す戦場');
    await strike(mina,wolf,0);
    await strike(lilia,second,0);
    caption('頭目との交戦　吹き抜ける強風');
    await move(boss,[{x:7,y:4},{x:6,y:4},{x:5,y:4},{x:5,y:5}]);
    await strike(boss,lilia,13);
    await pause(1200);
    s.result='win';
    await strike(lilia,boss,0);
    caption('決着　戻ってくる鳥の声');
    await pause(3100);
  } finally {
    s.units=original;
    delete s.result;
    for(const {u,...values} of saved) Object.assign(u,values);
  }
}
