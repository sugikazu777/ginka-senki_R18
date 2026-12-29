import type { BattleEvent } from '../engine/battle/api';

type Strike = Extract<BattleEvent, {type:'strike'}>;
export type Motion = readonly string[];
export interface Exchange {
  attack?: Motion;
  // Start the next attack on the previous hit's recovery clock.
  connect?: Motion;
  defending?: boolean;
  linked?: boolean;
}

const doubles: Record<string, [Motion, Motion]> = {
  lilia: [['cut'], ['return', 'swing']],
  mina: [['open'], ['reload']],
  rosa: [['thrust'], ['wind', 'cleave']],
  serena: [['open'], ['wind', 'cast']],
};
const counters: Record<string, [Motion, Motion]> = {
  lilia: [['slip'], ['guard']],
  mina: [['slip'], ['guard']],
  fiona: [['riposte'], ['parry', 'slash']],
  rosa: [['slip'], ['brace', 'cleave']],
  serena: [['slip'], ['brace', 'cast']],
};

// Plan only actual recorded hits. A predicted second blow can disappear on a
// kill, or be interrupted by an enemy counter. Neither should play a phantom hit.
export function planExchanges(events: BattleEvent[], hero: (uid:string) => string | undefined) {
  const result = new Map<Strike, Exchange>();
  let previous: Strike | undefined;
  let opening: Strike | undefined;
  for (const e of events) {
    if (e.type === 'phaseStarted' || e.type === 'moved' || e.type === 'healed') {
      previous = opening = undefined;
    }
    if (e.type !== 'strike') continue;
    if (e.role === 'active') opening = e;
    const id = hero(e.attacker);
    if (id && !e.skill && previous && !previous.defeated && !previous.skill) {
      const follow = e.role === 'follow' || e.role === 'counterFollow';
      const pair = doubles[id];
      if (pair && e.role === 'follow' && opening?.attacker === e.attacker && opening.target === e.target) {
        result.set(opening, { ...result.get(opening), attack: pair[0] });
      }
      const defending = previous.target === e.attacker && previous.attacker === e.target;
      // If a counter separates two blows, push off from the actual dodge/brace
      // instead of winding up from a sword extension that is no longer visible.
      const motion = defending && (e.role === 'counter' || follow)
        ? counters[id]?.[previous.hit ? 1 : 0]
        : follow && previous.attacker === e.attacker && previous.target === e.target ? pair?.[1] : undefined;
      if (motion) {
        result.set(previous, { ...result.get(previous), connect: motion, defending });
        result.set(e, { attack: motion, linked: true });
      }
    }
    previous = e;
  }
  return result;
}
