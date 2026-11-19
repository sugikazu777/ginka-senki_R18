const growth:Record<string,{hp:number;atk:number|number[];def:number|number[];speed:number|number[]}>= {
 'リリア':{hp:2,atk:1,def:[0,1],speed:[0,0,1]},
 'セレス':{hp:3,atk:[0,1],def:1,speed:[0,0,1]},
 'フィオナ':{hp:2,atk:1,def:[0,0,1],speed:[0,1]},
 'ミレイユ':{hp:2,atk:1,def:[0,0,1],speed:[0,0,1]}
};
export function applyExperience(actor:{name:string;level:number;exp:number},amount:number,onLevel:(level:number)=>void){
 const gains={hp:0,atk:0,def:0,speed:0};
 actor.exp+=amount;
 while(actor.exp>=100){
  actor.exp-=100;actor.level++;
  const g=growth[actor.name]??{hp:2,atk:1,def:0,speed:0};
  const step=(v:number|number[])=>Array.isArray(v)?v[(actor.level-2)%v.length]:v;
  gains.hp+=g.hp;gains.atk+=step(g.atk);gains.def+=step(g.def);gains.speed+=step(g.speed);
  onLevel(actor.level);
 }
 return gains;
}
