import type {Pos} from '../engine/battle/api';
import {feet} from './combatFx';
import {fieldDistance} from './fieldPresence';
import {signal} from './reactions';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
// Eye positions on the eight 224px cells, before the whole animal is mirrored.
// Keep named bosses on their own entrance and attack clocks.
const eyes:Record<string, number[][]> = {
  soldier:[[44,114],[52,116],[47,124],[54,124],[55,122],[48,123],[47,124],[44,114]],
  bandit: [[45,109],[45,116],[45,125],[39,136],[47,132],[44,124],[46,108],[45,109]],
  merc:   [[46,109],[47,116],[43,96],[50,124],[39,128],[48,121],[39,113],[46,109]],
  mage:   [[44,102],[44,80],[53,54],[59,43],[55,51],[46,68],[42,86],[44,102]],
};

export class WolfPack {
  private active = new Map<HTMLElement,()=>void>();
  private alerted = new Set<HTMLElement>();
  private pending?:number;
  constructor(private world:HTMLElement) {}

  clear() {
    if(this.pending!==undefined)cancelAnimationFrame(this.pending);
    this.pending=undefined;
    this.active.forEach(stop=>stop());
    this.active.clear();
    this.alerted.clear();
  }

  private nearby(p:Pos) {
    return Array.from(this.world.querySelectorAll<HTMLElement>('.piece.enemy[data-beast]:not([hidden],.boss,.hunting)'))
      .filter(n=>eyes[n.dataset.beast!])
      .map(node=>{const at=feet(node);return {node,at,distance:fieldDistance(p,at)};})
      .filter(w=>w.distance<=3)
      .sort((a,b)=>a.distance-b.distance);
  }

  private listen(node:HTMLElement, toward:Pos, delay:number, lead:boolean) {
    const id=node.dataset.beast!;
    const duration=(id==='mage'?880:id==='merc'?510:650)*(lead?1:.86);
    const right=toward.x===feet(node).x?node.classList.contains('watch-right'):toward.x>feet(node).x;
    const stop=signal(node,duration,right,delay);
    if(!stop)return;
    const pose=node.querySelector<HTMLElement>('.beast-signal')!;
    pose.classList.add('pack-look');
    // Keep the hind paws planted as the muzzle comes up, then lean into
    // the crouch. The moon wolf's own howl already supplies the full lift.
    if(id!=='mage')pose.animate([
      {transform:'none'},
      {transform:'rotate(4deg)',offset:.17},
      {transform:'translateX(-3%) rotate(-2deg) scaleY(.91)',offset:.48},
      {transform:'none'},
    ],{duration,delay,easing:'ease-in-out'});
    const eye=document.createElement('i');
    pose.append(eye);
    eye.animate(eyes[id].map(([x,y])=>({
      left:x/224*100+'%',top:y/224*100+'%',easing:'steps(1,end)',
    })),{duration,delay});
    eye.animate([{opacity:0},{opacity:lead?1:.74,offset:.22},{opacity:0,offset:.72},{opacity:0}],{duration,delay});
    this.active.set(node,stop);
    this.alerted.add(node);
  }

  // A hover or a retreat is not a sighting. Use the displayed destination,
  // including temporary moves, without changing threat range or AI state.
  spot(from:Pos,to:Pos) {
    if(reduced.matches)return;
    const first=this.nearby(to).find(w=>w.distance<fieldDistance(w.at,from));
    if(!first)return;
    // Start on a fresh frame after the move and range overlay have landed.
    this.pending=requestAnimationFrame(()=>{
      this.pending=undefined;
      this.listen(first.node,to,0,true);
      this.reply(first.node,to,190);
    });
  }

  private reply(leader:HTMLElement, toward:Pos, delay:number) {
    const others=this.nearby(feet(leader)).filter(w=>w.node!==leader &&
      w.node.dataset.beast===leader.dataset.beast && !this.alerted.has(w.node));
    others.slice(0,2).forEach(({node},i)=>this.listen(node,toward,delay+i*145,false));
  }

  // Playback may already have resolved the whole turn. Follow visible pack
  // members only, and yield immediately to a real move or exchange.
  pursue(leader:HTMLElement,toward:Pos) {
    if(reduced.matches || !eyes[leader.dataset.beast!] || this.alerted.has(leader))return;
    this.alerted.add(leader);
    this.reply(leader,toward,55);
  }

  release(node:HTMLElement) {
    this.active.get(node)?.();
    this.active.delete(node);
  }
}

const species: Record<string,string> = {
  bandit:'red', garda:'red', merc:'swift', vera:'swift', soldier:'black', helga:'black',
  mage:'moon', morgana:'moon', armor:'bear', ingrid:'bear', archer:'hawk',
};

// During phase playback the engine may already be several actions ahead.
// Only visible neighbours react. The signal never persists as a new facing.
export function answerPack(world: HTMLElement, subject: HTMLElement, call: boolean) {
  const family = species[subject.dataset.beast ?? ''];
  if (reduced.matches || !family || family === 'hawk' || (!call && family === 'bear')) return;
  const origin=feet(subject);
  const near = Array.from(world.querySelectorAll<HTMLElement>('.piece.enemy[data-beast]:not([hidden])'))
    .filter(n => n !== subject && !n.matches('.boss,.hunting,:has(.beast-stride,.enemy-attack)') &&
      species[n.dataset.beast!] === family)
    .map(n => ({n, distance: fieldDistance(origin,feet(n))}))
    .filter(p => p.distance <= (call ? 5 : 3))
    .sort((a,b) => a.distance - b.distance);
  return near.slice(0,call ? 3 : 2).map(({n}, i) =>
    signal(n, call ? 720 : 440, feet(n).x < origin.x, call ? 238 + i * 32 : i * 30,
      call ? 'listen' : 'flinch'));
}
