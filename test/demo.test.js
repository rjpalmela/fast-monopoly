import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, Demo } from '../client/demo.js';

test('demo behind the first screen: starts mid-game with everyone in, and stops when told', async () => {
  for (let i = 0; i < 50; i++) { const g = newGame(); assert.equal(g.alive().length, 4); assert.ok(g.owner.some((o) => o >= 0)); }
  const calls = []; const table = new Proxy({ jailed: [0, 0, 0, 0] }, { get: (o, k) => (k in o ? o[k] : async () => { calls.push(k); }) });
  const d = new Demo(table, () => null); d.start(); d.stop();
  await new Promise((r) => setTimeout(r, 1300));
  assert.ok(calls.includes('setDeeds')); assert.ok(!calls.includes('throwDice'));
});
