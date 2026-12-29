import type { Unit } from '../engine';
import type { BattleEvent } from '../engine/battle/api';
import { gameId } from './encounter';

// Episode 5, isolated review only. Keep the dice, inventory and saves out of
// the comparison while exercising the same event replay as a real turn.
export function exchangeReview(units: Unit[], params: URLSearchParams) {
  const party = units.filter(u => u.team === 'player');
  const controls = document.createElement('div');
  controls.className = 'exchange-options';
  function picker(label: string, key: string, choices: string[][]) {
    const select = document.createElement('select');
    select.setAttribute('aria-label', label);
    for (const [value, text] of choices) select.add(new Option(text, value, false, value === params.get(key)));
    controls.append(select);
    return select;
  }
  const character = picker('人物', 'hero', party.map(u => [gameId(u.id), u.name]));
  const facing = picker('向き', 'face', [
    ['front-right','右下'], ['front-left','左下'], ['back-right','右上'], ['back-left','左上'],
  ]);
  const wolf = units.find(u => u.team === 'enemy' && !u.boss && u.id === 'soldier')!;
  const friend = party.find(u => u.id === 'lilia')!;
  const stage = (i: number) => {
    const actor = party[character.selectedIndex];
    const left = facing.value.endsWith('left'), front = facing.value.startsWith('front');
    const dx = left === front ? (left ? -1 : 1) : 0;
    const dy = left === front ? 0 : (left ? -1 : 1);
    const heal = actor.id === 'eris', guard = actor.id === 'fiona';
    const range = ['mina', 'serena'].includes(actor.id) ? 2 : 1;
    const special = i === 2 && (heal || guard);
    const foe = special && heal ? friend : wolf;
    // Only deploy the cast of this take. Offstage allies aren't casualties.
    const cast = special && guard ? [actor, wolf, friend] : [actor, foe];
    units.splice(0, units.length, ...cast);
    Object.assign(actor, {x:4,y:5,hp:actor.maxhp});
    Object.assign(foe, {x:4 + dx * range,y:5 + dy * range,hp:foe.maxhp});
    if (special && heal) friend.hp -= 8;
    if (special && guard) Object.assign(friend, { x:4 - dx, y:5 - dy, hp:friend.maxhp });
    const events: BattleEvent[] = [];
    function strike(a: Unit, b: Unit, role: 'active' | 'counter' | 'follow', hit = true) {
      const damage = hit ? 3 : 0;
      events.push({type:'strike',attacker:a.uid,target:b.uid,role,skill:null,hit,crit:false,
        shield:guard && hit,damage,targetHp:b.hp - (role === 'follow' ? 2 : 1) * damage,defeated:false});
    }
    if (i < 2) {
      strike(wolf, actor, 'active', i === 1);
      if (!heal) strike(actor, wolf, 'counter');
    } else if (heal) {
      events.push({type:'healed',unit:actor.uid,target:friend.uid,source:'staff',amount:8,targetHp:friend.maxhp});
    } else if (guard) {
      events.push({type:'intercepted',by:actor.uid,target:friend.uid,attacker:wolf.uid,skill:'護衛'});
      strike(wolf, actor, 'active');
    } else {
      strike(actor, wolf, 'active');
      strike(actor, wolf, 'follow');
    }
    const labels = heal ? ['回避からの立て直し','被弾からの立て直し','回復の祈り']
      : ['回避からの反撃','被弾からの反撃',guard ? '仲間の護衛' : '二連撃'];
    return { actor, foe, events, label:labels[i] };
  };
  return { stage, controls };
}
