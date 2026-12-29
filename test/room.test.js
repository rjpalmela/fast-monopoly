import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/room.js';
import { BOARD } from '../shared/board.js';

function table(n) {
  let t = 1000;
  const r = new Room('TEST1', { now: () => t });
  const box = [];
  for (let i = 0; i < n; i++) { r.addHuman({ name: 'P' + i, country: 'PT', token: 't' + i }); box[i] = []; r.attach(i, (m) => box[i].push(m)); }
  const run = (ms) => { for (let k = 0; k < ms / 100; k++) { t += 100; r.tick(); } };
  const until = (ph, max = 120000) => { let k = 0; while (r.phase !== ph && k < max) { run(100); k += 100; } assert.equal(r.phase, ph); };
  return { r, box, run, until, now: () => t };
}

test('solo player: a whole game runs, and waits for as long as they are away', () => {
  const { r, run, until } = table(1);
  r.handle(0, { t: 'opts', rounds: 20 }); r.handle(0, { t: 'start' });
  until('ready'); run(20 * 60000);
  assert.equal(r.phase, 'ready'); assert.equal(r.seats[0].auto, false);
  let n = 0;
  while (r.phase !== 'over' && n++ < 20000) { if (r.phase === 'ready' || r.phase === 'actions') r.handle(0, { t: 'ready', on: true }); if (r.phase === 'buy') r.handle(0, { t: 'buy', yes: true }); run(500); }
  assert.equal(r.phase, 'over'); assert.ok(r.g.round <= 20); assert.equal(r.result.ranking.length, 4);
});

test('two on one space: sealed bids, highest wins; bids stay hidden', () => {
  const { r, box, until } = table(2);
  r.start();
  r.phase = 'roll'; r.g.players.forEach((p, i) => { p.pos = i < 2 ? 39 : 0; p.jail = 0; p.bonus = false; p.cash = 1500; });
  r.g.owner.fill(-1); r.startBuy();
  r.handle(0, { t: 'buy', yes: true }); r.handle(1, { t: 'buy', yes: true });
  assert.equal(r.phase, 'auction');
  r.handle(0, { t: 'bid', amount: 430 });
  const seen = box[1].filter((m) => m.t === 'state').at(-1).auctions[0];
  assert.deepEqual(seen.done, [0]); assert.equal(seen.my, null); assert.ok(!JSON.stringify(seen).includes('430'));
  r.handle(1, { t: 'bid', amount: 500 });
  until('actions');
  assert.equal(r.g.owner[39], 1); assert.equal(r.g.players[1].cash, 1000); assert.equal(r.g.players[0].cash, 1500);
});

test('a tie goes to whoever has less cash; no bid counts as list price', () => {
  const { r, until } = table(2);
  r.start(); r.g.players.forEach((p, i) => { p.pos = i < 2 ? 39 : 0; p.jail = 0; p.bonus = false; }); r.g.owner.fill(-1);
  r.g.players[0].cash = 900; r.g.players[1].cash = 1200; r.startBuy();
  r.handle(0, { t: 'buy', yes: true }); r.handle(1, { t: 'buy', yes: true });
  until('actions');
  assert.equal(r.g.owner[39], 0); assert.equal(r.g.players[0].cash, 900 - BOARD[39].price);
});

test('absent player: vote after 30s, a tie moves on, autopilot, then back', () => {
  const { r, run, until } = table(3);
  r.start(); until('ready');
  r.handle(0, { t: 'ready', on: true }); r.handle(1, { t: 'ready', on: true });
  run(29000); assert.ok(!r.vote); run(2000); assert.ok(r.vote);
  r.handle(0, { t: 'vote', go: false }); r.handle(1, { t: 'vote', go: true });
  assert.equal(r.seats[2].auto, true); run(200);
  assert.equal(r.phase, 'roll'); assert.equal(r.g.round, 2);
  r.handle(2, { t: 'back' }); assert.equal(r.seats[2].auto, false);
});

test('vote to wait gives another 30 seconds', () => {
  const { r, run, until } = table(2);
  r.start(); until('ready'); r.handle(0, { t: 'ready', on: true }); run(31000);
  r.handle(0, { t: 'vote', go: false });
  assert.equal(r.seats[1].auto, false); run(25000); assert.equal(r.phase, 'ready'); assert.ok(!r.vote);
});

test('bonus time belongs to the player with the double', () => {
  const { r, run } = table(2);
  r.start(); r.g.owner.fill(-1); r.g.owner[1] = 0; r.g.owner[3] = 1;
  r.g.players.forEach((p) => { p.jail = 0; p.bonus = false; }); r.g.players[0].bonus = true;
  r.startActions(); run(31000);
  assert.equal(r.phase, 'actions');
  r.handle(1, { t: 'trade', to: 0, give: [3], get: [], cash: -50 }); assert.equal(r.trades.length, 0);
  r.handle(0, { t: 'trade', to: 1, give: [1], get: [], cash: -50 }); assert.equal(r.trades.length, 1);
  r.handle(1, { t: 'answer', id: r.trades[0].id, yes: true }); assert.equal(r.g.owner[1], 1);
  r.handle(0, { t: 'ready', on: true }); assert.equal(r.phase, 'ready');
});

test('garbage from a client changes nothing', () => {
  const { r, run } = table(2);
  r.start(); r.startActions();
  for (const m of [{ t: 'op', op: 'settle' }, { t: 'op', op: 'constructor' }, { t: 'op', op: 'build', s: 'x' }, { t: 'trade', to: 9, give: 'a', get: null }, { t: 'trade', to: 1, give: [1], get: [], cash: 'x' }, { t: 'bid', amount: -5 }, { t: 'answer', id: 77, yes: true }, { t: 'say', phrase: 'hack' }, {}]) r.handle(0, m);
  run(500); assert.equal(r.g.owner.filter((o) => o >= 0).length, 0);
});
