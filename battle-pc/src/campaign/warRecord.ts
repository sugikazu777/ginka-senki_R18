import {dialogueCue} from './battleVoice';
import {highlights} from './warHighlights';
import './warRecord.css';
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

export function warRecord(root:HTMLElement,s:BattleState,title:string,name:(u:Unit)=>string,portrait:(u:Unit,mood:string)=>string) {
  const {rows,best,kills,fallen}=record(s);
  const moments=highlights(s,u=>u.team==='enemy'?name(u).replace(/ \d+$/,''):name(u));
  function add<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,tag:K,text='',cls='') {
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    el.textContent=text;
    parent.append(el);
    return el;
  }
  root.querySelector('.record-veil')?.remove();
  const veil=add(root,'div','','record-veil');
  const view=add(veil,'section','','war-record');
  view.setAttribute('role','dialog');
  view.setAttribute('aria-modal','true');
  view.setAttribute('aria-label','戦果報告');
  const art=add(view,'aside');
  const page=add(view,'div','','record-page');
  add(page,'small',title);
  add(page,'h2','戦果報告');
  add(page,'p',displayTurn(s)+' ターン　　撃破 '+kills+' 体　　'+(fallen?'戦闘不能 '+fallen+' 名':'全員生還'));
  const table=add(page,'table');
  const head=add(table,'tr');
  for(const label of ['仲間','撃破数','与ダメージ','回復量','護衛回数','護衛ダメージ']) add(head,'th',label).scope='col';
  const entries=rows.map(r=>{
    const tr=add(table,'tr');
    if(r===best)tr.className='laureate';
    const cell=add(tr,'th');
    cell.scope='row';
    const select=add(cell,'button',name(r.unit));
    if(!r.unit.alive)select.setAttribute('aria-label',name(r.unit)+'　戦闘不能');
    for(const v of [r.kills,r.harm,r.heal,r.guards,r.taken])add(tr,'td',v?String(v):'―');
    const image=new Image();
    image.alt='';
    image.src=portrait(r.unit,!r.unit.alive?'pain':fallen?'worry':'joy');
    tr.onclick=()=>show(r);
    return {r,tr,select,image};
  });
  const memory=add(page,'div','','record-memory');
  memory.setAttribute('aria-live','polite');
  const end=add(page,'div','','record-end');
  add(end,'span','仲間の名前を選んで、戦いを振り返る');
  const close=add(end,'button','戦場に戻る');
  let current:typeof rows[number]|undefined;
  function show(row:typeof rows[number]) {
    if(current===row)return;
    current=row;
    const {unit}=row;
    const moment=moments.get(unit.uid);
    art.replaceChildren();
    for(const {r,select,image,tr} of entries){
      select.setAttribute('aria-pressed',String(r===row));
      tr.classList.toggle('selected',r===row);
      if(r===row)art.append(image);
    }
    add(art,'small',!unit.alive?'戦闘不能':row===best?'今戦の功労者':'銀花の仲間');
    add(art,'strong',name(unit));
    const words=!fallen && dialogueCue(unit.id,'victory')?.text;
    if(words)add(art,'q',words);
    memory.replaceChildren();
    add(memory,'b',moment?'第'+moment.turn+'ターン':'終戦時');
    add(memory,'span',name(unit)+(moment?'が'+moment.text:unit.alive?'　生還　HP '+unit.hp+' / '+unit.maxhp:'　戦闘不能'));
  }
  if(rows.length)show(best??rows[0]);
  else add(art,'strong','戦闘勝利');
  const back=document.activeElement;
  close.onclick=()=>{
    veil.remove();
    if(back instanceof HTMLElement && back.isConnected)back.focus({preventScroll:true});
  };
  view.onkeydown=e=>{
    if(e.key==='Escape'){e.stopPropagation();close.click();return;}
    if(e.key==='Tab' && (e.shiftKey?e.target===entries[0]?.select:e.target===close)){
      e.preventDefault();
      (e.shiftKey?close:entries[0]?.select)?.focus();
    }
    if(entries.length && (e.key==='ArrowDown'||e.key==='ArrowUp')) {
      e.preventDefault();
      const i=entries.findIndex(a=>a.r===current);
      const next=entries[(i+(e.key==='ArrowDown'?1:-1)+entries.length)%entries.length];
      show(next.r);
      next.select.focus({preventScroll:true});
    }
  };
  close.focus({preventScroll:true});
}
