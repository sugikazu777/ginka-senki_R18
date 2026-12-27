import type {Unit} from '../engine/types';
import type {BattleEvent} from '../engine/battle/api';
import type {Phrase} from './battlePolish';
import lines from './dramaCues.json';

const scenes = {
  surrounded: [lines.warn, lines.ready],
  shelter: [lines.cover, lines.thanks],
  bridge: [lines.hold, lines.promise],
  allClear: [lines.clear, lines.safe],
};
export type Scene = keyof typeof scenes;
export function script(scene: Scene): Phrase[] {
  return scenes[scene].map(cue => [cue.id, {...cue, drama:true}]);
}

// Keep the actual interception: multiple allies can be protected in one turn.
export function shelterEvent(events:BattleEvent[], units:Unit[], erisHp?:number) {
  const eris=units.find(u=>u.id==='eris' && u.alive && u.team==='player');
  const fiona=units.find(u=>u.id==='fiona' && u.alive && u.team==='player');
  if(!eris || !fiona)return;
  let hp=erisHp ?? eris.hp;
  for (const e of events) {
    if ((e.type==='strike'||e.type==='healed') && e.target===eris.uid) hp=e.targetHp;
    if (e.type==='intercepted' && e.by===fiona.uid && e.target===eris.uid && hp>0 && hp*4<=eris.maxhp)
      return e;
  }
}

// Events describe the action just resolved. Use the pre-action HP for a cover,
// and the displayed end positions for a warning that must still be relevant.
export function sceneFor(events:BattleEvent[], units:Unit[], bridgeLimit:number|undefined,
  erisHp:number|undefined, used:ReadonlySet<Scene>): Scene|undefined {
  const allies = units.filter(u=>u.team==='player' && u.alive);
  const foes = units.filter(u=>u.team==='enemy' && u.alive);
  const lilia = allies.find(u=>u.id==='lilia');
  const duo = lilia && allies.some(u=>u.id==='mina');
  if (duo && bridgeLimit && !used.has('bridge') &&
      events.some(e=>e.type==='phaseStarted' && e.side==='enemy' && e.round===bridgeLimit))
    return 'bridge';

  if (!used.has('shelter') && shelterEvent(events,units,erisHp)) return 'shelter';
  if (!duo || !lilia) return;
  if (!foes.length && !used.has('allClear') && !units.some(u=>u.team==='player' && !u.alive)
    && events.some(e=>e.type==='strike' && e.defeated && units.some(u=>u.uid===e.target && u.team==='enemy')))
    return 'allClear';
  if (!used.has('surrounded') && foes.filter(u=>Math.abs(u.x-lilia.x)+Math.abs(u.y-lilia.y)===1).length>=2 &&
    events.some(e=>e.type==='strike' && e.target===lilia.uid || e.type==='moved' &&
      (e.unit===lilia.uid || foes.some(u=>u.uid===e.unit && Math.abs(u.x-lilia.x)+Math.abs(u.y-lilia.y)===1))))
    return 'surrounded';
}
