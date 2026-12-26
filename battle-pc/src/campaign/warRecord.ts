import {dialogueCue} from './battleVoice';
import type {BattleState,Unit} from '../engine/types';

// The saved log is the only source of totals, including after a resume or rewind.
export function record(s: Pick<BattleState,'log'|'units'>) {
  const rows=s.units.filter(u=>u.team==='player').map(unit=>({unit,kills:0,harm:0,heal:0,guards:0,taken:0}));
  const row=(id:string)=>rows.find(r=>r.unit.uid===id);
  const foes=new Set(s.units.filter(u=>u.team==='enemy').map(u=>u.uid));
  let cover: {by:string;unit:string}|undefined;
  for(const e of s.log) {
    if(e.type==='cover') {
      cover=e;
      const r=row(e.unit);
      if(r) r.guards++;
    } else if(e.type==='heal' && (e.src==='staff'||e.src==='art')) {
      const r=row(e.unit);
      if(r && row(e.tgt)) r.heal+=e.amt;
    } else if(e.type==='strike') {
      const r=row(e.att);
      if(r && foes.has(e.tgt)) {
        r.harm+=e.dmg;
        if(e.kill) r.kills++;
      }
      if(cover && e.att===cover.by && e.tgt===cover.unit) {
        const guard=row(e.tgt);
        if(guard) guard.taken+=e.dmg;
      }
    } else if(['action','turn','enemyPhase','tech','art'].includes(e.type)) cover=undefined;
  }
  const score=(r:typeof rows[number])=>r.harm+r.kills*5+r.heal*1.5+r.guards*10+r.taken;
  const best=rows.filter(r=>score(r)>0).sort((a,b)=>score(b)-score(a))[0];
  return {rows,best,kills:rows.reduce((n,r)=>n+r.kills,0),fallen:rows.filter(r=>!r.unit.alive).length};
}

// A successful defence is settled on entering the following turn.
export function displayTurn(s:BattleState){
  if(s.result==='win' && s.stage.objective==='survive' && s.stage.turns)
    return Math.min(s.turn,s.stage.turns);
  return s.turn;
}

export function warRecord(root:HTMLElement,s:BattleState,title:string,name:(u:Unit)=>string,portrait:(u:Unit)=>string) {
  const {rows,best,kills,fallen}=record(s);
  const view=document.createElement('section');
  view.className='war-record';
  view.setAttribute('aria-label','戦果報告');
  function add(parent:HTMLElement,tag:string,text='') {
    const el=document.createElement(tag);
    el.textContent=text;
    parent.append(el);
    return el;
  }
  const art=add(view,'aside');
  if(best) {
    const face=new Image();
    face.src=portrait(best.unit);
    face.alt='';
    art.append(face);
    add(art,'small','✧　今戦の功労者　✧');
    add(art,'strong',name(best.unit));
  } else add(art,'strong','戦闘勝利');
  const page=add(view,'div');
  add(page,'small',title);
  add(page,'h2','戦果報告');
  add(page,'p',displayTurn(s)+' ターン　　撃破 '+kills+' 体　　'+(fallen?'戦闘不能 '+fallen+' 名':'全員生還'));
  const table=add(page,'table');
  const head=add(table,'tr');
  for(const label of ['仲間','撃破','与ダメージ','回復','護衛','肩代わり']) add(head,'th',label);
  for(const r of rows) {
    const tr=add(table,'tr');
    if(r===best) tr.className='laureate';
    add(tr,'th',name(r.unit));
    for(const v of [r.kills,r.harm,r.heal,r.guards,r.taken]) add(tr,'td',v?String(v):'―');
  }
  if(best && !fallen) {
    const words=dialogueCue(best.unit.id,'victory')?.text;
    if(words) add(page,'q',words).className='commendation';
  }
  const close=add(page,'button','戦場に戻る');
  close.onclick=()=>view.remove();
  view.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();view.remove();}};
  root.querySelector('.war-record')?.remove();
  root.append(view);
  close.focus({preventScroll:true});
}
