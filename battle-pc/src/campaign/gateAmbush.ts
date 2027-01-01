import type {BattleState, Unit} from '../engine/types';
import type {forestGateEngine} from './forestGate';

// Only the campaign preview stages this entrance. LAB keeps its original roster.
// Reserve the gate for the original boss, including its UID, stats and RNG order.
export function gateAmbush(engine: ReturnType<typeof forestGateEngine>, initial: BattleState) {
  const wolf = initial.units.find(u=>u.id==='helga' && u.boss)!;
  const {x,y,uid} = wolf;
  const stage = initial.stage;
  const sealed = {...stage, map:stage.map.map((row,i)=>i===y ? row.slice(0,x)+'G'+row.slice(x+1) : row)};
  engine.data.TERRAIN.G = {...engine.data.TERRAIN.T, cost:99, heal:0, name:'街道の石門（封鎖中）'};
  initial.units = initial.units.filter(u=>u!==wolf);
  initial.stage = sealed;

  // Snapshots persist the roster but rebuild the stage from the LAB definition.
  const present = (s:BattleState)=>s.units.find(u=>u.uid===uid);
  function restore(s:BattleState) {
    const unit = present(s);
    s.stage = unit ? stage : sealed;
    return unit?.alive ?? false;
  }
  function approached(s:BattleState) {
    return !s.result && !present(s) && s.units.some(u=>u.alive && u.team==='player' &&
      engine.core.dist(x,y,u.x,u.y)<=5);
  }
  function reveal(s:BattleState):Unit {
    const current = present(s);
    if(current) return current;
    const unit = {...structuredClone(wolf),waitThroughTurn:s.turn};
    s.stage = stage;
    s.units.push(unit);
    return unit;
  }
  return {x,y,uid,restore,approached,reveal};
}
