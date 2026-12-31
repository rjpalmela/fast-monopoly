// Computer players: plain valuation, no language model.
import { BOARD, GROUPS, setOf } from './board.js';

export const PERSONAS = {
  bold: { reserve: 80, buy: 1.3, set: 2.5, rival: 0.35, margin: 0.02 },
  careful: { reserve: 320, buy: 1.0, set: 2.0, rival: 0.8, margin: 0.12 },
  dealer: { reserve: 180, buy: 1.1, set: 2.3, rival: 0.3, margin: 0.0 },
};

function value(g, i, st, owner = g.owner) {
  let v = 0;
  for (let s = 0; s < 40; s++) {
    if (owner[s] !== i) continue;
    const sp = BOARD[s]; const set = setOf(s);
    const n = set.filter((x) => owner[x] === i).length;
    let k;
    if (sp.type === 'street') k = n === set.length ? st.set : n === set.length - 1 && set.length === 3 ? 1.25 : 1;
    else if (sp.type === 'transport') k = 0.95 + 0.17 * (n - 1);
    else k = 0.85 + 0.2 * (n - 1);
    v += sp.price * k * (g.mort[s] ? 0.6 : 1);
  }
  return v;
}

function reserve(g, i, st) {
  // Keep more aside as rivals build.
  let worst = 0;
  for (let s = 0; s < 40; s++) if (g.owner[s] >= 0 && g.owner[s] !== i && g.houses[s]) worst = Math.max(worst, g.rent(s, 7));
  return Math.min(700, st.reserve + worst * (st.reserve / 500));
}

function gainOfOwning(g, i, st, s) {
  const o = [...g.owner]; o[s] = i;
  return value(g, i, st, o) - value(g, i, st);
}

export function wantsToBuy(g, i, persona) {
  const st = PERSONAS[persona]; const p = g.players[i]; const sp = BOARD[p.pos];
  if (p.cash < sp.price) return false;
  const gain = gainOfOwning(g, i, st, p.pos) * st.buy;
  const after = p.cash - sp.price;
  return gain > sp.price * 1.4 || after >= Math.min(st.reserve, reserve(g, i, st)) * (gain > sp.price ? 0.6 : 1);
}

export function bid(g, i, persona, s) {
  const st = PERSONAS[persona]; const p = g.players[i]; const price = BOARD[s].price;
  const top = Math.min(p.cash - st.reserve / 3, gainOfOwning(g, i, st, s) * st.buy * (0.85 + g.rng() * 0.3));
  return Math.max(price, Math.min(p.cash, Math.round(top / 10) * 10));
}

// Open auction: the most this player would pay. Unlike a sealed bid, it may be below the list price.
export function limit(g, i, persona, s) {
  const st = PERSONAS[persona];
  return Math.min(g.players[i].cash - st.reserve / 3, gainOfOwning(g, i, st, s) * st.buy * (0.85 + g.rng() * 0.3));
}

// What a trade is worth to player i, in base units.
export function tradeGain(g, i, persona, t) {
  const st = PERSONAS[persona] ?? PERSONAS.dealer;
  const o = [...g.owner];
  for (const s of t.give) o[s] = t.to;
  for (const s of t.get) o[s] = t.from;
  const other = i === t.from ? t.to : t.from;
  const mine = value(g, i, st, o) - value(g, i, st) + (i === t.from ? -t.cash : t.cash);
  const theirs = value(g, other, st, o) - value(g, other, st);
  let threat = 0;
  for (const set of GROUPS) if (set.every((s) => o[s] === other) && !set.every((s) => g.owner[s] === other)) threat += set.reduce((a, s) => a + BOARD[s].price, 0);
  return { mine: mine - threat * st.rival, theirs: theirs + (i === t.from ? t.cash : -t.cash) };
}

export function acceptsTrade(g, i, persona, t) {
  if (g.tradeError(t)) return false;
  const st = PERSONAS[persona];
  const size = [...t.give, ...t.get].reduce((a, s) => a + BOARD[s].price, 0) + Math.abs(t.cash);
  const p = g.players[i];
  const cashAfter = p.cash + (i === t.to ? t.cash : -t.cash);
  if (cashAfter < Math.min(st.reserve / 2, p.cash)) return false;
  return tradeGain(g, i, persona, t).mine > size * st.margin + 5;
}

// Same deeds, different money: the least this player would take, plus a little.
export function counterTrade(g, i, persona, t) {
  const st = PERSONAS[persona]; const other = g.players[t.from];
  const c = { from: i, to: t.from, give: t.get, get: t.give, cash: -t.cash };
  const list = [...c.give, ...c.get].reduce((a, s) => a + BOARD[s].price, 0);
  const target = list * (st.margin + 0.04 + g.rng() * 0.08) + 15;
  const now = tradeGain(g, i, persona, c);
  c.cash = Math.floor((c.cash + now.mine - target) / 10) * 10;
  if (c.cash === -t.cash || (c.cash < 0 && other.cash < -c.cash)) return null;
  // Do not insult people: the other side must not lose too much by it.
  if (tradeGain(g, i, persona, c).theirs < -list * 0.35) return null;
  return acceptsTrade(g, i, persona, c) ? c : null;
}

export function proposeTrade(g, i, persona, skip = () => false) {
  const st = PERSONAS[persona]; const me = g.players[i];
  if (me.jail || me.out) return null;
  let best = null;
  const free = (s) => !g.setHasHouses(s);
  const mine = g.propsOf(i).filter(free);
  for (const q of g.alive()) {
    if (q.i === i || q.jail || skip(q.i)) continue;
    for (const set of GROUPS) {
      const have = set.filter((s) => g.owner[s] === i);
      const get = set.filter((s) => g.owner[s] === q.i);
      if (!have.length || !get.length || have.length + get.length !== set.length || !get.every(free)) continue;
      for (const g1 of [[], ...mine.filter((s) => !set.includes(s)).map((s) => [s])]) {
        const base = { from: i, to: q.i, give: g1, get, cash: 0 };
        const e = tradeGain(g, i, persona, base);
        // Offer enough that the other side should come out ahead.
        const list = get.reduce((a, s) => a + BOARD[s].price, 0);
        let threat = 0;
        for (const gs of GROUPS) if (gs.every((s) => (g1.includes(s) ? q.i : g.owner[s]) === q.i) && gs.some((s) => g1.includes(s))) threat = 1;
        const sweet = list * (threat ? 0.1 : 0.45);
        let cash = Math.ceil((sweet - e.theirs) / 10) * 10;
        cash = Math.max(cash, -Math.max(0, q.cash - 150));
        cash = Math.trunc(cash / 10) * 10;
        const t = { ...base, cash };
        if (cash > me.cash - st.reserve / 2) continue;
        const score = e.mine - cash;
        if (score > list * (st.margin + 0.1) && !g.tradeError(t) && (!best || score > best.score)) best = { score, t };
      }
    }
  }
  return best?.t ?? null;
}

// Building, redeeming, raising money and leaving jail.
export function manage(g, i, persona) {
  const st = PERSONAS[persona]; const p = g.players[i]; const done = [];
  if (p.out) return done;
  if (p.cash < 0) for (const x of g.liquidate(i)) done.push(x);
  if (p.jail) {
    const open = g.owner.filter((o, s) => o < 0 && BOARD[s].price).length;
    if (open > 6 || persona === 'bold') {
      if (g.usePass(i)) done.push({ k: 'pass' });
      else if (p.cash - g.jailCost(i) > st.reserve + 200 && g.payJail(i)) done.push({ k: 'payJail' });
    }
  }
  const keep = reserve(g, i, st);
  for (let n = 0; n < 40; n++) {
    const opts = g.propsOf(i).filter((s) => g.canBuild(i, s) && p.cash - BOARD[s].houseCost >= keep);
    if (!opts.length) break;
    // Best rent gained per unit spent.
    opts.sort((a, b) => (BOARD[b].rent[g.houses[b] + 1] - BOARD[b].rent[g.houses[b]]) / BOARD[b].houseCost - (BOARD[a].rent[g.houses[a] + 1] - BOARD[a].rent[g.houses[a]]) / BOARD[a].houseCost);
    g.build(i, opts[0]); done.push({ k: 'build', s: opts[0] });
  }
  for (const s of g.propsOf(i).filter((x) => g.mort[x]).sort((a, b) => g.ownsSet(i, b) - g.ownsSet(i, a))) {
    if (p.cash - BOARD[s].price * 0.55 >= keep + 100 && g.unmortgage(i, s)) done.push({ k: 'unmortgage', s });
  }
  return done;
}
