import {createMap,createUnits,key,distance,neighbors,type Pos,type Unit} from './data';
import {applyExperience} from '../growth';
export type Command='move'|'attack'|'skill'|null;
export class StageOne {
 constructor(readonly firstMeeting=false){}
 round=1;phase:'ally'|'enemy'|'victory'|'defeat'='ally';map=createMap();units=createUnits();
 selectedUnitId:string|null=null;activeCommand:Command=null;
 pendingMove:{id:string;from:Pos}|null=null;
 skillUses={silverRoseForesight:1};log=['R1：3人で開戦。好きな味方を選び、青いマスへ移動できます。'];
 lastAction?:ReturnType<StageOne['actionState']>;
 protected actionState(){
  return {units:this.units,log:this.log,selectedUnitId:this.selectedUnitId,pendingMove:this.pendingMove};
 }
 undoLastAction(){
  const saved=this.lastAction;
  if(this.phase!=='ally'||!saved?.selectedUnitId)return false;
  this.lastAction=undefined;
  Object.assign(this,saved);
  this.cancelMove();
  this.select(saved.selectedUnitId);
  return true;
 }
 get selected(){return this.units.find(u=>u.id===this.selectedUnitId)}
 living(team:Unit['team']){return this.units.filter(u=>u.team===team&&u.joined&&u.hp>0)}
 get available(){return this.living('ally').filter(u=>!u.acted)}
 tile(p:Pos){return this.map.find(t=>t.x===p.x&&t.y===p.y)}
 occupied(p:Pos){return this.units.find(u=>u.joined&&u.hp>0&&key(u)===key(p))}
 say(s:string){this.log.push(s);if(this.log.length>40)this.log.shift()}
 canAct(u:Unit|undefined):u is Unit{return !!u&&this.units.includes(u)&&this.phase==='ally'&&u.team==='ally'&&u.joined&&u.hp>0&&!u.acted}
 select(id:string){if(this.phase!=='ally')return false;const u=this.units.find(u=>u.id===id);if(!u)return false;if(this.selectedUnitId!==id)this.cancelMove();this.selectedUnitId=id;this.activeCommand=this.canAct(u)?'move':null;return true}
 range(u:Unit){
  const paths=new Map<string,Pos[]>([[key(u),[{x:u.x,y:u.y}]]]);
  const queue=[paths.get(key(u))!],visited=new Set([key(u)]);
  for(const path of queue){
   if(path.length>u.move)continue;
   for(const next of neighbors(path[path.length-1])){
    const id=key(next);
    if(visited.has(id)||!this.tile(next)?.walk)continue;
    const occupant=this.occupied(next);
    if(occupant&&(u.team!=='ally'||occupant.team!=='ally'))continue;
    visited.add(id);
    const route=[...path,next];
    queue.push(route);
    if(!occupant)paths.set(id,route);
   }
  }
  return paths;
 }
 previewMove(to:Pos){const u=this.selected;if(!this.canAct(u)||this.pendingMove||this.occupied(to)||!this.range(u).has(key(to)))return false;this.pendingMove={id:u.id,from:{x:u.x,y:u.y}};u.x=to.x;u.y=to.y;this.activeCommand=null;return true}
 cancelMove(){if(!this.pendingMove)return false;Object.assign(this.units.find(u=>u.id===this.pendingMove!.id)!,this.pendingMove.from);this.pendingMove=null;this.activeCommand=null;return true}
 targets(u:Unit,skill=false){return this.units.filter(t=>t.joined&&t.hp>0&&distance(u,t)<=(skill&&u.skill==='heal'?3:u.range)&&distance(u,t)>=1&&(skill&&u.skill==='heal'?t.team==='ally'&&t.hp<t.maxHp:t.team!==u.team));}
 prediction(a:Unit,b:Unit,skill=false){const heal=skill&&a.skill==='heal';const amount=heal?Math.min(12,b.maxHp-b.hp):Math.min(b.hp,Math.max(1,a.atk-(skill&&a.skill==='magic'?b.res:b.def))+(b.exposed?4:0));return {heal,amount,remaining:heal?b.hp+amount:b.hp-amount,extra:b.exposed&&!heal?'隙：ダメージ +4（今回消費）':''};}
 act(target:Unit,skill=false){const a=this.selected;if(!this.canAct(a)||skill&&!['magic','heal'].includes(a.skill||'')||!this.targets(a,skill).includes(target))return false;
  this.lastAction=structuredClone(this.actionState());
  const p=this.prediction(a,target,skill);target.hp=p.remaining;if(!p.heal)target.exposed=false;this.say(`${a.name} → ${target.name}：${p.heal?'回復 +':'ダメージ −'}${p.amount}`);if(this.firstMeeting&&a.growth&&target.team==='enemy'){
   const amount=target.hp===0?30:10;
   this.say(`${a.name} EXP +${amount}`);
   const gain=applyExperience(a.growth,amount,lv=>this.say(`${a.name} Lv.${lv} に成長！`));
   a.hp+=gain.hp;a.maxHp+=gain.hp;a.atk+=gain.atk;a.def+=gain.def;a.growth.speed+=gain.speed;
  }this.commit(a);this.check();if(this.phase!=='ally')this.lastAction=undefined;return true;}
 wait(){const a=this.selected;if(!this.canAct(a))return false;this.lastAction=structuredClone(this.actionState());this.say(`${a.name}は待機。`);this.commit(a);return true}
 private commit(a:Unit){a.acted=true;this.pendingMove=null;this.activeCommand=null}
 beginEnemy(){if(this.phase!=='ally')return false;this.lastAction=undefined;this.cancelMove();this.phase='enemy';this.activeCommand=null;this.selectedUnitId=null;this.say('敵フェイズ');return true}
 canIntercept(enemy:Unit,target:Unit){const c=this.units.find(u=>u.id==='celia')!;return this.phase==='enemy'&&enemy.team==='enemy'&&enemy.joined&&enemy.hp>0&&target.team==='ally'&&target.joined&&target.hp>0&&!!c?.joined&&c.hp>0&&target!==c&&distance(c,target)===1&&distance(enemy,target)===1&&this.skillUses.silverRoseForesight>0}
 resolveEnemyAttack(enemy:Unit,target:Unit,intercept=false){if(this.phase!=='enemy'||enemy.acted||!enemy.joined||enemy.hp<=0||enemy.joinRound===this.round&&this.round>1||!this.targets(enemy).includes(target))return false;
  if(intercept&&this.canIntercept(enemy,target)){this.skillUses.silverRoseForesight--;enemy.exposed=true;this.say(`銀薔薇の先読み：${target.name}への攻撃を阻止。${enemy.name}に「隙」。`)}else{const p=this.prediction(enemy,target);target.hp=p.remaining;target.exposed=false;this.say(`${enemy.name} → ${target.name}：ダメージ −${p.amount}`)}enemy.acted=true;this.check();return true;}
 finishEnemy(){if(this.phase!=='enemy')return false;this.round++;this.phase='ally';for(const u of this.units){u.acted=false;if(!u.joined&&u.joinRound<=this.round){const spawn=this.map.filter(t=>t.walk&&!this.occupied(t)).sort((a,b)=>distance(a,u)-distance(b,u))[0];if(!spawn)continue;Object.assign(u,{x:spawn.x,y:spawn.y});u.joined=true;this.say(`${u.name}が合流・出現${u.team==='enemy'?'（今ラウンドは攻撃しません）':''}`)}}this.say(`R${this.round} 味方フェイズ${this.firstMeeting?'':this.round===2?'：回復と魔法が使用可能。':this.round===3?'：セリアの隣接味方を一度だけ迎撃で守れます。':''}`);return true}
 check(){if(this.units[0].hp<=0)this.phase='defeat';else if(this.units.filter(u=>u.team==='enemy').every(u=>u.joined&&u.hp<=0))this.phase='victory'}
 threats(){const out=new Set<string>();for(const e of this.living('enemy')){if(e.joinRound===this.round&&this.round>1)continue;for(const path of this.range(e).values()){const p=path[path.length-1];for(const t of this.map)if(distance(p,t)>=1&&distance(p,t)<=e.range)out.add(key(t))}}return out}
}
