// The board as the rules see it. No names, no currency: those belong to each
// player's country pack. All amounts are in base units and multiples of 5.
export const RULES = {
  seats: 4,
  startCash: 1500,
  salary: 200,
  deal: 0, // deeds dealt to each player before round 1
  jailFee: 50, // multiplied by the rounds still to serve
  jailRounds: 6,
  jailRentFactor: 1, // share of rent a jailed owner still collects
  maxDoubles: 3,
  roundOptions: [20, 30, 40, 50, 100, 0], // 0: no limit, last one standing
  buyMs: 10000,
  auctionMs: 5000,
  actionsMs: 30000,
  doubleBonus: 1.5,
  shortMs: 15000, // extra time to buy when the player must raise the money first
  debtMs: 10000, // extra time for deals when a player is below zero
  waitMs: 30000,
  voteMs: 10000,
  offerMs: 20000, // to answer a deal; writing a counter-offer gives a fresh 30 s once
  counterMs: 30000,
  maxCounters: 4,
  // Classic mode: one player at a time, as in the original.
  classic: false,
  turnMs: 20000, // to throw the dice
  turnBuyMs: 20000,
  turnActionsMs: 60000,
  openMs: 10000, // open auction: first bid, then time after each new one
  rebidMs: 6000,
  bidStep: 10,
  bankHouses: 32,
  bankTowers: 12,
};

export const JAIL_POS = 10;

const r5 = (n) => Math.max(5, Math.round(n / 5) * 5);
const LOW = [5, 15, 42, 64, 88];
const HIGH = [4.2, 12.5, 29, 35, 41];

function street(group, price, slot) {
  const k = group / 7;
  const base = price * (0.045 + 0.08 * k);
  return {
    type: 'street', group, price, slot,
    houseCost: [50, 50, 100, 100, 150, 150, 200, 200][group],
    rent: [r5(base), ...LOW.map((l, i) => r5(base * (l + (HIGH[i] - l) * k)))],
  };
}
const transport = (slot) => ({ type: 'transport', price: 200, slot, rent: [25, 50, 100, 200] });
const utility = (slot) => ({ type: 'utility', price: 150, slot, mult: [5, 10] });
const card = (deck) => ({ type: 'card', deck });
const tax = (slot, amount) => ({ type: 'tax', slot, amount });

let n = 0;
const s = (g, p) => street(g, p, n++);
export const BOARD = [
  { type: 'start' }, s(0, 70), card('b'), s(0, 80), tax(0, 150), transport(0), s(1, 100), card('a'), s(1, 110), s(1, 130),
  { type: 'jail' }, s(2, 150), utility(0), s(2, 150), s(2, 170), transport(1), s(3, 190), card('b'), s(3, 200), s(3, 210),
  { type: 'park' }, s(4, 230), card('a'), s(4, 230), s(4, 250), transport(2), s(5, 270), s(5, 270), utility(1), s(5, 290),
  { type: 'gotojail' }, s(6, 310), s(6, 320), card('b'), s(6, 330), transport(3), card('a'), s(7, 360), tax(1, 100), s(7, 420),
];
BOARD.forEach((sp, i) => { sp.i = i; });

export const isProp = (i) => BOARD[i].price !== undefined;
export const PROPS = BOARD.filter((x) => x.price !== undefined).map((x) => x.i);
export const GROUPS = Array.from({ length: 8 }, (_, g) => BOARD.filter((x) => x.group === g).map((x) => x.i));
export const TRANSPORTS = BOARD.filter((x) => x.type === 'transport').map((x) => x.i);
export const UTILITIES = BOARD.filter((x) => x.type === 'utility').map((x) => x.i);
export const setOf = (i) => {
  const sp = BOARD[i];
  return sp.type === 'street' ? GROUPS[sp.group] : sp.type === 'transport' ? TRANSPORTS : UTILITIES;
};
export const mortgageValue = (i) => BOARD[i].price / 2;
export const unmortgageCost = (i) => Math.ceil((BOARD[i].price * 0.55) / 5) * 5;

export const CARDS = {
  a: [
    { id: 'a1', k: 'goto', to: 0 }, { id: 'a2', k: 'goto', to: 39 }, { id: 'a3', k: 'goto', to: 24 },
    { id: 'a4', k: 'transport' }, { id: 'a5', k: 'back', n: 3 }, { id: 'a6', k: 'jail' }, { id: 'a7', k: 'pass' },
    { id: 'a8', k: 'cash', amt: 150 }, { id: 'a9', k: 'cash', amt: -50 }, { id: 'a10', k: 'repairs', house: 25, hotel: 100 },
    { id: 'a11', k: 'each', amt: -25 }, { id: 'a12', k: 'cash', amt: 100 },
  ],
  b: [
    { id: 'b1', k: 'cash', amt: 200 }, { id: 'b2', k: 'cash', amt: -100 }, { id: 'b3', k: 'each', amt: 25 },
    { id: 'b4', k: 'cash', amt: 50 }, { id: 'b5', k: 'cash', amt: -50 }, { id: 'b6', k: 'jail' }, { id: 'b7', k: 'pass' },
    { id: 'b8', k: 'goto', to: 0 }, { id: 'b9', k: 'cash', amt: 100 }, { id: 'b10', k: 'cash', amt: -80 },
    { id: 'b11', k: 'cash', amt: 20 }, { id: 'b12', k: 'repairs', house: 30, hotel: 110 },
  ],
};
export const CARD = Object.fromEntries([...CARDS.a, ...CARDS.b].map((c) => [c.id, c]));
