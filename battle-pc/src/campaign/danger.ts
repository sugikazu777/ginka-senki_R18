import type {Core} from '../engine/core';
import type {BattleState, Unit} from '../engine/types';

// Enemy attacks run in roster order. A preceding enemy can vacate its square,
// and a fallen defender opens both its square and its zone of control.
// Bound possible losses independently per defender, without rolling combat or
// choosing an AI target. The overlay describes reach, not guaranteed hits.
export function enemyThreats(core:Core, state:BattleState, playersOnly=false) {
  const preview = {...state, units:[...state.units], bonds:{...state.bonds}};
  const threats = new Map<Unit,Set<string>>();
  const allies = core.alive(state,'player');
  const hp = new Map(allies.map(u=>[u,u.hp]));
  for (const foe of core.alive(state,'enemy')) {
    const reach = (foe.ai==='boss'?0:foe.mov) + foe.weapon.rmax;
    // Movement previews only query a player's tile. Distant enemies still
    // vacate their starting squares for later attackers.
    if (!playersOnly || allies.some(u=>core.dist(foe.x,foe.y,u.x,u.y)<=reach)) {
      const tiles = core.threatTiles(preview,foe);
      threats.set(foe,tiles);
      const exposed = new Set<Unit>();
      for (const ally of hp.keys()) {
        if (!tiles.has(core.key(ally.x,ally.y))) continue;
        exposed.add(core.coverFor(preview,foe,ally));
      }
      for (const ally of exposed) {
        const hit = core.forecast(preview,foe,ally).a;
        let damage = hit.crit>0 ? hit.critDmg : hit.dmg;
        if (ally.bulwark) damage = Math.floor(damage*(100-(ally.passive?.reduce??50))/100);
        const remaining = hp.get(ally)! - damage*(hit.double?2:1);
        if (remaining>0) hp.set(ally,remaining);
        else hp.delete(ally);
      }
    }
    preview.units = preview.units.filter(u=>u.team==='player' ? hp.has(u) : u!==foe || foe.ai==='boss');
  }
  return threats;
}
