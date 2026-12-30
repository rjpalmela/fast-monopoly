// The table behind the first screen: four computer players in a real game,
// with the same rules and the same AI as at the server, but no sound.
import { Engine } from '../shared/engine.js';
import { BOARD } from '../shared/board.js';
import * as ai from '../shared/ai.js';

const KINDS = ['dealer', 'bold', 'careful', 'dealer'];
const WARMUP = 14; // rounds already played when you arrive, so there is something to look at
const LAST = 80;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function buy(g) {
  const want = {};
  for (const p of g.alive()) if (g.canBuy(p.i) && ai.wantsToBuy(g, p.i, KINDS[p.i])) (want[p.pos] ??= []).push(p.i);
  for (const [s, l] of Object.entries(want)) {
    const [amt, i] = l.length === 1 ? [BOARD[s].price, l[0]] : l.map((k) => [ai.bid(g, k, KINDS[k], +s), k]).sort((a, b) => b[0] - a[0] || g.players[a[1]].cash - g.players[b[1]].cash)[0];
    g.buy(i, +s, amt);
  }
}
function deal(g) {
  for (const p of g.alive()) {
    ai.manage(g, p.i, KINDS[p.i]);
    const t = ai.proposeTrade(g, p.i, KINDS[p.i]);
    if (t && ai.acceptsTrade(g, t.to, KINDS[t.to], t)) g.trade(t);
  }
  g.settle();
}
const finished = (g) => g.round >= LAST || g.alive().length < 3;
export function newGame() {
  for (;;) {
    const g = new Engine(['', '', '', ''], { rules: { deal: 3 } });
    while (g.round < WARMUP) { g.rollAll(); g.takeSide(); buy(g); deal(g); }
    if (g.alive().length === 4) return g;
  }
}

export class Demo {
  constructor(table, cardFace) { this.table = table; this.cardFace = cardFace; this.run = 0; this.g = null; }
  stop() { this.run++; }
  // Also called when the language or the streets change: same game, new look.
  start(still) {
    const run = ++this.run; this.g ??= newGame(); this.show(); this.table.setView('table');
    if (!still) this.loop(run).catch((e) => console.error('demo stopped', e));
  }
  show() {
    const g = this.g; const t = this.table;
    t.setDeeds(g.owner, g.mort); t.setHouses(g.houses); t.setCash(g.players.map((p) => p.cash));
    t.setPawns(g.players.map((p) => p.pos), g.players.map((p) => p.jail), g.players.map((p) => p.out));
  }
  async loop(run) {
    const live = () => run === this.run;
    const t = this.table;
    await wait(1200);
    while (live()) {
      // One tick of the table first: with the page in the background nothing moves, so the game waits too.
      await t.tween(1, () => {}); if (!live()) return;
      const g = this.g; const report = g.rollAll(); g.takeSide();
      t.jailed = t.jailed.map((_, i) => (report[i]?.steps.some((s) => s.t === 'stay') ? 1 : 0));
      t.throwDice(report, () => {});
      await wait(1900); if (!live()) return;
      await Promise.all(report.map((r, i) => (r ? this.walk(r, i, live) : null))); if (!live()) return;
      this.show(); await wait(700); if (!live()) return;
      buy(g); this.show(); await wait(1300); if (!live()) return;
      deal(g); this.show(); await wait(1800); if (!live()) return;
      if (finished(g)) { await wait(1500); if (!live()) return; this.g = newGame(); this.show(); await wait(1500); }
    }
  }
  async walk(r, i, live) {
    for (const s of r.steps) {
      if (!live()) return;
      if (s.t === 'move') { await this.table.hop(i, s.from, s.n); await wait(200); }
      else if (s.t === 'jail') { this.table.jailed[i] = 1; await this.table.slide(i, 10); }
      else if (s.t === 'free') { this.table.jailed[i] = 0; await wait(400); }
      else if (s.t === 'card') await this.table.showCard(i, s.id, this.cardFace(s, 512));
    }
  }
}
