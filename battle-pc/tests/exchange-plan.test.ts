import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { BattleEvent } from '../src/engine/battle/api';
import { planExchanges } from '../src/campaign/exchangePlan';

type Strike = Extract<BattleEvent, {type:'strike'}>;
const hero = (id:string) => id === 'wolf' ? undefined : id;
const action = (attacker:string, target:string, role:Strike['role'], hit=true): Strike => ({
  type:'strike', attacker, target, role, hit, damage:hit ? 2 : 0, targetHp:12,
  crit:false, skill:null, shield:false, defeated:false,
});

test('a clean double winds up from the extended first strike', () => {
  const first = action('lilia','wolf','active'), last = action('lilia','wolf','follow');
  const plan = planExchanges([first,last], hero);
  assert.deepEqual(plan.get(first)?.attack, ['cut']);
  assert.deepEqual(plan.get(first)?.connect, ['return','swing']);
  assert.equal(plan.get(last)?.attack, plan.get(first)?.connect);
});

test('an intervening enemy counter changes the follow-up to a dodge or brace', () => {
  for (const hit of [true,false]) {
    const first = action('mina','wolf','active'), counter = action('wolf','mina','counter',hit);
    const last = action('mina','wolf','follow');
    const plan = planExchanges([first,counter,last], hero);
    assert.equal(plan.get(first)?.connect, undefined);
    assert.deepEqual(plan.get(last)?.attack, [hit ? 'guard' : 'slip']);
    assert.equal(plan.get(counter)?.defending,true);
  }
});

test('the defending unit can counter twice and link attacks remain separate', () => {
  const first = action('wolf','rosa','active'), counter = action('rosa','wolf','counter');
  const last = action('rosa','wolf','counterFollow'), link = action('serena','wolf','link');
  const plan = planExchanges([first,counter,last,link], hero);
  assert.deepEqual(plan.get(counter)?.attack, ['brace','cleave']);
  assert.deepEqual(plan.get(counter)?.connect, ['wind','cleave']);
  assert.equal(plan.get(link), undefined);
});

test('a lone, lethal, special or redirected strike does not make up an exchange', () => {
  const first = action('wolf','lilia','active'), reply = action('lilia','wolf','counter');
  assert.equal(planExchanges([first], hero).size, 0);
  for (const patch of [{defeated:true}, {skill:'special'}, {target:'mina'}]) {
    assert.equal(planExchanges([{...first, ...patch}, reply], hero).size, 0);
  }
});
