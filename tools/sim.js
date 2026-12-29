// Plays many all-AI games to check balance. node tools/sim.js [games]
import { Engine } from '../shared/engine.js';
import { BOARD, PROPS } from '../shared/board.js';
import * as ai from '../shared/ai.js';
const N = +process.argv[2] || 2000;
const kinds = ['bold', 'careful', 'dealer'];

function play(rounds, rules) {
  const g = new Engine(['A', 'B', 'C', 'D'], { rules });
  const who = g.players.map((p) => kinds[Math.floor(Math.random() * 3)]);
  const st = { jailLate: [0, 0], freeLate: [0, 0], double: 0, contested: 0, sold: null, who, trades: 0, sets: 0 };
  while (g.round < rounds && g.alive().length > 1) {
    const jailed = g.players.map((p) => !!p.jail);
    const rep = g.rollAll(); g.takeSide();
    if (rep.some((r) => r?.double)) st.double++;
    rep.forEach((r, i) => { if (r && g.round > rounds / 2) { const k = jailed[i] ? st.jailLate : st.freeLate; k[0] += r.net; k[1]++; } });
    const want = {};
    for (const p of g.alive()) if (g.canBuy(p.i) && ai.wantsToBuy(g, p.i, who[p.i])) (want[p.pos] ??= []).push(p.i);
    for (const [s, l] of Object.entries(want)) {
      if (l.length === 1) g.buy(l[0], +s, BOARD[s].price);
      else { st.contested++; const b = l.map((i) => [ai.bid(g, i, who[i], +s), i]).sort((a, c) => c[0] - a[0] || g.players[a[1]].cash - g.players[c[1]].cash)[0]; g.buy(b[1], +s, b[0]); }
    }
    for (const p of g.alive()) {
      ai.manage(g, p.i, who[p.i]);
      const t = ai.proposeTrade(g, p.i, who[p.i]);
      if (t && ai.acceptsTrade(g, t.to, who[t.to], t)) { g.trade(t); st.trades++; }
    }
    g.settle();
    if (st.sold === null && PROPS.every((s) => g.owner[s] >= 0)) st.sold = g.round;
  }
  st.rounds = g.round; st.out = g.players.filter((p) => p.out).length; st.win = g.ranking()[0].i;
  st.houses = g.houses.reduce((a, b) => a + b, 0);
  return st;
}
for (const rounds of [20, 30, 40]) for (const deal of [0, 2, 3]) {
  const r = Array.from({ length: N }, () => play(rounds, { deal }));
  const avg = (fn) => r.reduce((a, x) => a + fn(x), 0) / N;
  const per = (k) => (r.reduce((a, x) => a + x[k][0], 0) / r.reduce((a, x) => a + x[k][1], 0)).toFixed(0);
  const wins = Object.fromEntries(kinds.map((k) => [k, (100 * r.filter((x) => x.who[x.win] === k).length / r.reduce((a, x) => a + x.who.filter((w) => w === k).length, 0)).toFixed(0) + '%']));
  console.log(`rounds ${rounds} deal ${deal} | len ${avg((x) => x.rounds).toFixed(1)} bust ${avg((x) => x.out).toFixed(2)} trades ${avg((x) => x.trades).toFixed(1)} houses ${avg((x) => x.houses).toFixed(1)} contested ${avg((x) => x.contested).toFixed(1)} doubleRounds ${(100 * avg((x) => x.double / x.rounds)).toFixed(0)}% soldOut ${(100 * avg((x) => x.sold !== null)).toFixed(0)}% | net/round late: jailed ${per('jailLate')} free ${per('freeLate')} | win ${JSON.stringify(wins)}`);
}
