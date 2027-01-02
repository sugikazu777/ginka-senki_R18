import type {Unit, Forecast} from '../engine/types';
import type {Sound} from './combatSound';
import type {BattleEvent} from '../engine/battle/api';
import {dialogueCue, type DialogueCue} from './battleVoice';
import './battlePolish.css';
import {signal} from './reactions';
import {answerPack} from './wolfPack';
import {enemyDuration} from './enemyPace';
import {standDown} from './victoryMotion';
import {chiefs,entranceWake} from './chiefFx';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
export function inDanger(hp:number, max:number) { return hp > 0 && hp*4 <= max; }

// Nominal hits only. A lethal opening hit removes the counter, a lethal
// counter removes the follow-up. No battle RNG is sampled here.
export function exchange(a:number, d:number, f:Forecast) {
  const first = f.a.hit > 0 ? f.a.dmg : 0;
  const reply = d > first && f.d && f.d.hit > 0 ? f.d.dmg : 0;
  const follow = d > first && a > reply;
  return {
    loss:first*(follow && f.a.double ? 2 : 1), twice:follow && f.a.double && f.a.hit>0,
    counter:reply*(follow && f.d?.double ? 2 : 1), replyTwice:follow && !!f.d?.double && f.d.hit>0,
  };
}

export function forecastBar(world:HTMLElement, unit:Unit, delta:number, twice=false) {
  const bar = world.querySelector<HTMLElement>('[data-unit="'+CSS.escape(unit.uid)+'"] .map-hp');
  if (!bar || (!delta && !twice)) return;
  const hp = Math.max(0,Math.min(unit.maxhp,unit.hp+delta));
  const segment = document.createElement('i');
  segment.className = 'hp-preview'+(delta>0?' gain':'');
  segment.style.setProperty('--from',String(Math.min(hp,unit.hp)/unit.maxhp));
  segment.style.setProperty('--delta',String(Math.abs(hp-unit.hp)/unit.maxhp));
  const label = bar.getAttribute('aria-label')!;
  bar.dataset.current = label;
  bar.setAttribute('aria-label',label+'　命中時の予測 HP '+hp+(twice?' 追撃':'')+(!hp?' 撃破見込み':''));
  (bar.querySelector('.enemy-hp-track') ?? bar).append(segment);
  if (!hp || twice) {
    const mark = document.createElement('span');
    mark.className = 'hp-forecast-mark'+(!hp?' lethal':'');
    mark.textContent = twice ? '⚔' : '🗡︎';
    mark.setAttribute('aria-hidden','true');
    bar.append(mark);
  }
}

export function clearForecast(world:HTMLElement) {
  world.querySelectorAll<HTMLElement>('.map-hp[data-current]').forEach(bar=>{
    bar.setAttribute('aria-label',bar.dataset.current!);
    delete bar.dataset.current;
    bar.querySelectorAll('.hp-preview,.hp-forecast-mark').forEach(e=>e.remove());
  });
}

export async function lockOn(source:HTMLElement, target:HTMLElement) {
  if (reduce.matches) return;
  const scope = document.createElement('div');
  scope.className='wolf-sight';
  scope.setAttribute('aria-hidden','true');
  target.append(scope);
  source.classList.add('hunting');
  const duration = enemyDuration(275);
  const finish = signal(source,duration,undefined,0,'prepare');
  const img = finish ? null : source.querySelector('img');
  const crouch = img?.animate([{transform:'scale(1)'},{transform:'scale(1.09,.79)',offset:.74},{transform:'scale(1.04,.95)'}],{duration});
  try {
    await scope.animate([{opacity:0,scale:1.68,rotate:'-35deg'},{opacity:1,scale:.94,offset:.74},{opacity:.95,scale:1}],{duration}).finished;
  } finally {
    scope.remove();
    finish?.();
    crouch?.cancel();
    source.classList.remove('hunting');
  }
}

function element(tag:string, cls:string, text='') {
  const e=document.createElement(tag);
  e.className=cls;
  e.textContent=text;
  return e;
}

export async function entrance(root:HTMLElement, world:HTMLElement, node:HTMLElement, unit:Unit, name:string, sound:Sound) {
  if (reduce.matches) return;
  const band=element('div','chief-entrance');
  const vignette=element('div','chief-art');
  const chief=chiefs[unit.id];
  if(chief){
    const [x,y,x2,y2]=chief.eyes;
    const dx=215-x-x2, dy=76-y-y2;
    band.style.setProperty('--chief-light',chief.light);
    band.style.setProperty('--chief-shade',chief.shade);
    vignette.style.backgroundPosition=dx+'px '+dy+'px';
    for(const [u,v] of [[x,y],[x2,y2]]){
      const gleam=element('i','');
      gleam.style.left=dx+u*2+'px';
      gleam.style.top=dy+v*2+'px';
      vignette.append(gleam);
    }
  }
  else {const image=node.querySelector('img'); if (image) vignette.append(image.cloneNode());}
  const caption=element('div','chief-name');
  caption.append(element('small','',unit.id==='margit'?'祭壇の主':unit.id==='greta'?'岩棚の主':unit.id==='ingrid'?'森のヌシ':unit.id==='morgana'?'妖狼の古個体':'群れの長'),element('strong','',name));
  const shade=element('div','chief-shade');
  band.append(vignette,caption);
  root.append(shade,band);
  const board=world.parentElement!;
  // The camera is still gliding. Focus on its destination, not its starting point.
  const duration=1380;
  const focus = board.animate([{scale:1},{scale:1.12,offset:.38},{scale:1.12,offset:.74},{scale:1}]
    .map(key=>({...key,transformOrigin:'50% 50%'})),{duration,easing:'ease-in-out'});
  const clearWake=chief && entranceWake(node,unit.id,focus);
  sound(unit.id==='sieglinde'?'bloom':unit.id==='margit'?'shield':unit.id==='greta'?'hawk':unit.id==='ingrid'?'bear':'wolf',.8);
  const finish = signal(node,1120);
  const pack = answerPack(world,node,true);
  try {
    shade.animate([{opacity:0},{opacity:1,offset:.22},{opacity:1,offset:.66},{opacity:0}],duration);
    await band.animate([{opacity:0,translate:'0 -42%'},{opacity:1,translate:'0 0',offset:.15},
      {opacity:1,translate:'0 0',offset:.83},{opacity:0,translate:'0 -26%'}],{duration,easing:'ease-out'}).finished;
  } finally {
    clearWake?.();
    focus.cancel();
    finish?.();
    pack?.forEach(stop => stop?.());
    shade.remove();
    band.remove();
  }
}

export type Phrase = [string, DialogueCue];

export function victoryPhrase(units:Unit[], finisher?:string):Phrase | undefined {
  const allies=units.filter(u=>u.team==='player');
  const living=allies.filter(u=>u.alive);
  const wounded=living.length!==allies.length;
  const speaker=wounded
    ? living.find(u=>u.id==='eris') ?? living.find(u=>u.id==='lilia')
    : living.find(u=>u.uid===finisher) ?? living.find(u=>u.id==='fiona') ?? living[0];
  if (!speaker) return;
  const cue=dialogueCue(speaker.id,wounded?'wounded':'victory');
  if (cue) return [speaker.id,cue];
}

export class Exchanges {
  private lastThreat?:string;
  private used=new Set<string>();
  private lastTurn=-1;
  choose(events:BattleEvent[], units:Unit[], turn:number, allow:boolean, chance=.78):Phrase[] | undefined {
    const who=(uid:string)=>units.find(u=>u.uid===uid);
    const here=(id:string)=>units.some(u=>u.id===id && u.alive && u.team==='player');
    const options = new Map<string,Phrase[]>();
    function pair(kind:'assist'|'guard'|'rescue',first:string,second?:string) {
      if (!second || first===second) return;
      const a=dialogueCue(first,kind), b=dialogueCue(second,kind);
      if (a && b) options.set(kind,[[first,a],[second,b]]);
    }
    for (const e of events) {
      if (e.type==='strike') {
        if (e.damage>0 && who(e.target)?.id==='lilia') this.lastThreat=e.attacker;
        if (e.defeated && e.target===this.lastThreat) {
          this.lastThreat=undefined;
          if (who(e.attacker)?.id==='mina') pair('assist','mina','lilia');
        }
      }
      if (e.type==='intercepted' && who(e.by)?.id==='fiona')
        pair('guard','fiona',who(e.target)?.id);
      if (e.type==='healed' && e.source==='staff' && who(e.unit)?.id==='eris' && e.amount>0) {
        const patient=who(e.target);
        if (patient && inDanger(e.targetHp-e.amount,patient.maxhp)) pair('rescue','eris',patient.id);
      }
    }
    if (!allow || this.lastTurn===turn) return;
    for (const [key,lines] of options) {
      if (this.used.has(key) || !lines.every(l=>here(l[0])) || Math.random()>chance) continue;
      this.used.add(key);
      this.lastTurn=turn;
      return lines;
    }
  }
}

export async function ending(root:HTMLElement, world:HTMLElement, won:boolean, turn:number, casualties:number,living:Set<string>,
  phrase:Phrase|undefined, speaker:string, voice:()=>void, sound:Sound,
  reply?:{speaker:string;cue:DialogueCue;play:()=>void}) {
  const stage=element('button','field-ending'+(won?'':' lost'));
  stage.setAttribute('aria-label',(won?'戦闘勝利':'戦闘敗北')+'　演出を閉じる');
  const panel=element('div','field-ribbon');
  panel.append(element('small','','第 '+turn+' ターン　戦闘終了'), element('strong','',won?'戦闘勝利':'戦闘敗北'),
    element('span','',phrase?speaker+'　「'+phrase[1].text+'」':won?(casualties?'戦闘不能　'+casualties+' 名':'全員生還'):'陣形を立て直し、もう一度挑みましょう。'));
  stage.append(panel);
  const drift = !reduce.matches && won;
  const restore=drift?standDown(world,casualties,living):undefined;
  const reveal=2360;
  stage.style.setProperty('--reveal',reveal+'ms');
  stage.classList.toggle('breath',drift);
  stage.classList.toggle('wounded',casualties>0);
  if (drift) for (let i=0;i<(casualties?9:29);i++) {
    const petal=element('i','');
    petal.style.cssText='left:'+((i*37)%100)+'%;animation-delay:-'+(i*.41%3.3)+'s;animation-duration:'+(3.3+i%6*.4)+'s';
    petal.hidden=true;
    stage.append(petal);
  }
  root.append(stage);
  stage.focus({preventScroll:true});
  const transform=world.style.transform;
  const delay=drift?reveal+60:reduce.matches?90:310;
  const next=delay+(phrase?.[1].duration??0)*1000+180;
  const duration=Math.max(reduce.matches?1450:drift?reveal+1360:2520,next+(reply?reply.cue.duration*1000+180:0)+60);
  const move=reduce.matches||drift?undefined:world.animate([{transform},{transform:'translate(4%, 3%) scale(.92) '+transform,offset:.8},{transform}],{duration:duration+230,easing:'ease-out'});
  const bloom=()=>{
    stage.querySelectorAll('i').forEach(petal=>petal.hidden=false);
    sound(won?'bloom':'fade',won?(casualties?.68:1):.76,.86);
  };
  if(!drift)bloom();
  const flowers=drift?window.setTimeout(bloom,reveal):undefined;
  const cue=window.setTimeout(voice,delay);
  const second=reply && window.setTimeout(()=>{
    panel.querySelector('span')!.textContent=reply.speaker+'　「'+reply.cue.text+'」';
    reply.play();
  },next);
  try {
    await new Promise<void>(resolve=>{
      const timer=window.setTimeout(resolve,duration);
      stage.onclick=()=>{clearTimeout(flowers);clearTimeout(cue);clearTimeout(second);clearTimeout(timer);resolve();};
    });
    if (!reduce.matches) await stage.animate([{opacity:1},{opacity:0}],{duration:230}).finished;
  } finally {
    clearTimeout(cue);
    clearTimeout(second);
    clearTimeout(flowers);
    restore?.();
    move?.cancel();
    stage.remove();
  }
}
