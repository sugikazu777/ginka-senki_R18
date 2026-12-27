import test from 'node:test';
import assert from 'node:assert/strict';
import type {LogEntry, Unit} from '../src/engine/types';
import {highlights} from '../src/campaign/warHighlights';

const units=['lilia','mina','fiona','eris','wolf','boss'].map((id,i)=>({
  uid:id,id,team:i<4?'player':'enemy',boss:id==='boss',
} as Unit));
const read=(...log:LogEntry[])=>highlights({units,log},u=>u.id);
const combo={type:'tech',id:'C01',t:3,x:0,y:0,unit:'mina',partner:'lilia'} as const;
const strike={type:'strike',t:5,att:'lilia',tgt:'wolf',role:'active',ph:'player',hit:true,crit:false,kill:true,shield:false,hp:0,dmg:18} as const;

test('both participants remember the same art, except a boss finisher',()=>{
  const moments=read(combo,strike);
  assert.equal(moments.get('mina')?.text,'liliaと「銀花流星」を放った');
  assert.equal(moments.get('lilia')?.text,'minaと「銀花流星」を放った');
  assert.equal(moments.get('mina')?.turn,3);
  assert.equal(read(combo,{...strike,tgt:'boss'}).get('lilia')?.text,'bossを撃破した');
  assert.equal(read(strike).has('mina'),false);
});
test('credit the guardian and healer rather than the beneficiary',()=>{
  const heal={type:'heal',src:'staff',amt:6,unit:'eris',tgt:'mina',t:3} as const;
  const moments=read({...strike,att:'fiona'}, {...strike,att:'eris'},heal,
    {...heal,t:4,amt:15,src:'art'}, {...heal,t:5,amt:19,src:'passive'},
    {type:'cover',t:6,unit:'fiona',for:'lilia',by:'wolf'});
  assert.equal(moments.get('fiona')?.text,'wolfの攻撃からliliaを守った');
  assert.equal(moments.get('eris')?.text,'minaのHPを15回復した');
  assert.equal(moments.get('eris')?.turn,4);
  assert.equal(moments.size,2);
});
test('no invented heroics for an empty record, enemy attacks, a miss or self healing',()=>{
  assert.equal(read().size,0);
  assert.equal(read({...strike,att:'wolf',tgt:'lilia'}, {...strike,hit:false,dmg:0,kill:false},
    {type:'heal',src:'art',unit:'eris',tgt:'eris',amt:10,t:4}).size,0);
});
