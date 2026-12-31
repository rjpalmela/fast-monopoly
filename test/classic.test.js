import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/room.js';
import { Engine } from '../shared/engine.js';
import { BOARD } from '../shared/board.js';

function table(n, opts = {}) {
  let t = 1000; const r = new Room('CLAS1', { now: () => t });
  for (let i = 0; i < n; i++) { r.addHuman({ name: 'P' + i, country: 'PT', token: 't' + i }); r.attach(i, () => {}); }
  r.handle(0, { t: 'opts', mode: 'classic', ...opts });
  const run = (ms) => { for (let k = 0; k < ms / 100; k++) { t += 100; r.tick(); } };
  const until = (f, max = 200000) => { let k = 0; while (!f() && k < max) { run(100); k += 100; } assert.ok(f(), 'timed out in ' + r.phase); };
  const mine = (i) => { r.jobs = []; r.trades = []; r.startTurn(i); };
  return { r, run, until, mine };
}
const engine = () => new Engine(['', '', '', ''], { rules: { classic: true, jailRounds: 3 } });
const dice = (g, ...l) => { g.die = () => l.shift(); };

test('classic: whole games run to the end, solo and with four people away from the keyboard', () => {
  for (const n of [1, 2]) for (let k = 0; k < 6; k++) {
    const { r, run } = table(n, { rounds: 20 }); r.start(); let c = 0;
    while (r.phase !== 'over' && c++ < 30000) {
      for (let i = 0; i < n; i++) {
        if (r.phase === 'turn' && r.turn === i) r.handle(i, { t: 'roll' });
        if (r.phase === 'buy') r.handle(i, { t: 'buy', yes: true });
        if (r.phase === 'actions' && r.turn === i) r.handle(i, { t: 'ready', on: true });
      }
      run(500);
      if (r.g) { assert.ok(r.g.bank().towers >= 0); if (r.phase === 'turn') assert.ok(r.g.players.every((p) => p.cash >= 0)); }
    }
    assert.equal(r.phase, 'over'); assert.ok(r.g.round <= 20);
  }
});

test('classic: only the player whose turn it is moves; a double plays again, three go to jail', () => {
  const g = engine(); g.players.forEach((p) => { p.pos = 20; });
  dice(g, 3, 3); const rep = g.rollAll(1);
  assert.deepEqual(rep.map((x) => !!x), [false, true, false, false]); assert.equal(g.players[0].pos, 20); assert.equal(g.players[1].bonus, true);
  const { r, mine } = table(2); r.start(); mine(0); r.g.owner.fill(2);
  r.handle(1, { t: 'roll' }); assert.equal(r.phase, 'turn');
  r.handle(0, { t: 'roll' }); assert.equal(r.phase, 'roll');
  r.startActions(); r.g.players[0].bonus = true; r.g.players[0].jail = 0; r.g.players[0].cash = 900;
  r.handle(1, { t: 'ready', on: true }); assert.equal(r.phase, 'actions');
  r.handle(0, { t: 'ready', on: true }); assert.equal(r.phase, 'roll'); assert.equal(r.turn, 0);
  const h = engine(); h.owner.fill(-1); h.players[0].doubles = 2; dice(h, 3, 3); h.rollAll(0);
  assert.equal(h.players[0].pos, 10); assert.equal(h.players[0].jail, 3);
});

test('classic jail: 50 before rolling, or three tries and then pay', () => {
  const g = engine(); const p = g.players[0]; p.pos = 10; p.jail = 3; g.owner.fill(-1);
  assert.equal(g.jailCost(0), 50);
  dice(g, 1, 2, 1, 2, 4, 6); g.rollAll(0); g.rollAll(0); assert.equal(p.jail, 1); assert.equal(p.pos, 10);
  g.rollAll(0); assert.equal(p.jail, 0); assert.equal(p.pos, 20); assert.equal(p.cash, 1450);
  const { r, mine } = table(2); r.start(); r.g.players[0].jail = 3; r.g.players[0].pos = 10; mine(0);
  r.handle(1, { t: 'op', op: 'payJail' }); r.handle(0, { t: 'op', op: 'payJail' });
  assert.equal(r.g.players[0].jail, 0); assert.equal(r.g.players[0].cash, 1450);
});

test('classic: a refused deed goes to an open auction, and can go below list price', () => {
  const { r, run, mine } = table(4); r.start(); mine(0); r.g.owner.fill(-1); r.g.players[0].pos = 39; r.startTurnBuy();
  assert.equal(r.phase, 'buy'); r.handle(1, { t: 'buy', yes: true }); assert.equal(r.phase, 'buy');
  r.handle(0, { t: 'buy', yes: false }); assert.equal(r.phase, 'auction');
  r.handle(1, { t: 'bid', amount: 5 }); assert.equal(r.auctions[0].top, 0);
  r.handle(1, { t: 'bid', amount: 100 }); r.handle(2, { t: 'bid', amount: 105 }); assert.equal(r.auctions[0].by, 1);
  r.handle(0, { t: 'bid', amount: 110 }); r.handle(1, { t: 'bid', amount: 99999 }); assert.equal(r.auctions[0].by, 0);
  r.handle(0, { t: 'bid', amount: 0 }); assert.equal(r.auctions[0].out.length, 0); // the leader cannot walk away
  run(16000); assert.equal(r.phase, 'actions'); assert.equal(r.g.owner[39], 0); assert.equal(r.g.players[0].cash, 1390);
});

test('classic: bankruptcy hands the deeds to the creditor, who gets only what there was', () => {
  const g = engine(); g.owner.fill(-1); g.owner[39] = 1; g.owner[37] = 1; g.houses[39] = 5; g.owner[1] = 0; g.mort[1] = true;
  g.players[0].pos = 36; g.players[0].cash = 100; dice(g, 1, 2); g.rollAll(0);
  assert.ok(g.players[0].cash < 0); g.settle();
  assert.ok(g.players[0].out); assert.equal(g.owner[1], 1); assert.equal(g.mort[1], true); assert.equal(g.players[1].cash, 1600);
});

test('classic: deals and building only in your own turn; the bank runs out of houses', () => {
  const { r, mine } = table(2); r.start(); mine(0); r.g.owner.fill(-1); [1, 3].forEach((s) => { r.g.owner[s] = 1; }); [6, 8, 9].forEach((s) => { r.g.owner[s] = 0; });
  r.startActions();
  r.handle(1, { t: 'op', op: 'build', s: 1 }); assert.equal(r.g.houses[1], 0);
  r.handle(1, { t: 'trade', to: 0, give: [1], get: [], cash: 0 }); assert.equal(r.trades.length, 0);
  r.handle(0, { t: 'op', op: 'build', s: 6 }); assert.equal(r.g.houses[6], 1);
  r.handle(0, { t: 'trade', to: 1, give: [], get: [1], cash: 60 }); r.handle(1, { t: 'answer', id: r.trades[0].id, yes: true }); assert.equal(r.g.owner[1], 0);
  r.g.houses.fill(0); [11, 13, 14, 16, 18, 19, 21, 23].forEach((s) => { r.g.owner[s] = 2; r.g.houses[s] = 4; });
  assert.equal(r.g.bank().houses, 0); assert.equal(r.g.canBuild(0, 6), false);
});

test('classic: someone away is rolled for, then put on autopilot; alone, the game waits', () => {
  const { r, run, until } = table(2); r.start(); until(() => r.seats[0].auto || r.seats[1].auto, 900000);
  const a = table(1); a.r.start(); a.until(() => a.r.phase === 'turn' && a.r.turn === 0); a.run(300000);
  assert.equal(a.r.phase, 'turn'); assert.equal(a.r.turn, 0); assert.equal(a.r.seats[0].auto, false);
  assert.ok(run);
});
