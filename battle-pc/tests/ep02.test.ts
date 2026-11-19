import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { HollowBattle, hollow } from '../src/ep02/battle';
import { readThirdDraft } from '../src/ep02/script';
import { distance, key } from '../src/s01/data';
const lines = readThirdDraft(
  readFileSync('../docs/ep02-draft02/02_正式台本_第三稿.md', 'utf8'),
);
test('Third draft retains scene boundaries, mutually exclusive dialogue, and common retreat', () => {
  assert.deepEqual([...new Set(lines.map((l) => l.scene))], [1, 2, 3, 4, 5, 6]);
  assert.equal(lines.filter((l) => l.segment === 'treatment').length, 4);
  assert.equal(lines.filter((l) => l.segment === 'withdrawal').length, 2);
  assert.equal(lines.find((l) => l.source === 562)?.route, 'A');
  assert.equal(lines.find((l) => l.source === 579)?.route, 'B');
  assert.ok(lines.filter((l) => l.source > 602).every((l) => !l.route));
});
test('herbs require a cardinal neighbor, cap HP, consume one action and only flag Lilia', () => {
  const g = new HollowBattle(),
    [l, m, e] = ['lilia', 'mina', 'elis'].map(
      (id) => g.units.find((u) => u.id === id)!,
    );
  assert.equal(l.hp, 24);
  g.select(e.id);
  assert.ok(!g.act(l, true));
  assert.ok(g.previewMove({ x: 6, y: 9 }));
  assert.equal(distance(e, l), 1);
  assert.ok(g.act(l, true));
  assert.equal(l.hp, 32);
  assert.equal(g.herbs, 0);
  assert.ok(e.acted && g.healed);
  const other = new HollowBattle();
  other.select(e.id);
  const archer = other.units.find((u) => u.id === m.id)!;
  Object.assign(archer, { x: 5, y: 9, hp: archer.maxHp - 2 });
  assert.ok(other.act(archer, true));
  assert.equal(archer.hp, archer.maxHp);
  assert.ok(!other.healed);
  assert.equal(other.herbs, 0);
});
for (const route of JSON.parse(
  readFileSync('tests/ep02-routes.json', 'utf8'),
)) {
  test('legal play: ' + route.outcome + ', treated=' + route.heal, () => {
    const g = new HollowBattle();
    for (const [id, to, target] of route.steps) {
      if (id === 'end') {
        g.enemyTurn();
        continue;
      }
      assert.ok(g.select(id));
      const [x, y] = to.split(',').map(Number);
      if (key(g.selected!) !== to) assert.ok(g.previewMove({ x, y }));
      if (target)
        assert.ok(
          g.act(g.units.find((u) => u.id === target)!, target === 'lilia'),
        );
      else assert.ok(g.wait());
    }
    assert.equal(g.outcome, route.outcome);
    assert.equal(g.healed, route.heal);
    if (route.outcome === 'held') assert.equal(g.round, 4);
    if (route.outcome === 'breach')
      assert.ok(g.living('enemy').some((w) => key(w) === key(hollow)));
    if (route.outcome === 'withdrawn')
      assert.equal(g.living('enemy').length, 0);
  });
}

test('undo restores moved healer, recipient, herbs and action selection',()=>{
 const b=new HollowBattle();
 b.select('elis');
 const original=structuredClone(b.snapshot());
 assert.ok(b.previewMove({x:6,y:9}));
 assert.ok(b.act(b.units.find(u=>u.id==='lilia')!,true));
 assert.equal(b.herbs,0);
 const resumed=new HollowBattle().restore(structuredClone(b.snapshot()));
 resumed.select('mina');
 assert.ok(resumed.undoLastAction());
 assert.deepEqual(resumed.snapshot(),original);
 assert.equal(resumed.undoLastAction(),false);
});
