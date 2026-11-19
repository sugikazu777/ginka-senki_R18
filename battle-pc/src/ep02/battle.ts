import { StageOne } from '../s01/battle';
import {
  createUnits,
  key,
  distance,
  neighbors,
  type Pos,
  type Unit,
  type Tile,
} from '../s01/data';

export const RULES = { turns: 4, heal: 8, uses: 1, initialHealth: 0.75 };
export const hollow: Pos = { x: 4, y: 10 };
export type Outcome = 'held' | 'withdrawn' | 'breach' | 'fallen';
export const protectedUnits=[
  {id:'elder',name:'森の小獣',x:3,y:9,width:86},
  {id:'kit',name:'小さな獣',x:3,y:10,width:57},
] as const;
const terrain = [
  '###.....##',
  '##......##',
  '#.........',
  '....2.....',
  '..........',
  '.........2',
  '22222222..',
  '222222222.',
  '22222.222.',
  '###2......',
  '###2......',
  '###.......',
];
export function hollowMap(): Tile[] {
  return terrain.flatMap((row, y) =>
    [...row].map((cell, x) => ({
      x,
      y,
      walk: cell === '.',
      kind: cell === '.' ? 'grass' : 'forest',
      h: cell === '.' ? 0 : cell === '2' ? 2 : 1,
    })),
  );
}

export class HollowBattle extends StageOne {
  lastRetreat: string | null = null;
  healed = false;
  herbs = RULES.uses;
  outcome: Outcome | null = null;
  constructor() {
    super();
    this.map = hollowMap();
    const starts: Record<string, Pos> = {
      lilia: { x: 7, y: 9 },
      mina: { x: 8, y: 5 },
      elis: { x: 5, y: 10 },
      w1: { x: 3, y: 3 },
      w2: { x: 8, y: 4 },
    };
    this.units = createUnits().filter((u) => u.id in starts);
    for (const u of this.units) {
      Object.assign(u, starts[u.id], { joined: true, joinRound: 1 });
      if (u.team === 'enemy') {
        u.name = u.id === 'w1' ? '野狼・森の奥' : '野狼・細道';
        u.role = '野狼';
        u.move = 3;
        u.atk = 15;
      }
    }
    const captain = this.units[0];
    captain.hp = Math.floor(captain.maxHp * RULES.initialHealth);
    this.log = ['小獣たちのいる窪みを守ってください。'];
  }
  restore(snapshot:ReturnType<HollowBattle['snapshot']>){
    Object.assign(this,snapshot);
    if(this.pendingMove){
      const actor=this.units.find(u=>u.id===this.pendingMove!.id);
      if(!actor)this.pendingMove=null;
      else if(!this.tile(this.pendingMove.from)?.walk||!this.tile(actor)?.walk)this.cancelMove();
    }
    for(const unit of this.units.filter(u=>u.hp>0&&!this.tile(u)?.walk)){
      const nearest=this.map.filter(t=>t.walk&&!this.occupied(t)).sort((a,b)=>distance(unit,a)-distance(unit,b))[0];
      if(nearest)Object.assign(unit,{x:nearest.x,y:nearest.y});
    }
    return this;
  }
  override targets(u: Unit, skill = false) {
    if (!skill) return super.targets(u, false);
    return u.id === 'elis' && this.herbs > 0
      ? this.living('ally').filter(
          (t) => distance(u, t) === 1 && t.hp < t.maxHp,
        )
      : [];
  }
  override prediction(a: Unit, b: Unit, skill = false) {
    if (!skill) return super.prediction(a, b);
    const amount = Math.min(RULES.heal, b.maxHp - b.hp);
    return { heal: true, amount, remaining: b.hp + amount, extra: '' };
  }
  override act(target: Unit, skill = false) {
    if (!super.act(target, skill)) return false;
    if (skill) {
      this.herbs--;
      if (target.id === 'lilia') this.healed = true;
    }
    if (target.team === 'enemy' && !target.hp) {
      this.lastRetreat = target.id;
      this.say(target.name + 'はひるみ、森へ退いた。');
    }
    return true;
  }
  override check() {
    if (this.living('ally').length < 3) this.outcome = 'fallen';
    else if (this.living('enemy').some((u) => key(u) === key(hollow)))
      this.outcome = 'breach';
    else if (!this.living('enemy').length) this.outcome = 'withdrawn';
    if (this.outcome)
      this.phase = ['fallen', 'breach'].includes(this.outcome)
        ? 'defeat'
        : 'victory';
  }
  // Flood from the den, respecting the terrain and other wolves. Allies can block a route.
  planStep(w: Unit) {
    const costs = new Map([[key(hollow), 0]]);
    const queue = [hollow];
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i];
      for (const q of neighbors(p)) {
        if (!this.tile(q)?.walk || costs.has(key(q))) continue;
        costs.set(key(q), costs.get(key(p))! + 1);
        queue.push(q);
      }
    }
    const paths = [...this.range(w).values()].map(
      (path) => path[path.length - 1],
    );
    const best = paths.sort(
      (a, b) => (costs.get(key(a)) ?? 999) - (costs.get(key(b)) ?? 999),
    )[0];
    return {to:best,target:this.living('ally').filter(a=>distance(a,best)>=1&&distance(a,best)<=w.range).sort((a,b)=>a.hp-b.hp)[0]};
  }
  enemyStep(w:Unit){
    const {to,target}=this.planStep(w);
    Object.assign(w,to);
    this.check();
    if (this.phase !== 'enemy') return;
    if (target) this.resolveEnemyAttack(w, target);
    else w.acted = true;
  }
  enemyTurn() {
    if (!this.beginEnemy()) return;
    for (const wolf of this.living('enemy')) {
      this.enemyStep(wolf);
      if (this.phase !== 'enemy') return;
    }
    this.finishEnemy();
  }
  override finishEnemy(){
    if(this.phase!=='enemy')return false;
    if (this.round === RULES.turns) {
      this.outcome = 'held';
      this.phase = 'victory';
      return true;
    }
    this.round++;
    this.phase = 'ally';
    for (const u of this.units) u.acted = false;
    this.say('第' + this.round + 'ターン・味方フェイズ');
    return true;
  }
  protected override actionState(){
    return {...super.actionState(),healed:this.healed,herbs:this.herbs,lastRetreat:this.lastRetreat};
  }
  snapshot() {
    return {
      lastAction: this.lastAction,
      lastRetreat: this.lastRetreat,
      units: this.units,
      round: this.round,
      phase: this.phase,
      healed: this.healed,
      herbs: this.herbs,
      outcome: this.outcome,
      log: this.log,
      pendingMove: this.pendingMove,
      selectedUnitId: this.selectedUnitId,
      activeCommand: this.activeCommand,
    };
  }
}
