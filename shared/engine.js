// Pure rules: no clocks, no network. The room decides when things happen,
// the engine decides what is legal and what it costs.
import { BOARD, RULES, CARDS, GROUPS, PROPS, TRANSPORTS, UTILITIES, JAIL_POS, isProp, setOf, mortgageValue, unmortgageCost } from './board.js';

export class Engine {
  constructor(names, { rng = Math.random, rules = {} } = {}) {
    this.rng = rng;
    this.rules = { ...RULES, ...rules };
    this.round = 0;
    this.players = names.map((name, i) => ({
      i, name, cash: this.rules.startCash, pos: 0, jail: 0, pass: 0, doubles: 0, bonus: false, out: 0,
    }));
    this.owner = Array(40).fill(-1);
    this.houses = Array(40).fill(0);
    this.mort = Array(40).fill(false);
    // Optional quick start: a few deeds each, dealt at random.
    if (this.rules.deal) {
      const pool = this.shuffle(PROPS);
      for (let k = 0; k < this.rules.deal; k++) for (const p of this.players) this.owner[pool.pop()] = p.i;
    }
    this.decks = { a: this.shuffle(CARDS.a), b: this.shuffle(CARDS.b) };
  }

  shuffle(list) {
    const l = [...list];
    for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
    return l;
  }
  die() { return 1 + Math.floor(this.rng() * 6); }
  alive() { return this.players.filter((p) => !p.out); }
  propsOf(i) { return PROPS.filter((s) => this.owner[s] === i); }
  ownsSet(i, s) { return setOf(s).every((x) => this.owner[x] === i); }
  setHasHouses(s) { return BOARD[s].type === 'street' && setOf(s).some((x) => this.houses[x] > 0); }

  rent(s, diceSum) {
    const sp = BOARD[s]; const o = this.owner[s];
    if (o < 0 || this.mort[s]) return 0;
    let r;
    if (sp.type === 'street') r = this.houses[s] ? sp.rent[this.houses[s]] : sp.rent[0] * (this.ownsSet(o, s) ? 2 : 1);
    else if (sp.type === 'transport') r = sp.rent[TRANSPORTS.filter((x) => this.owner[x] === o).length - 1];
    else r = diceSum * sp.mult[UTILITIES.filter((x) => this.owner[x] === o).length - 1];
    if (this.players[o].jail) r = Math.round((r * this.rules.jailRentFactor) / 5) * 5;
    return r;
  }

  // Everyone rolls, moves and settles at once. Ownership cannot change during
  // this step, so rents follow the owners at the start of the round. Cash may
  // go below zero: only the balance at the end of the round counts.
  // In classic mode only one player rolls, and the room counts the rounds.
  rollAll(only = null) {
    if (only === null) this.round++;
    const delta = this.players.map(() => 0);
    // Who is in jail is also frozen, so the order of seats never matters.
    const jailedAtStart = this.players.map((p) => p.jail);
    const report = [];
    const pending = [];
    for (const p of this.players) {
      p.bonus = false;
      if (p.out || (only !== null && p.i !== only)) { report.push(null); continue; }
      const dice = [this.die(), this.die()];
      const dbl = dice[0] === dice[1];
      const rep = { dice, double: dbl, steps: [], ledger: [] };
      report.push(rep);
      const money = (k, amt, extra = {}) => { delta[p.i] += amt; rep.ledger.push({ k, amt, ...extra }); if (amt < 0) p.creditor = extra.to ?? -1; };
      if (jailedAtStart[p.i]) {
        if (dbl) { p.jail = 0; rep.steps.push({ t: 'free', how: 'double' }); }
        else if (--p.jail > 0) { rep.steps.push({ t: 'stay', left: p.jail }); continue; }
        else { rep.steps.push({ t: 'free', how: 'served' }); if (this.rules.classic) money('tax', -this.rules.jailFee, { s: JAIL_POS }); }
        p.doubles = 0;
      } else if (dbl) {
        p.doubles++;
        if (p.doubles >= this.rules.maxDoubles) { pending.push([p, rep]); continue; }
        p.bonus = true;
      } else p.doubles = 0;
      this.advance(p, dice[0] + dice[1], rep, money);
      this.land(p, dice[0] + dice[1], rep, money, delta, report, jailedAtStart, pending);
    }
    for (const [p, rep] of pending) this.sendToJail(p, rep);
    this.players.forEach((p, i) => {
      if (p.out) return;
      p.cash += delta[i];
      if (!report[i]) return;
      report[i].net = delta[i];
      report[i].pos = p.pos;
    });
    this.net = delta;
    return report;
  }

  advance(p, n, rep, money) {
    const from = p.pos;
    p.pos = (from + n + 40) % 40;
    rep.steps.push({ t: 'move', from, to: p.pos, n });
    if (n > 0 && from + n >= 40) money('salary', this.rules.salary);
  }

  sendToJail(p, rep) {
    p.pos = JAIL_POS; p.jail = this.rules.jailRounds; p.doubles = 0; p.bonus = false;
    rep.steps.push({ t: 'jail' });
  }

  land(p, sum, rep, money, delta, report, jailedAtStart, pending, depth = 0) {
    const sp = BOARD[p.pos];
    if (sp.type === 'tax') return money('tax', -sp.amount, { s: p.pos });
    if (sp.type === 'gotojail') return void pending.push([p, rep]);
    if (isProp(p.pos)) {
      const o = this.owner[p.pos];
      if (o < 0 || o === p.i) return;
      // Temporarily restore the owner's jail status from the start of the round.
      const q = this.players[o]; const now = q.jail; q.jail = jailedAtStart[o];
      const r = this.rent(p.pos, sum);
      q.jail = now;
      if (!r) return;
      money('rent', -r, { s: p.pos, to: o });
      this.credit(o, r, { k: 'rentIn', s: p.pos, from: p.i }, delta);
      return;
    }
    if (sp.type !== 'card' || depth > 2) return;
    if (!this.decks[sp.deck].length) this.decks[sp.deck] = this.shuffle(CARDS[sp.deck]);
    const c = this.decks[sp.deck].pop();
    rep.steps.push({ t: 'card', id: c.id, deck: sp.deck });
    const go = (n) => { this.advance(p, n, rep, money); this.land(p, sum, rep, money, delta, report, jailedAtStart, pending, depth + 1); };
    if (c.k === 'cash') money('card', c.amt, { id: c.id });
    else if (c.k === 'goto') go((c.to - p.pos + 40) % 40);
    else if (c.k === 'back') go(-c.n);
    else if (c.k === 'transport') go((TRANSPORTS.find((t) => t > p.pos) ?? TRANSPORTS[0] + 40) - p.pos);
    else if (c.k === 'jail') pending.push([p, rep]);
    else if (c.k === 'pass') p.pass++;
    else if (c.k === 'repairs') {
      const cost = this.propsOf(p.i).reduce((a, s) => a + (this.houses[s] === 5 ? c.hotel : this.houses[s] * c.house), 0);
      if (cost) money('card', -cost, { id: c.id });
    } else if (c.k === 'each') {
      const others = this.alive().filter((q) => q !== p);
      money('card', c.amt * others.length, { id: c.id });
      for (const q of others) this.credit(q.i, -c.amt, { k: 'each', id: c.id, from: p.i }, delta);
    }
  }

  // Income caused by another player; the reports are merged by the caller's client.
  credit(i, amt, entry, delta) {
    if (amt < 0) this.players[i].creditor = entry.from;
    delta[i] += amt;
    (this.side ??= []).push({ i, amt, ...entry });
  }
  takeSide() { const s = this.side ?? []; this.side = []; return s; }

  canBuy(i) {
    const p = this.players[i];
    return !p.out && !p.jail && isProp(p.pos) && this.owner[p.pos] < 0;
  }
  buy(i, s, price) {
    const p = this.players[i];
    if (this.owner[s] >= 0 || p.cash < price) return false;
    p.cash -= price; this.owner[s] = i;
    return true;
  }

  canMortgage(i, s) { return this.owner[s] === i && !this.mort[s] && !this.setHasHouses(s); }
  mortgage(i, s) {
    if (!this.canMortgage(i, s)) return false;
    this.mort[s] = true; this.players[i].cash += mortgageValue(s); return true;
  }
  canUnmortgage(i, s) { return this.owner[s] === i && this.mort[s] && this.players[i].cash >= unmortgageCost(s); }
  unmortgage(i, s) {
    if (!this.canUnmortgage(i, s)) return false;
    this.mort[s] = false; this.players[i].cash -= unmortgageCost(s); return true;
  }
  canBuild(i, s) {
    const sp = BOARD[s]; const p = this.players[i];
    if (sp.type !== 'street' || (p.jail && !this.rules.classic) || p.out || !this.ownsSet(i, s) || this.houses[s] >= 5 || p.cash < sp.houseCost) return false;
    const set = GROUPS[sp.group];
    if (this.rules.classic && !(this.houses[s] === 4 ? this.bank().towers > 0 : this.bank().houses > 0)) return false;
    return !set.some((x) => this.mort[x]) && this.houses[s] === Math.min(...set.map((x) => this.houses[x]));
  }
  // The classic bank runs out of houses and towers; the fast game has no limit.
  bank() {
    return { houses: this.rules.bankHouses - this.houses.reduce((a, n) => a + (n < 5 ? n : 0), 0), towers: this.rules.bankTowers - this.houses.filter((n) => n === 5).length };
  }
  build(i, s) {
    if (!this.canBuild(i, s)) return false;
    this.houses[s]++; this.players[i].cash -= BOARD[s].houseCost; return true;
  }
  canSell(i, s) {
    return this.owner[s] === i && this.houses[s] > 0 && this.houses[s] === Math.max(...setOf(s).map((x) => this.houses[x]));
  }
  sell(i, s) {
    if (!this.canSell(i, s)) return false;
    this.houses[s]--; this.players[i].cash += BOARD[s].houseCost / 2; return true;
  }

  jailCost(i) { return this.rules.classic ? (this.players[i].jail ? this.rules.jailFee : 0) : this.players[i].jail * this.rules.jailFee; }
  payJail(i) {
    const p = this.players[i]; const c = this.jailCost(i);
    if (!p.jail || p.cash < c) return false;
    p.cash -= c; p.jail = 0; return true;
  }
  usePass(i) {
    const p = this.players[i];
    if (!p.jail || !p.pass) return false;
    p.pass--; p.jail = 0; return true;
  }

  // trade: { from, to, give:[spaces], get:[spaces], cash } — cash > 0 goes from -> to.
  tradeError(t) {
    const a = this.players[t.from]; const b = this.players[t.to];
    if (!a || !b || a === b || a.out || b.out) return 'player';
    if ((a.jail || b.jail) && !this.rules.classic) return 'jail';
    if (!t.give.length && !t.get.length) return 'empty';
    if (new Set([...t.give, ...t.get]).size !== t.give.length + t.get.length) return 'dup';
    if (t.give.some((s) => this.owner[s] !== t.from || this.setHasHouses(s))) return 'give';
    if (t.get.some((s) => this.owner[s] !== t.to || this.setHasHouses(s))) return 'get';
    if (t.cash > 0 && a.cash < t.cash) return 'cash';
    if (t.cash < 0 && b.cash < -t.cash) return 'cash';
    return null;
  }
  trade(t) {
    if (this.tradeError(t)) return false;
    for (const s of t.give) this.owner[s] = t.to;
    for (const s of t.get) this.owner[s] = t.from;
    this.players[t.from].cash -= t.cash; this.players[t.to].cash += t.cash;
    return true;
  }

  liquidValue(i) {
    return this.players[i].cash + this.propsOf(i).reduce((a, s) => a + (this.mort[s] ? 0 : mortgageValue(s)) + (this.houses[s] * (BOARD[s].houseCost ?? 0)) / 2, 0);
  }

  // Fixed order: mortgage loose deeds, cheapest first; then sell buildings,
  // then mortgage what is left.
  liquidate(i) {
    const p = this.players[i]; const sold = [];
    const loose = () => this.propsOf(i).filter((s) => this.canMortgage(i, s))
      .sort((a, b) => (this.ownsSet(i, a) - this.ownsSet(i, b)) || BOARD[a].price - BOARD[b].price);
    while (p.cash < 0) {
      const m = loose();
      const partial = m.find((s) => !(BOARD[s].type === 'street' && this.ownsSet(i, s)));
      if (partial !== undefined) { this.mortgage(i, partial); sold.push({ k: 'mortgage', s: partial }); continue; }
      const h = this.propsOf(i).filter((s) => this.canSell(i, s)).sort((a, b) => BOARD[a].price - BOARD[b].price)[0];
      if (h !== undefined) { this.sell(i, h); sold.push({ k: 'sell', s: h }); continue; }
      if (m.length) { this.mortgage(i, m[0]); sold.push({ k: 'mortgage', s: m[0] }); continue; }
      break;
    }
    return sold;
  }

  // End of round: whoever is still below zero is liquidated, and only then bankrupt.
  settle() {
    const out = [];
    for (const p of this.alive()) {
      if (p.cash >= 0) continue;
      const sold = this.liquidate(p.i);
      const bust = p.cash < 0;
      if (bust) {
        const heir = this.rules.classic ? this.players[p.creditor] : null;
        if (heir && !heir.out && heir !== p) {
          // Classic: the creditor gets what there was, not what was owed, and takes the deeds.
          heir.cash = Math.max(0, heir.cash + p.cash);
          for (const s of this.propsOf(p.i)) this.owner[s] = heir.i;
        }
        this.fallen = (this.fallen ?? 0) + 1;
        p.out = this.rules.classic ? this.fallen : this.round || 1; p.cash = 0; p.jail = 0; p.pass = 0;
        for (const s of this.propsOf(p.i)) { this.owner[s] = -1; this.houses[s] = 0; this.mort[s] = false; }
      }
      out.push({ i: p.i, sold, bust });
    }
    return out;
  }

  netWorth(i) {
    const p = this.players[i];
    if (p.out) return 0;
    return p.cash + this.propsOf(i).reduce((a, s) => a + (this.mort[s] ? mortgageValue(s) : BOARD[s].price) + this.houses[s] * (BOARD[s].houseCost ?? 0), 0);
  }
  ranking() {
    return this.players.map((p) => ({ i: p.i, worth: this.netWorth(p.i), out: p.out }))
      .sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || (a.out ? b.out - a.out : b.worth - a.worth));
  }
}
