import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../shared/engine.js';
import { BOARD, GROUPS, isProp, PROPS } from '../shared/board.js';

// Dice are scripted; cards are irrelevant unless a test lands on one.
function game(dice, n = 4) {
  const g = new Engine(['A', 'B', 'C', 'D'].slice(0, n));
  const q = dice.flat();
  g.die = () => q.shift();
  return g;
}

test('board has 40 spaces, 28 deeds, and amounts in fives', () => {
  assert.equal(BOARD.length, 40);
  assert.equal(PROPS.length, 28);
  for (const s of PROPS) { assert.equal(BOARD[s].price % 10, 0); for (const r of BOARD[s].rent ?? []) assert.equal(r % 5, 0); }
  for (const s of PROPS) if (BOARD[s].type === 'street') for (let i = 1; i < 6; i++) assert.ok(BOARD[s].rent[i] > BOARD[s].rent[i - 1]);
});

test('income and debts of a round net out, whatever the seat order', () => {
  // A lands on B's hotel while C lands on A's.
  const g = game([[1, 2], [4, 6], [1, 2], [4, 6]]);
  g.players[0].pos = 36; g.players[1].pos = 20; g.players[2].pos = 34; g.players[3].pos = 20;
  g.owner[39] = 1; g.owner[37] = 0; g.houses[39] = 1; g.houses[37] = 1; g.players[0].cash = 0;
  const rep = g.rollAll();
  assert.equal(rep[0].pos, 39);
  assert.equal(g.players[0].cash, BOARD[37].rent[1] - BOARD[39].rent[1]);
});

test('jail: leaves on a double, otherwise after six rounds, fee falls each round', () => {
  const g = game([[1, 2], [3, 3]], 2);
  g.players[0].pos = 10; g.players[0].jail = 6; g.players[1].pos = 10; g.players[1].jail = 6;
  assert.equal(g.jailCost(0), 300);
  g.rollAll();
  assert.equal(g.players[0].jail, 5); assert.equal(g.jailCost(0), 250); assert.equal(g.players[0].pos, 10);
  assert.equal(g.players[1].jail, 0); assert.equal(g.players[1].pos, 16); assert.equal(g.players[1].bonus, false);
  const h = game([[1, 3], [1, 3]], 2);
  h.players[0].pos = 10; h.players[0].jail = 1; h.players[1].pos = 10;
  h.rollAll();
  assert.equal(h.players[0].jail, 0); assert.equal(h.players[0].pos, 14);
});

test('a jailed owner collects rent but cannot trade or build', () => {
  const g = game([[1, 2], [1, 2]], 2);
  g.players[0].pos = 10; g.players[0].jail = 6; g.players[1].pos = 36;
  for (const s of GROUPS[7]) g.owner[s] = 0;
  g.rollAll();
  assert.equal(g.players[0].cash, 1500 + BOARD[39].rent[0] * 2);
  assert.equal(g.canBuild(0, 39), false);
  assert.equal(g.tradeError({ from: 0, to: 1, give: [39], get: [], cash: -100 }), 'jail');
  assert.equal(g.mortgage(0, 39), true);
});

test('doubles give bonus time, the third in a row sends to jail', () => {
  const g = game([[5, 5], [1, 2], [5, 5], [1, 2], [5, 5], [1, 2]], 2);
  g.players[0].pos = 0;
  g.rollAll(); assert.equal(g.players[0].bonus, true);
  g.rollAll(); assert.equal(g.players[0].bonus, true);
  g.rollAll(); assert.equal(g.players[0].jail, 6); assert.equal(g.players[0].pos, 10); assert.equal(g.players[0].bonus, false);
});

test('even building, no mortgage under houses, forced sale before bankruptcy', () => {
  const g = game([]);
  const [a, b] = GROUPS[0];
  g.owner[a] = g.owner[b] = 0;
  assert.ok(g.build(0, a)); assert.equal(g.build(0, a), false); assert.ok(g.build(0, b));
  assert.equal(g.canMortgage(0, a), false);
  g.players[0].cash = -100;
  let r = g.settle();
  assert.equal(r[0].bust, false); assert.ok(g.players[0].cash >= 0);
  g.players[0].cash = -5000;
  r = g.settle();
  assert.equal(r[0].bust, true); assert.equal(g.owner[a], -1); assert.equal(g.alive().length, 3);
});

test('random full games keep every invariant', () => {
  for (let n = 0; n < 300; n++) {
    const g = new Engine(['A', 'B', 'C', 'D']);
    for (let r = 0; r < 40; r++) {
      const before = g.players.map((p) => p.cash);
      const rep = g.rollAll(); const side = g.takeSide();
      rep.forEach((x, i) => { if (!x) return;
        const sum = x.ledger.reduce((a, l) => a + l.amt, 0) + side.filter((l) => l.i === i).reduce((a, l) => a + l.amt, 0);
        assert.equal(sum, x.net); assert.equal(g.players[i].cash, before[i] + x.net); });
      for (const p of g.alive()) if (g.canBuy(p.i)) g.buy(p.i, p.pos, BOARD[p.pos].price);
      for (const p of g.alive()) for (const s of PROPS) if (Math.random() < 0.5) g.build(p.i, s);
      g.settle();
      for (const p of g.players) assert.ok(p.cash >= 0 && p.cash % 5 === 0 && p.pos >= 0 && p.pos < 40);
      for (let s = 0; s < 40; s++) { if (g.owner[s] >= 0) assert.ok(isProp(s) && !g.players[g.owner[s]].out); if (g.houses[s]) assert.ok(g.owner[s] >= 0 && !g.mort[s]); }
    }
  }
});
