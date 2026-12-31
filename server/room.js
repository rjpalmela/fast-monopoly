// One table. Owns the clock and who may act when; all rules live in Engine.
import { Engine } from '../shared/engine.js';
import { RULES, BOARD, isProp } from '../shared/board.js';
import * as ai from '../shared/ai.js';

const AI_KINDS = ['bold', 'careful', 'dealer'];
export const PHRASES = ['want', 'sell', 'nodeal', 'more', 'nice', 'thanks', 'hurry', 'ouch', 'wc', 'gg'];

export class Room {
  constructor(code, { now = Date.now, rng = Math.random, rules = {} } = {}) {
    this.code = code; this.now = now; this.rng = rng;
    this.rules = { ...RULES, ...rules };
    this.phase = 'lobby';
    this.opts = { rounds: 50, deal: 0, mode: 'fast' };
    this.seats = []; // humans, then AIs once the game starts
    this.trades = []; this.tradeId = 0;
    this.jobs = [];
    this.touched = now();
    this.dirty = false;
  }

  // ---- people -------------------------------------------------------------
  addHuman({ name, country, token }) {
    if (this.phase !== 'lobby' || this.seats.length >= 4) return -1;
    this.seats.push({ name, country, token, ai: null, send: null, auto: false, ready: false });
    this.dirty = true;
    return this.seats.length - 1;
  }
  attach(i, send) { this.seats[i].send = send; this.touched = this.now(); this.dirty = true; }
  detach(i, send) { if (this.seats[i]?.send === send) { this.seats[i].send = null; this.touched = this.now(); this.dirty = true; } }
  // Gone for good. In the lobby the seat is free again; in a game one of the computers takes it at once.
  leave(i) {
    const s = this.seats[i]; this.dirty = true;
    if (this.phase === 'lobby') return void this.seats.splice(i, 1);
    s.token = null; if (this.phase === 'over' || this.g.players[i].out) return;
    this.note('left', { i });
    Object.assign(s, { ai: AI_KINDS.find((k) => !this.seats.some((x) => x.ai === k)) ?? 'dealer', name: '', country: null, send: null, auto: false, ready: false, finish: false });
    if (this.phase === 'turn' && i === this.turn) { this.deadline = this.now() + 900; this.aiManage(i); }
    else if (this.phase === 'buy' && this.deciders.includes(i) && !(i in this.wants)) this.later(900, () => this.decide(i, ai.wantsToBuy(this.g, i, s.ai)));
    else if (this.phase === 'auction' && this.classic) this.nudge();
    else if (this.phase === 'auction') { const a = this.auctions.find((x) => x.who.includes(i) && !(i in x.bids)); if (a) this.later(900, () => this.bid(i, ai.bid(this.g, i, s.ai, a.s))); }
    else if (this.phase === 'actions' && (!this.classic || i === this.turn)) this.later(900, () => this.aiTurn(i));
    // An offer to someone who is no longer there gets the computer's answer.
    for (const x of this.trades) if (x.to === i) this.later(1200, () => this.aiAnswer(i, x.id));
  }
  // The first connected person runs the lobby, so it never gets stuck.
  get classic() { return this.opts.mode === 'classic'; }
  get host() { return Math.max(0, this.seats.findIndex((s) => s.send)); }
  humans() { return this.seats.map((s, i) => i).filter((i) => !this.seats[i].ai && !this.g?.players[i].out); }
  active() { return this.humans().filter((i) => !this.seats[i].auto); }
  connected() { return this.seats.some((s) => s.send); }
  canAct(i) { return !this.g.players[i].out && !this.seats[i].auto; }

  emit(msg) { for (const s of this.seats) s.send?.(msg); }
  note(k, data = {}) { this.emit({ t: 'note', k, ...data }); }
  later(ms, fn) { this.jobs.push({ at: this.now() + ms, fn }); }

  // ---- flow ---------------------------------------------------------------
  start() {
    if (this.phase !== 'lobby') return;
    this.seats = this.seats.filter((s) => s.send);
    if (!this.seats.length) return;
    const order = [...AI_KINDS].sort(() => this.rng() - 0.5);
    while (this.seats.length < 4) {
      const kind = order.pop();
      this.seats.push({ name: '', country: null, ai: kind, send: null, auto: false, ready: false });
    }
    this.g = new Engine(this.seats.map((s) => s.name), { rng: this.rng, rules: { ...this.rules, deal: this.opts.deal, ...(this.classic ? { classic: true, jailRounds: 3 } : {}) } });
    if (!this.classic) return this.roll();
    this.g.round = 1; this.first = Math.floor(this.rng() * 4);
    this.startTurn(this.first);
  }
  rematch() {
    if (this.phase !== 'over') return;
    this.seats = this.seats.filter((s) => !s.ai && s.send);
    for (const s of this.seats) { s.auto = false; s.ready = false; s.finish = false; }
    this.g = null; this.trades = []; this.jobs = []; this.phase = 'lobby'; this.dirty = true;
  }

  setPhase(name, ms) {
    this.phase = name; this.began = this.now(); this.deadline = ms == null ? null : this.began + ms;
    this.jobs = []; this.vote = null; this.dirty = true;
  }

  // ---- classic mode: one player at a time ----------------------------------
  startTurn(i) {
    this.turn = i; this.wants = {}; this.sold = []; for (const s of this.seats) s.ready = false;
    const s = this.seats[i];
    // Someone playing alone against the computers is never hurried.
    this.setPhase('turn', s.ai || s.auto ? 900 : this.active().length > 1 ? this.rules.turnMs : null);
    if (s.ai) this.aiManage(i);
  }
  throwDice(i) { if (this.phase === 'turn' && i === this.turn && this.canAct(i)) this.roll(); }
  startTurnBuy() {
    const i = this.turn; const p = this.g.players[i];
    if (!this.g.canBuy(i)) return this.startActions();
    const price = BOARD[p.pos].price;
    if (this.seats[i].auto || this.g.liquidValue(i) < price) return this.openAuction(p.pos);
    this.deciders = [i]; this.short = p.cash < price ? [i] : [];
    this.setPhase('buy', this.rules.turnBuyMs + (this.short.length ? this.rules.shortMs : 0));
    if (this.seats[i].ai) this.later(700 + this.rng() * 900, () => this.decide(i, ai.wantsToBuy(this.g, i, this.seats[i].ai)));
  }
  // Refused deeds go to an open auction, the player who refused included.
  openAuction(s) {
    const who = this.g.alive().filter((p) => !this.seats[p.i].auto && p.cash >= this.rules.bidStep).map((p) => p.i);
    if (!who.length) return this.startActions();
    this.auctions = [{ s, who, out: [], top: 0, by: -1, busy: {}, max: {} }];
    this.setPhase('auction', this.rules.openMs); this.nudge();
  }
  nudge() {
    const a = this.auctions[0];
    for (const i of a.who) {
      if (!this.seats[i].ai || i === a.by || a.busy[i] || a.out.includes(i)) continue;
      a.busy[i] = true;
      this.later(800 + this.rng() * 1800, () => {
        a.busy[i] = false; if (i === a.by) return;
        const max = (a.max[i] ??= ai.limit(this.g, i, this.seats[i].ai, a.s)); const next = a.top + this.rules.bidStep;
        if (max < next) return this.openBid(i, 0);
        // Big steps while it is cheap, small ones near the limit.
        this.openBid(i, Math.min(Math.floor(max / 10) * 10, a.top + Math.max(this.rules.bidStep, Math.floor((max - a.top) / 40) * 10)));
      });
    }
  }
  openBid(i, amount) {
    const a = this.auctions[0]; amount = Math.round(Number(amount) / 5) * 5;
    if (this.phase !== 'auction' || !a || !a.who.includes(i) || a.out.includes(i) || i === a.by || !this.canAct(i) || !Number.isFinite(amount)) return;
    if (amount === 0) { a.out.push(i); this.dirty = true; return; }
    if (amount < a.top + this.rules.bidStep || amount > this.g.players[i].cash) return;
    a.top = amount; a.by = i; this.dirty = true;
    this.deadline = Math.max(this.deadline, this.now() + this.rules.rebidMs); this.nudge();
  }
  endOpenAuction() {
    const a = this.auctions[0]; this.auctions = [];
    if (a.by >= 0) this.sale(a.by, a.s, a.top, true); else this.note('unsold', { s: a.s });
    this.startActions();
  }
  endTurn() {
    this.settleUp(); this.trades = [];
    const p = this.g.players[this.turn];
    const humansLeft = this.humans().length;
    if (!humansLeft || this.g.alive().length < 2) return this.finishGame(!humansLeft ? 'humans' : 'last');
    if (p.bonus && !p.out && !p.jail) return this.roll(); // a double: same player again
    let i = this.turn; let lap = false;
    do { i = (i + 1) % 4; if (i === this.first) lap = true; } while (this.g.players[i].out);
    if (lap) {
      if (this.agreed()) return this.finishGame('agreed');
      if (this.opts.rounds > 0 && this.g.round >= this.opts.rounds) return this.finishGame('rounds');
      this.g.round++;
    }
    this.startTurn(i);
  }
  tickClassic(t, due) {
    const s = this.seats[this.turn];
    if (this.phase === 'turn') {
      // Nobody at the table: the game waits.
      if (!this.connected()) { if (this.deadline !== null) this.deadline = t + this.rules.turnMs; return; }
      // Left alone or joined again since the turn began.
      if (this.deadline === null && (s.auto || this.active().length > 1)) { this.deadline = t + this.rules.turnMs; this.began = t; this.dirty = true; }
      if (!due) return;
      if (!s.ai && !s.auto && (s.idle = (s.idle ?? 0) + 1) > 1) { s.auto = true; this.note('auto', { i: this.turn }); }
      this.roll();
    } else if (this.phase === 'roll') { if (due) this.startTurnBuy(); }
    else if (this.phase === 'buy') {
      const i = this.turn; if (!due && !(i in this.wants) && !s.auto) return;
      const pos = this.g.players[i].pos;
      if (this.wants[i]) { this.sale(i, pos, BOARD[pos].price); this.startActions(); } else this.openAuction(pos);
    } else if (this.phase === 'auction') {
      const a = this.auctions[0];
      if (due || a.who.every((i) => i === a.by || a.out.includes(i) || this.seats[i].auto)) this.endOpenAuction();
    } else if (this.phase === 'actions') {
      const n = this.trades.length;
      this.trades = this.trades.filter((x) => x.until > t); if (n !== this.trades.length) this.dirty = true;
      // Whoever owes money out of turn gets the time to raise it.
      const owes = this.active().some((i) => i !== this.turn && this.g.players[i].cash < 0);
      if ((due || ((s.ready || s.auto || this.g.players[this.turn].out) && !owes)) && !this.trades.length) this.endTurn();
    }
  }

  roll() {
    this.trades = []; this.wants = {}; this.auctions = []; this.sold = [];
    for (const s of this.seats) s.ready = false;
    const report = this.g.rollAll(this.classic ? this.turn : null);
    const side = this.g.takeSide();
    // Leave time for dice, pawns and cards to play out on the table.
    const ms = Math.max(...report.map((r) => (r ? r.steps.reduce((a, x) => a + (x.t === 'move' ? Math.min(12, Math.abs(x.n)) * 130 + 200 : x.t === 'card' ? 1700 : 500), 0) : 0)));
    this.setPhase('roll', 1900 + ms + 1300);
    this.last = { round: this.g.round, report, side, ...(this.classic ? { turn: this.turn, net: this.g.net } : {}) };
    this.emit({ t: 'round', ...this.last });
  }

  startBuy() {
    const who = this.g.alive().filter((p) => this.g.canBuy(p.i) && !this.seats[p.i].auto
      && (p.cash >= 0 || this.g.liquidValue(p.i) >= BOARD[p.pos].price)).map((p) => p.i);
    this.deciders = who;
    if (!who.length) return this.startActions();
    // Cannot pay in cash, but could after mortgaging or selling houses.
    this.short = who.filter((i) => { const c = BOARD[this.g.players[i].pos].price; return this.g.players[i].cash < c && this.g.liquidValue(i) >= c; });
    this.setPhase('buy', this.rules.buyMs);
    this.deadline = this.began + Math.max(this.rules.buyMs, ...who.filter((i) => !this.seats[i].ai).map((i) => this.personalTime(i, this.rules.buyMs)));
    for (const i of who) if (this.seats[i].ai) this.later(800 + this.rng() * 2500, () => this.decide(i, ai.wantsToBuy(this.g, i, this.seats[i].ai)));
  }
  // Rolling a double gives half as much time again; starting deals in debt, or having to
  // raise money for a purchase, gives a fixed extra.
  personalTime(i, ms) {
    return ms * (this.g.players[i].bonus ? this.rules.doubleBonus : 1) + (this.phase === 'actions' && this.owing?.includes(i) ? this.rules.debtMs : 0)
      + (this.phase === 'buy' && this.short?.includes(i) ? this.rules.shortMs : 0);
  }
  personalDeadline(i, ms) { if (this.classic) return this.deadline ?? Infinity; return this.began + this.personalTime(i, ms); }

  decide(i, yes) {
    if (this.phase !== 'buy' || !this.deciders.includes(i) || i in this.wants || !this.canAct(i)) return;
    if (this.now() > this.personalDeadline(i, this.rules.buyMs) + 400) return;
    if (yes && this.g.players[i].cash < BOARD[this.g.players[i].pos].price) return;
    this.wants[i] = !!yes; this.dirty = true;
  }
  endBuy() {
    const by = {};
    for (const [i, y] of Object.entries(this.wants)) if (y) (by[this.g.players[i].pos] ??= []).push(+i);
    this.auctions = [];
    for (const [s, l] of Object.entries(by)) {
      if (l.length === 1) this.sale(l[0], +s, BOARD[s].price);
      else this.auctions.push({ s: +s, who: l, bids: {} });
    }
    if (!this.auctions.length) return this.startActions();
    const long = this.auctions.some((a) => a.who.some((i) => this.g.players[i].bonus && !this.seats[i].ai));
    this.setPhase('auction', this.rules.auctionMs * (long ? this.rules.doubleBonus : 1) + 600);
    for (const a of this.auctions) for (const i of a.who) if (this.seats[i].ai) this.later(700 + this.rng() * 2500, () => this.bid(i, ai.bid(this.g, i, this.seats[i].ai, a.s)));
  }
  bid(i, amount) {
    const a = this.auctions.find((x) => x.who.includes(i));
    if (this.phase !== 'auction' || !a || i in a.bids || !this.canAct(i)) return;
    if (this.now() > this.personalDeadline(i, this.rules.auctionMs) + 1000) return;
    amount = Math.round(Number(amount) / 5) * 5;
    if (!Number.isFinite(amount)) return;
    if (amount !== 0) amount = Math.max(BOARD[a.s].price, Math.min(this.g.players[i].cash, amount));
    a.bids[i] = amount; this.dirty = true;
  }
  endAuction() {
    for (const a of this.auctions) {
      // Someone who said yes but sent no bid stands at the list price.
      const l = a.who.map((i) => ({ i, amt: a.bids[i] ?? BOARD[a.s].price, r: this.rng() })).filter((b) => b.amt > 0)
        .sort((x, y) => y.amt - x.amt || this.g.players[x.i].cash - this.g.players[y.i].cash || x.r - y.r);
      this.note('auction', { s: a.s, bids: l.map(({ i, amt }) => ({ i, amt })), winner: l[0]?.i ?? -1 });
      if (l[0]) this.sale(l[0].i, a.s, l[0].amt, true);
    }
    this.auctions = [];
    this.startActions();
  }
  sale(i, s, amt, auction = false) {
    if (this.g.buy(i, s, amt)) { this.sold.push({ i, s, amt }); this.note('bought', { i, s, amt, auction }); }
  }

  startActions() {
    this.owing = this.g.alive().filter((p) => p.cash < 0).map((p) => p.i);
    if (this.classic) {
      const i = this.turn; this.setPhase('actions', this.rules.turnActionsMs + (this.owing.length ? this.rules.debtMs : 0));
      for (const k of this.owing) if (k !== i && this.seats[k].ai) this.aiManage(k);
      if (this.seats[i].ai) this.later(700 + this.rng() * 900, () => this.aiTurn(i));
      return;
    }
    this.setPhase('actions', this.rules.actionsMs);
    this.deadline = this.began + Math.max(this.rules.actionsMs, ...this.active().map((i) => this.personalTime(i, this.rules.actionsMs)));
    for (const p of this.g.alive()) {
      if (!this.seats[p.i].ai) continue;
      this.later(1200 + this.rng() * 5000, () => this.aiTurn(p.i));
      this.later(9000 + this.rng() * 8000, () => { if (!p.out) this.aiManage(p.i); });
    }
  }
  aiManage(i) { for (const d of ai.manage(this.g, i, this.seats[i].ai)) this.note(d.k, { i, s: d.s }); this.dirty = true; }
  aiTurn(i) {
    if (this.seats[i].ready || this.g.players[i].out) return;
    this.aiManage(i);
    this.seats[i].refused ??= {};
    // Do not pester someone who has just said no.
    const t = ai.proposeTrade(this.g, i, this.seats[i].ai, (q) => this.seats[q].auto || (this.seats[i].refused[q] ?? -9) > this.g.round - 4 || this.trades.some((x) => x.to === q));
    if (t) this.propose(i, t);
    this.seats[i].ready = true; this.dirty = true;
  }

  // In the bonus time only players who rolled a double may start something new;
  // everyone else can still answer.
  mayStart(i) {
    return this.phase === 'actions' && this.canAct(i) && (!this.classic || i === this.turn) && this.now() <= this.personalDeadline(i, this.rules.actionsMs) + 300;
  }
  // A counter-offer answers an offer, so it is allowed after time is up too.
  propose(i, raw, parent = null) {
    if (!parent && !this.mayStart(i) && !this.seats[i].ai) return;
    const list = (l) => (Array.isArray(l) ? [...new Set(l.filter((s) => Number.isInteger(s) && s >= 0 && s < 40 && isProp(s)))] : []);
    const cash = Math.round(Number(raw.cash) / 5) * 5;
    const t = { from: i, to: Number(raw.to), give: list(raw.give), get: list(raw.get), cash: Number.isFinite(cash) ? cash : 0 };
    if (parent) t.to = parent.from;
    if (!Number.isInteger(t.to) || this.g.tradeError(t) || this.seats[t.to].auto) return void this.seats[i].send?.({ t: 'note', k: 'badTrade' });
    this.trades = this.trades.filter((x) => x !== parent && !(x.from === i && x.to === t.to));
    t.id = ++this.tradeId; t.until = this.now() + this.rules.offerMs; t.n = parent ? parent.n + 1 : 0;
    if (parent) this.note('countered', { trade: { from: t.from, to: t.to } });
    this.trades.push(t); this.dirty = true;
    const q = this.seats[t.to];
    if (q.ai) this.later(1500 + this.rng() * 2500, () => this.aiAnswer(t.to, t.id));
    else q.ready = false; // an offer deserves a look
  }
  aiAnswer(i, id) {
    const t = this.trades.find((x) => x.id === id); if (!t || this.phase !== 'actions') return;
    const kind = this.seats[i].ai; const yes = ai.acceptsTrade(this.g, i, kind, t);
    const c = !yes && t.n < this.rules.maxCounters && !this.g.tradeError(t) ? ai.counterTrade(this.g, i, kind, t) : null;
    if (c) this.propose(i, c, t); else this.answer(i, id, yes);
  }
  // Someone is writing a counter-offer: keep the original on the table, once.
  hold(i, id) {
    const t = this.trades.find((x) => x.id === id && x.to === i);
    if (!t || t.held || !this.canAct(i) || t.n >= this.rules.maxCounters) return;
    t.held = true; t.until = this.now() + this.rules.counterMs; this.dirty = true;
  }
  counter(i, m) {
    const t = this.trades.find((x) => x.id === m.id && x.to === i);
    if (this.phase !== 'actions' || !this.canAct(i)) return;
    if (!t || t.n >= this.rules.maxCounters) return void this.seats[i].send?.({ t: 'note', k: 'badTrade' });
    this.propose(i, m, t);
  }
  answer(i, id, yes) {
    const t = this.trades.find((x) => x.id === id);
    if (!t || this.phase !== 'actions') return;
    if (i === t.from && !yes) { this.trades = this.trades.filter((x) => x !== t); this.dirty = true; return; }
    if (i !== t.to || !this.canAct(i)) return;
    this.trades = this.trades.filter((x) => x !== t);
    const ok = yes && this.g.trade(t);
    if (!ok) (this.seats[t.from].refused ??= {})[t.to] = this.g.round;
    this.note(ok ? 'traded' : 'refused', { trade: t });
    // Anything that touched these deeds is no longer valid.
    if (ok) this.trades = this.trades.filter((x) => !this.g.tradeError(x));
    this.dirty = true;
  }

  manage(i, op, s) {
    const door = op === 'payJail' || op === 'usePass';
    // Classic: you settle with the jail before throwing the dice; the rest is done in your own turn.
    if (this.classic && door !== (this.phase === 'turn')) return;
    const free = (this.classic && ((door && i === this.turn) || (this.phase === 'actions' && this.g?.players[i].cash < 0))) || this.phase === 'buy' || this.phase === 'auction' || this.mayStart(i);
    if (!this.g || !free || !this.canAct(i)) return;
    const raise = ['mortgage', 'sell', 'raise'].includes(op);
    if (!raise && !door && !this.mayStart(i)) return;
    if (door && !this.classic && this.phase !== 'actions') return;
    if (op === 'raise') { // sell just enough to get out of debt
      if (this.g.players[i].cash >= 0) return;
      for (const d of this.g.liquidate(i)) this.note(d.k, { i, s: d.s });
      this.trades = this.trades.filter((x) => !this.g.tradeError(x));
      this.dirty = true; return;
    }
    if (!['mortgage', 'unmortgage', 'build', 'sell', 'payJail', 'usePass'].includes(op)) return;
    if (s !== undefined && !(Number.isInteger(s) && s >= 0 && s < 40)) return;
    if (this.g[op](i, s)) {
      this.note(op === 'usePass' ? 'pass' : op, { i, s });
      this.trades = this.trades.filter((x) => !this.g.tradeError(x));
      this.dirty = true;
    }
  }
  setReady(i, on) {
    if (!this.canAct(i) || !['actions', 'ready'].includes(this.phase)) return;
    if (this.phase === 'ready' && !on) return;
    if (this.classic && i !== this.turn) return;
    this.seats[i].ready = !!on; this.dirty = true;
  }
  // The game stops at the end of the round once every person at the table wants it.
  setFinish(i, on) {
    const s = this.seats[i]; if (!this.canAct(i) || !!s.finish === !!on) return;
    s.finish = !!on; this.dirty = true;
    if (on) this.note('finish', { i });
  }
  say(i, phrase, s) {
    if (!PHRASES.includes(phrase)) return;
    const seat = this.seats[i];
    if (this.now() - (seat.said ?? 0) < 900) return;
    seat.said = this.now();
    this.emit({ t: 'say', i, phrase, s: Number.isInteger(s) && s >= 0 && s < 40 && isProp(s) ? s : null });
  }
  comeBack(i) { if (this.seats[i].auto) { this.seats[i].auto = false; this.note('back', { i }); this.dirty = true; } }

  settleUp() { for (const x of this.g.settle()) this.note(x.bust ? 'bust' : 'forced', { i: x.i, sold: x.sold }); }
  agreed() { return this.active().length > 0 && this.active().every((i) => this.seats[i].finish); }
  finishGame(why) { this.setPhase('over', null); this.result = { ranking: this.g.ranking(), why }; }
  endActions() {
    this.settleUp();
    this.trades = [];
    const humansLeft = this.humans().length;
    const limit = this.opts.rounds > 0 && this.g.round >= this.opts.rounds;
    const agreed = this.agreed();
    if (limit || agreed || !humansLeft || this.g.alive().length < 2) {
      return this.finishGame(agreed && !limit ? 'agreed' : !humansLeft ? 'humans' : this.g.alive().length < 2 ? 'last' : 'rounds');
    }
    this.setPhase('ready', null);
    this.patience = this.now() + this.rules.waitMs;
  }

  waiting() { return this.active().filter((i) => !this.seats[i].ready); }
  castVote(i, go) {
    if (!this.vote || !this.canAct(i) || !this.seats[i].ready) return;
    this.vote.by[i] = !!go; this.dirty = true;
  }

  tick() {
    const t = this.now();
    if (this.phase === 'lobby' || this.phase === 'over') return this.flush();
    for (const j of this.jobs.filter((x) => x.at <= t)) { this.jobs = this.jobs.filter((x) => x !== j); j.fn(); }
    const due = this.deadline !== null && t >= this.deadline;

    if (this.classic) { this.tickClassic(t, due); return this.flush(); }
    if (this.phase === 'roll') { if (due) this.startBuy(); }
    else if (this.phase === 'buy') { if (due || this.deciders.every((i) => i in this.wants || this.seats[i].auto)) this.endBuy(); }
    else if (this.phase === 'auction') { if (due || this.auctions.every((a) => a.who.every((i) => i in a.bids || this.seats[i].auto))) this.endAuction(); }
    else if (this.phase === 'actions') {
      const n = this.trades.length;
      this.trades = this.trades.filter((x) => x.until > t);
      if (n !== this.trades.length) this.dirty = true;
      const busy = (i) => !this.seats[i].ready && t < this.personalDeadline(i, this.rules.actionsMs);
      const working = this.active().filter(busy);
      // Humans are done early: let the computers have their turn at once instead of being skipped.
      if (!working.length && !due) for (const p of this.g.alive()) if (this.seats[p.i].ai && !this.seats[p.i].ready) this.aiTurn(p.i);
      // A deal already on the table may finish after time is up; nothing new can start.
      const pending = this.active().some(busy);
      if ((due || !pending) && !this.trades.length) {
        for (const p of this.g.alive()) if (this.seats[p.i].ai && !this.seats[p.i].ready) this.aiManage(p.i);
        this.endActions();
      }
    } else if (this.phase === 'ready') {
      const w = this.waiting();
      if (!this.connected()) { this.patience = t + this.rules.waitMs; this.vote = null; }
      else if (!w.length) this.roll();
      else {
        const voters = this.active().filter((i) => this.seats[i].ready);
        if (!voters.length) { this.patience = t + this.rules.waitMs; this.vote = null; }
        else if (!this.vote && t >= this.patience) { this.vote = { by: {}, until: t + this.rules.voteMs }; this.dirty = true; }
        else if (this.vote && (t >= this.vote.until || voters.every((i) => i in this.vote.by))) {
          const go = voters.filter((i) => this.vote.by[i] === true).length;
          const wait = voters.filter((i) => this.vote.by[i] === false).length;
          this.vote = null; this.dirty = true;
          if (go >= wait) for (const i of w) { this.seats[i].auto = true; this.note('auto', { i }); }
          else this.patience = t + this.rules.waitMs;
        }
      }
    }
    this.flush();
  }

  // ---- what each player sees ----------------------------------------------
  view(i) {
    const g = this.g; const t = this.now();
    const v = {
      t: 'state', code: this.code, you: i, host: this.host, phase: this.phase, opts: this.opts,
      left: this.deadline === null || this.deadline === undefined ? null : Math.max(0, this.deadline - t),
      seats: this.seats.map((s) => ({ name: s.name, country: s.country, ai: s.ai, on: !!s.ai || !!s.send, auto: s.auto, ready: s.ready, finish: !!s.finish })),
    };
    if (!g) return v;
    v.round = g.round;
    v.players = g.players.map(({ cash, pos, jail, pass, bonus, out, doubles }, k) => ({ cash, pos, jail, pass, bonus, out, doubles, worth: g.netWorth(k) }));
    v.owner = g.owner; v.houses = g.houses; v.mort = g.mort;
    v.talks = this.trades.map((x) => [x.from, x.to]);
    v.trades = this.trades.filter((x) => x.from === i || x.to === i).map((x) => ({ ...x, left: x.until - t }));
    if (['buy', 'auction', 'actions'].includes(this.phase)) {
      const ms = { buy: this.rules.buyMs, auction: this.rules.auctionMs, actions: this.rules.actionsMs }[this.phase];
      v.mine = Math.max(0, this.personalDeadline(i, ms) - t);
      v.span = this.personalTime(i, ms);
      v.liquid = g.players[i].out ? 0 : g.liquidValue(i);
    }
    if (this.classic) {
      v.classic = true; v.turn = this.turn; v.bank = g.bank(); v.span = this.deadline === null ? null : this.deadline - this.began; v.mine = v.left;
      v.liquid = g.players[i].out ? 0 : g.liquidValue(i);
    }
    if (this.phase === 'buy') v.buy = { deciders: this.deciders, done: Object.keys(this.wants).map(Number), my: this.wants[i] ?? null };
    if (this.phase === 'auction' && this.classic) v.auctions = this.auctions.map((a) => ({ s: a.s, who: a.who, done: a.out, my: a.out.includes(i) ? 0 : null, top: a.top, by: a.by }));
    else if (this.phase === 'auction') v.auctions = this.auctions.map((a) => ({ s: a.s, who: a.who, done: Object.keys(a.bids).map(Number), my: a.bids[i] ?? null }));
    if (this.phase === 'ready') {
      v.waiting = this.waiting();
      v.patience = Math.max(0, this.patience - t);
      v.vote = this.vote && { done: Object.keys(this.vote.by).map(Number), left: this.vote.until - t };
    }
    if (this.phase === 'over') v.result = this.result;
    return v;
  }
  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    this.seats.forEach((s, i) => s.send?.(this.view(i)));
  }

  // ---- messages from a player ----------------------------------------------
  handle(i, m) {
    this.touched = this.now(); this.seats[i].idle = 0;
    const inLobby = this.phase === 'lobby';
    switch (m.t) {
      case 'opts':
        if (!inLobby || i !== this.host) return;
        if (this.rules.roundOptions.includes(m.rounds)) this.opts.rounds = m.rounds;
        if (m.mode === 'fast' || m.mode === 'classic') this.opts.mode = m.mode;
        if (m.deal === 0 || m.deal === 3) this.opts.deal = m.deal;
        this.dirty = true; break;
      case 'leave': this.leave(i); break;
      case 'me': this.seats[i].name = m.name ?? this.seats[i].name; if (m.country) this.seats[i].country = m.country; this.dirty = true; break;
      case 'start': if (i === this.host) this.start(); break;
      case 'rematch': this.rematch(); break;
      case 'say': if (!inLobby) this.say(i, m.phrase, m.s); break;
      default:
        if (inLobby || this.phase === 'over' || !this.g) return;
        if (m.t === 'back') this.comeBack(i);
        else if (m.t === 'buy') this.decide(i, m.yes);
        else if (m.t === 'bid') { if (this.classic) this.openBid(i, m.amount); else this.bid(i, m.amount); }
        else if (m.t === 'roll') { if (this.classic) this.throwDice(i); }
        else if (m.t === 'op') this.manage(i, m.op, m.s);
        else if (m.t === 'trade') this.propose(i, m);
        else if (m.t === 'counter') this.counter(i, m);
        else if (m.t === 'hold') this.hold(i, m.id);
        else if (m.t === 'answer') this.answer(i, m.id, m.yes);
        else if (m.t === 'ready') this.setReady(i, m.on);
        else if (m.t === 'finish') this.setFinish(i, m.on);
        else if (m.t === 'vote') this.castVote(i, m.go);
    }
    this.tick();
  }
}
