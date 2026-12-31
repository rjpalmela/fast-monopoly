import './style.css';
import { BOARD, PROPS, CARD, RULES, isProp, setOf, mortgageValue, unmortgageCost } from '../shared/board.js';
import { PACKS, guessCountry } from './packs.js';
import { translator, LANGS, LANG_NAMES } from './i18n.js';
import { you3, termsUrl, nickInput, langSelect } from './you3.js';
import { GUIDE } from './guide.js';
import { Table } from './scene.js';
import { Demo } from './demo.js';
import { GROUP_COLORS, PLAYER_COLORS, ICONS, drawCard } from './textures.js';
import { play, unlock } from './sound.js';

const TITLE = 'Blockrush'; // provisional: one place to rename
const AI_NAMES = { bold: 'Rocco', careful: 'Ada', dealer: 'Milo' };
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  drop(k) { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};
// Language, nickname and sound are the same in every You+3 game: see you3.js. The names on the right are where this game kept them before.
const oldSound = store.get('sound');
you3.init({ game: 'blockrush', old: { lang: store.get('lang'), nick: store.get('name'), music: oldSound === 'fx' || oldSound === 'off' ? 0 : null, fx: oldSound === 'off' ? 0 : null }, busy: () => live(S) && S.phase !== 'over', how: () => openGuide(), full: () => goFull(),
  leave: () => (S ? { text: t('leave'), note: S.phase === 'lobby' || S.phase === 'over' ? null : t(S.seats.some((s, i) => !s?.ai && s?.on && i !== S.you) ? 'leaveNote' : 'leaveAlone'), run: leave } : null) });
for (const k of ['lang', 'name', 'sound']) store.drop(k);
const el = (id) => document.getElementById(id);
const ui = el('ui');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Handlers live in a table on the element, so an update can swap them without
// replacing the element itself.
function listen(e, type) {
  if (e._types?.has(type)) return;
  (e._types ??= new Set()).add(type);
  e.addEventListener(type, (ev) => {
    // An offer that has only just popped up must not catch a tap meant for what was there before.
    const p = e.closest('.deal,.strip'); if (type === 'click' && ev.isTrusted && p?._born && performance.now() - p._born < 450) return;
    e._on?.[type]?.(ev);
  });
}
// Update the page in place. A button keeps its element while its label is the
// same, so a tap survives anything else changing on the table meanwhile.
function keyed(parent) {
  const n = {};
  return [...parent.childNodes].map((c) => {
    const base = c._k ?? c.id ?? '';
    const name = base !== '' ? `${c.nodeName}:${base}` : c.nodeName === 'BUTTON' ? `BUTTON=${c.textContent}` : c.nodeName;
    n[name] = (n[name] ?? 0) + 1; return [`${name}#${n[name]}`, c];
  });
}
function morph(old, next) {
  if (old.nodeType === 3) { if (old.data !== next.data) old.data = next.data; return; }
  for (const a of [...old.attributes]) if (!next.hasAttribute(a.name) && !(a.name === 'style' && old.classList.contains('pie'))) old.removeAttribute(a.name);
  const pie = old.classList.contains('pie') && next.classList.contains('pie');
  for (const a of next.attributes) if (!pie && old.getAttribute(a.name) !== a.value) old.setAttribute(a.name, a.value);
  old._on = next._on; for (const type of Object.keys(next._on ?? {})) listen(old, type);
  if (pie) return;
  if (old.nodeName === 'INPUT') { if (old.type === 'checkbox') old.checked = next.checked; return; }
  children(old, next);
  if (old.nodeName === 'SELECT' && old.value !== next.value) old.value = next.value;
}
function children(old, next) {
  const have = new Map(keyed(old)); const want = keyed(next); let at = old.firstChild;
  for (const [k, n] of want) {
    let o = have.get(k);
    if (o && o._keep === n._keep) { have.delete(k); if (!o._keep) morph(o, n); }
    else { o = n; if (n.classList?.contains('deal') || n.classList?.contains('strip')) n._born = performance.now(); }
    if (o === at) at = at.nextSibling; else old.insertBefore(o, at);
  }
  for (const o of have.values()) o.remove();
}
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'k') e._k = v;
    else if (k.startsWith('on')) { (e._on ??= {})[k.slice(2)] = v; listen(e, k.slice(2)); }
    else if (k === 'style') for (const [p, x] of Object.entries(v)) e.style.setProperty(p, x);
    else if (k === 'value' || k === 'checked' || k === 'disabled') { e[k] = v; if (k !== 'value') e.setAttribute(k, ''); }
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter((x) => x != null && x !== false));
  return e;
}
const svg = (name) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', EXTRA[name] ?? ICONS[name]); s.append(p); return s; };
const EXTRA = {
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
};

// ---- what this player sees --------------------------------------------------
let country = PACKS[store.get('country')] ? store.get('country') : guessCountry();
let lang = you3.lang;
let t; let fmt; let nameOf;
function applyLocale() {
  const pack = PACKS[country]; t = translator(lang);
  const loc = { pt: pack.code === 'BR' ? 'pt-BR' : 'pt-PT', en: pack.code === 'US' ? 'en-US' : 'en-GB', es: 'es-ES', fr: pack.code === 'CH' ? 'fr-CH' : 'fr-FR', de: pack.code === 'CH' ? 'de-CH' : 'de-DE', it: 'it-IT' }[lang];
  const nf = new Intl.NumberFormat(loc, { style: 'currency', currency: pack.currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0, minimumFractionDigits: 0, useGrouping: 'always' });
  fmt = (n) => nf.format(Math.round(n * pack.rate)).replace(/\u00a0|\u202f/g, '\u00a0');
  nameOf = (i) => {
    const s = BOARD[i];
    return s.type === 'street' ? pack.streets[s.slot] : s.type === 'transport' ? pack.stations[s.slot] : s.type === 'utility' ? t('sp_util' + s.slot) : s.type === 'tax' ? t('sp_tax' + s.slot) : s.type === 'card' ? t('sp_' + s.deck) : t('sp_' + s.type);
  };
  document.documentElement.lang = lang; el('rotate').textContent = t('rotate');
}
applyLocale();

// ---- connection ---------------------------------------------------------------
let ws; let S = null; let stateAt = 0; let code = new URLSearchParams(location.search).get('m')?.toUpperCase() ?? null;
let error = null; let lost = false; let retry = 0; let joined = false; let away = null; let pendingFirst = null;
const send = (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  ws.onopen = () => {
    retry = 0; lost = false;
    const at = code ?? store.get('last'); const token = at && store.get('seat-' + at); if (token) send({ t: code ? 'join' : 'look', code: at, token, peek: true });
    if (pendingFirst) { send(pendingFirst); pendingFirst = null; }
    render();
  };
  ws.onmessage = (e) => receive(JSON.parse(e.data));
  ws.onclose = () => { lost = true; render(); setTimeout(connect, Math.min(5000, 400 * 2 ** retry++)); };
}
function enter(m) { error = null; unlock(); if (ws?.readyState === 1) send(m); else { pendingFirst = m; render(); } }

function leave() { send({ t: 'leave' }); store.drop('seat-' + code); store.drop('last'); setTimeout(() => { location.href = '/'; }, 150); }

function receive(m) {
  if (m.t === 'joined') { code = m.code; joined = true; store.set('seat-' + code, m.token); store.set('last', code); away = null; error = null; history.replaceState(null, '', location.pathname + '?m=' + code); }
  else if (m.t === 'error') { error = t(m.k); if (S) { S = null; demoTable(); } joined = false; code = null; history.replaceState(null, '', '/'); render(); }
  // The table this browser was last at: the first screen offers the way back.
  else if (m.t === 'seat') { away = m.there && !code ? m.code : null; if (!m.there) store.drop('last'); render(); }
  else if (m.t === 'state') {
    const before = S; S = m; stateAt = performance.now();
    if (before?.players && !animating && before.players[m.you]?.cash < 0 && m.players?.[m.you].cash >= 0 && !m.players[m.you].out) { showToast(t('debtDone')); play.gain(); }
    if (m.players) { ensureTable(); if (!animating) applyTable(); }
    else { ready3d = false; feed = []; }
    if (before?.phase !== m.phase) phaseChanged(before);
    render();
  } else if (m.t === 'round') playRound(m);
  else if (m.t === 'note') note(m);
  else if (m.t === 'say') { bubbles[m.i] = t('q_' + m.phrase, { s: m.s != null ? nameOf(m.s) : '…' }); if (m.i !== S?.you) play.ping(); render(); clearTimeout(bubbleT[m.i]); bubbleT[m.i] = setTimeout(() => { delete bubbles[m.i]; render(); }, 5000); }
}

// ---- table --------------------------------------------------------------------
const low = matchMedia('(pointer:coarse)').matches || innerHeight < 500;
let table = null; let ready3d = false; let animating = false; let animId = 0; let shown = null; let deltas = null;
const bubbles = {}; const bubbleT = {}; let feed = []; let myCard = null; let toast = null;
const who = (i) => { const s = S.seats[i]; return s.ai ? AI_NAMES[s.ai] : s.name || t('playerN', { n: i + 1 }); };

try { table = new Table(el('table'), { low }); table.onPick = pick; } catch (e) { console.error('WebGL unavailable', e); }
const look = () => ({ nameOf, t, fmt });
const cardFace = (s, size) => { const c = CARD[s.id]; return drawCard(s.id, size, { text: t(s.id, { m: fmt(Math.abs(c.amt ?? c.house ?? 0)), n: fmt(c.hotel ?? 0), s: c.to != null ? nameOf(c.to) : '' }), title: t('sp_' + s.deck) }); };
const demo = table && new Demo(table, cardFace);
function ensureTable() {
  if (ready3d) return;
  demo?.stop();
  ready3d = true; shown = S.players.map((p) => p.cash);
  table?.setup({ me: S.you, look: look() }); table?.setView('table');
}
function demoTable() {
  // Behind the lobby: four computer players at it, seen from the player's own country.
  if (!table) return;
  demo.stop(); table.setup({ me: 0, look: look() });
  demo.start(matchMedia('(prefers-reduced-motion:reduce)').matches);
}
function applyTable() {
  if (!S?.players) return;
  shown = S.players.map((p) => p.cash);
  if (!table) return;
  table.setDeeds(S.owner, S.mort); table.setHouses(S.houses); table.setCash(shown);
  table.setPawns(S.players.map((p) => p.pos), S.players.map((p) => p.jail), S.players.map((p) => p.out));
}

const color = (i) => PLAYER_COLORS[i];
function log(text, i) { feed.push({ text, i, at: Date.now() }); feed = feed.slice(-(innerHeight < 480 ? 5 : 8)); }
setInterval(() => { const n = feed.length; feed = feed.filter((f) => Date.now() - f.at < 14000); if (n !== feed.length) render(); }, 1000);

async function playRound(m) {
  const id = ++animId; animating = true; deltas = null; myCard = null; toast = null;
  if (m.turn === undefined || m.turn === S?.you || panel?.k !== 'deeds') panel = null;
  if (!S) return;
  // The state for this round follows this message; wait for it if the table is new.
  if (!ready3d) { await wait(60); if (!ready3d || id !== animId) { animating = false; return; } }
  if (table) {
    table.tweens.clear(); table.highlight(null); table.setView('roll');
    table.jailed = table.jailed.map((j, i) => (m.turn !== undefined && m.turn !== i ? j : m.report[i]?.steps.some((s) => s.t === 'stay') ? 1 : 0));
    table.throwDice(m.report, play.die);
  }
  render();
  await wait(1900); if (id !== animId) return;
  m.report.forEach((r, i) => { if (r && r.dice[0] === r.dice[1] && i === S.you && !r.steps.some((s) => s.t === 'jail')) if (S.players[i].bonus) showToast(t(S.classic ? 'bonusAgain' : 'bonus')); });
  await Promise.race([Promise.all(m.report.map((r, i) => (r ? walk(r, i, id) : null))), wait((S.left ?? 9000) - 300 > 1500 ? Math.max(1500, (S.left ?? 9000) - 1200) : 9000)]);
  if (id !== animId) return;
  for (const l of m.report.flatMap((r, i) => (r ? r.ledger.map((x) => ({ ...x, p: i })) : []))) {
    const v = { p: who(l.p), m: fmt(Math.abs(l.amt)), s: l.s != null ? nameOf(l.s) : '' };
    if (l.k === 'rent') log(t('n_rent', { ...v, q: who(l.to) }), l.p); else if (l.k === 'tax') log(t('n_tax', v), l.p); else if (l.k === 'salary') log(t('n_salary', v), l.p);
  }
  m.report.forEach((r, i) => r?.steps.forEach((s) => { if (s.t === 'jail') log(t('n_jail', { p: who(i) }), i); if (s.t === 'free') log(t('n_free', { p: who(i) }), i); }));
  deltas = m.net ?? m.report.map((r) => r?.net ?? 0);
  const mine = deltas[S.you]; if (mine > 0) play.gain(); else if (mine < 0) play.loss();
  animating = false; myCard = null; applyTable(); phaseView();
  if (inDebt()) play.alarm();
  render();
}
async function walk(r, i, id) {
  let pos = null;
  for (const s of r.steps) {
    if (id !== animId) return;
    if (s.t === 'move') { pos = s.to; if (table) await table.hop(i, s.from, s.n, i === S.you ? play.tap : null); await wait(200); }
    else if (s.t === 'jail') { if (table) { table.jailed[i] = 1; await table.slide(i, 10); } }
    else if (s.t === 'free') { if (table) table.jailed[i] = 0; await wait(400); }
    else if (s.t === 'stay') await wait(400);
    else if (s.t === 'card') {
      const cv = cardFace(s, i === S.you ? 880 : 512); play.card();
      if (i === S.you) { myCard = cv; render(); await wait(1700); myCard = null; render(); } else if (table) await table.showCard(i, s.id, cv);
    }
  }
}

function note(m) {
  if (!S?.players) return;
  const v = { p: m.i != null ? who(m.i) : '', s: m.s != null ? nameOf(m.s) : '', m: m.amt != null ? fmt(m.amt) : '' };
  if (m.k === 'badTrade') return showToast(t('badTrade'));
  if (m.k === 'auction') log(t('n_auction', { s: v.s, l: m.bids.map((b) => `${who(b.i)} ${fmt(b.amt)}`).join(', ') || '–' }), m.winner);
  else if (['traded', 'refused', 'countered'].includes(m.k)) { log(t('n_' + m.k, { p: who(m.trade.from), q: who(m.trade.to) }), m.k === 'refused' ? m.trade.to : m.trade.from); if (m.k === 'traded') play.buy(); }
  else if (m.k === 'pass' || m.k === 'payJail') log(t('n_free', v), m.i);
  else { log(t('n_' + m.k, v), m.i); if (m.k === 'bought' || (m.k === 'build' && m.i === S.you)) play.buy(); }
  render();
}
let toastT;
function showToast(x) { toast = x; render(); clearTimeout(toastT); toastT = setTimeout(() => { toast = null; render(); }, 2600); }

// A round of cheese that gets eaten: the slice left is the time left.
const pie = (size) => h('div', { class: 'pie ' + size, role: 'timer' }, h('b', {}));
function timing() {
  if (animating || !S?.players) return null;
  const since = performance.now() - stateAt;
  if (S.classic) return S.span ? { left: myLeft(), total: S.span } : null;
  if (S.phase === 'ready') return S.vote ? { left: Math.max(0, S.vote.left - since), total: RULES.voteMs } : null;
  const base = { buy: RULES.buyMs, auction: RULES.auctionMs, actions: RULES.actionsMs }[S.phase];
  return base ? { left: myLeft(), total: S.span ?? base } : null;
}

// ---- panels -------------------------------------------------------------------
let panel = null; let bidDraft = null; let draft = { to: null, give: [], get: [], cash: 0 };
function phaseChanged(before) {
  bidDraft = null; if (S.phase === 'actions') debtShut = 0;
  if (S.phase === 'over' && before?.phase !== 'over') { setTimeout(() => play.win(), 200); panel = null; }
  if (S.phase === 'lobby') { panel = null; if (before && before.phase !== 'lobby') demoTable(); }
  if (S.phase !== 'actions') { draft.counter = null; if (panel?.k === 'trade') panel = null; if (panel?.k === 'deeds' && S.phase !== 'buy' && !(S.classic && !myTurn())) panel = null; }
  if (!animating) phaseView();
}
function phaseView() {
  if (!table || !S?.players) return;
  const mine = S.players[S.you].pos;
  const lot = S.classic && S.phase === 'auction' ? S.auctions[0].s : null;
  if (lot !== null) { table.setView('space', lot); table.highlight(lot); }
  else if ((S.phase === 'buy' && S.buy.deciders.includes(S.you)) || (S.phase === 'auction' && S.auctions.some((a) => a.who.includes(S.you)))) { table.setView('space', mine); table.highlight(mine); }
  else if (S.phase !== 'roll') { table.setView('table'); table.highlight(panel?.k === 'space' ? panel.s : null); }
}
function pick(s) {
  if (!S?.players || animating) return;
  panel = s == null ? null : { k: 'space', s }; table?.highlight(s);
  if (S.phase === 'actions' || S.phase === 'ready') table?.setView(s == null || s === undefined ? 'table' : table.view, table.focus, true);
  render();
}
function open(k) { panel = panel?.k === k ? null : { k }; table?.highlight(null); if (k === 'trade') draft = { to: null, give: [], get: [], cash: 0 }; render(); }

const groupColor = (s) => { const b = BOARD[s]; return b.type === 'street' ? GROUP_COLORS[b.group] : b.type === 'transport' ? '#56666F' : '#A8935A'; };
const ownsSet = (i, s) => setOf(s).every((x) => S.owner[x] === i);
const setBuilt = (s) => BOARD[s].type === 'street' && setOf(s).some((x) => S.houses[x]);
const me = () => S.players[S.you];
const props = (i) => PROPS.filter((s) => S.owner[s] === i);
const live = (s) => !!s?.players;
const alive = (i) => !S.players[i].out;
const canDecide = () => alive(S.you) && !S.seats[S.you].auto;
const myLeft = () => Math.max(0, (S.mine ?? S.left ?? 0) - (performance.now() - stateAt));
const canStart = () => S.phase === 'actions' && canDecide() && myLeft() > 0 && myTurn();
// Classic mode: one player at a time. In the fast game it is always everyone's turn.
const myTurn = () => !S.classic || S.turn === S.you;
// A player in jail makes no deals in the fast game; in the classic one they do.
const shut = (i) => S.players[i].jail && !S.classic;

function deed(s) {
  const b = BOARD[s]; const o = S.owner[s]; const rows = []; const n = o >= 0 ? setOf(s).filter((x) => S.owner[x] === o).length : 0;
  const row = (a, v, now) => rows.push(h('tr', { class: now && !S.mort[s] ? 'now' : null }, h('td', {}, a), h('td', {}, v)));
  if (b.type === 'street') {
    const full = o >= 0 && n === setOf(s).length; const k = S.houses[s];
    row(t('rent'), fmt(b.rent[0]), o >= 0 && !full); row(t('rentSet'), fmt(b.rent[0] * 2), full && !k);
    for (let i = 1; i <= 5; i++) row(i === 5 ? t('tower') : i === 1 ? t('house1') : t('houses', { n: i }), fmt(b.rent[i]), k === i);
    row(t('houseCost'), fmt(b.houseCost));
  } else if (b.type === 'transport') b.rent.forEach((r, i) => row(t('owns', { n: i + 1 }), fmt(r), n === i + 1));
  else b.mult.forEach((r, i) => row(t('owns', { n: i + 1 }), t('dice', { n: fmt(r) }), n === i + 1));
  return h('div', { class: 'deed', style: { '--g': groupColor(s) } }, h('header', {}, h('span', {}, nameOf(s)), h('span', {}, fmt(b.price))), h('table', {}, rows));
}
const op = (o, s) => { unlock(); send({ t: 'op', op: o, s }); };
function propButtons(s) {
  const b = BOARD[s]; const p = me(); const out = []; const act = S.phase === 'actions' && canStart();
  const raise = act || ((S.phase === 'buy' || S.phase === 'auction' || (S.classic && S.phase === 'actions' && p.cash < 0)) && canDecide());
  const hs = setOf(s).map((x) => S.houses[x]);
  if (b.type === 'street' && ownsSet(S.you, s) && act && !shut(S.you) && S.houses[s] < 5 && !setOf(s).some((x) => S.mort[x]) && S.houses[s] === Math.min(...hs)) out.push(h('button', { class: 'go', disabled: p.cash < b.houseCost || (S.classic && !(S.houses[s] === 4 ? S.bank.towers > 0 : S.bank.houses > 0)), onclick: () => op('build', s) }, t('build', { m: fmt(b.houseCost) })));
  if (S.houses[s] && raise && S.houses[s] === Math.max(...hs)) out.push(h('button', { onclick: () => op('sell', s) }, t('sell', { m: fmt(b.houseCost / 2) })));
  if (!S.mort[s] && !setBuilt(s) && raise) out.push(h('button', { onclick: () => op('mortgage', s) }, t('mortgage', { m: fmt(mortgageValue(s)) })));
  if (S.mort[s] && act) out.push(h('button', { disabled: p.cash < unmortgageCost(s), onclick: () => op('unmortgage', s) }, t('unmortgage', { m: fmt(unmortgageCost(s)) })));
  return out;
}
const closeB = () => h('button', { class: 'x', 'aria-label': t('close'), onclick: () => { panel = null; table?.highlight(null); render(); } }, '×');

// A mortgaged deed looks the same everywhere: striped colour, a label, and what it costs to redeem.
const mortTag = (s) => (S.mort[s] ? h('em', { class: 'mtag' }, t('mortgaged')) : null);
const mortClass = (s) => (S.mort[s] ? ' mort' : '');
const priceLine = (s) => h('small', {}, fmt(BOARD[s].price) + (S.mort[s] ? ' · ' + t('redeem', { m: fmt(unmortgageCost(s)) }) : ''));
const redeemSum = (list) => list.reduce((a, s) => a + (S.mort[s] ? unmortgageCost(s) : 0), 0);

const inDebt = () => !animating && alive(S.you) && me().cash < 0;
let debtShut = 0; // round in which the player closed the debt panel
const propRow = (s) => h('div', { class: 'prop' + mortClass(s), k: s, style: { '--g': groupColor(s) } }, h('b', {}, nameOf(s), S.mort[s] ? mortTag(s) : h('div', { class: 'dim' }, S.houses[s] === 5 ? t('tower') : S.houses[s] === 1 ? t('house1') : S.houses[s] ? t('houses', { n: S.houses[s] }) : fmt(BOARD[s].price))), propButtons(s));
function deedsPanel() {
  const l = props(S.you).sort((a, b) => ownsSet(S.you, b) - ownsSet(S.you, a) || a - b);
  return h('div', { class: 'panel tall' }, h('div', { class: 'head' }, h('h2', {}, t('deeds')), closeB()),
    S.classic ? h('p', { class: 'small dim' }, t('bankLeft', { n: Math.max(0, S.bank.houses), k: Math.max(0, S.bank.towers) })) : null,
    l.length ? l.map(propRow) : h('p', { class: 'dim' }, t('noDeeds')), offerStrip());
}
// What can still bring money in, cheapest loss first.
function raiseList() {
  const rank = (s) => (S.houses[s] ? 1 : ownsSet(S.you, s) && BOARD[s].type === 'street' ? 2 : 0);
  return props(S.you).filter((s) => !S.mort[s]).sort((a, b) => rank(a) - rank(b) || BOARD[a].price - BOARD[b].price);
}
// Below zero: what is owed, and only what can bring money in, cheapest loss first.
function debtPanel() {
  const l = raiseList();
  const enough = S.liquid >= 0;
  return h('div', { class: 'panel tall debt', k: 'debt' }, h('div', { class: 'head' }, h('div', {}, h('h2', {}, t('debtTitle')), h('div', { class: 'owe' }, fmt(-me().cash))), h('div', { class: 'fix' }, enough ? h('button', { class: 'go', onclick: () => op('raise') }, t('debtAuto')) : null, canStart() && !shut(S.you) ? h('button', { class: enough ? null : 'go', onclick: () => open('trade') }, t('trade')) : null),
    h('button', { class: 'x', 'aria-label': t('close'), onclick: () => { debtShut = S.round; panel = null; render(); } }, '×')),
    h('p', { class: enough ? 'hint' : 'alert' }, t(enough ? 'debtHow' : 'debtBroke')),
    l.map(propRow), offerStrip());
}
// An offer shown inside another panel. It sits at the bottom, so nothing moves under the finger.
function offerStrip() {
  const list = S.phase === 'actions' ? inbox() : []; const x = list[0]; if (!x) return null;
  const chips = (l, cash) => [cash > 0 ? h('span', { class: 'chip-m' }, fmt(cash)) : null, l.map((s) => h('span', { class: 'chip-p' + mortClass(s), k: s, style: { '--g': groupColor(s) } }, nameOf(s), mortTag(s))), !l.length && cash <= 0 ? h('span', { class: 'dim' }, t('nothing')) : null];
  const answer = (yes) => send({ t: 'answer', id: x.id, yes });
  return h('div', { class: 'strip', k: 'strip-' + x.id }, h('div', { class: 'head' }, h('b', {}, t(x.n ? 'offerBack' : 'offer', { p: who(x.from) }), list.length > 1 ? ` (+${list.length - 1})` : ''), pie('tiny offer')),
    h('div', { class: 'lines' }, h('div', { class: 'line' }, h('i', {}, t('give')), chips(x.get, -x.cash)), h('div', { class: 'line' }, h('i', {}, t('get')), chips(x.give, x.cash))),
    h('div', { class: 'row' }, h('button', { onclick: () => answer(false) }, t('refuse')), x.n < RULES.maxCounters ? h('button', { onclick: () => counterOffer(x) }, t('counter')) : null, h('button', { class: 'go', disabled: x.cash < 0 && me().cash < -x.cash, onclick: () => answer(true) }, t('accept'))));
}
function spacePanel(s) {
  if (!isProp(s)) return h('div', { class: 'panel' }, h('div', { class: 'head' }, h('h2', {}, nameOf(s)), closeB()));
  const o = S.owner[s]; const talk = canDecide() && !shut(S.you);
  return h('div', { class: 'panel tall duo' }, deed(s), h('div', { class: 'side' },
    h('div', { class: 'head' }, h('span', {}, o < 0 ? t('free') : `${t('owner')}: ${who(o)}`, mortTag(s)), closeB()),
    S.mort[s] && o !== S.you ? h('p', { class: 'small' }, t('redeem', { m: fmt(unmortgageCost(s)) })) : null,
    o === S.you ? propButtons(s) : null,
    o === S.you && talk ? h('button', { onclick: () => { send({ t: 'say', phrase: 'sell', s }); panel = null; render(); } }, t('offerIt')) : null,
    o >= 0 && o !== S.you && talk ? h('button', { onclick: () => { send({ t: 'say', phrase: 'want', s }); panel = null; render(); } }, t('want')) : null,
    o >= 0 && o !== S.you && canStart() && !shut(S.you) && !shut(o) && !S.seats[o].auto && !setBuilt(s) ? h('button', { class: 'go', onclick: () => { draft = { to: o, give: [], get: [s], cash: Math.min(BOARD[s].price, Math.max(0, me().cash)) }; panel = { k: 'trade' }; render(); } }, t('trade')) : null));
}
function buyPanel() {
  const s = me().pos; const price = BOARD[s].price; const missing = price - me().cash;
  const raise = missing > 0 && S.liquid >= price;
  const buy = h('button', { class: 'go', disabled: missing > 0, onclick: () => { unlock(); send({ t: 'buy', yes: true }); } }, t('buy', { m: fmt(price) }));
  const pass = h('button', { onclick: () => send({ t: 'buy', yes: false }) }, t('pass'));
  return h('div', { class: 'panel tall duo' + (raise ? ' raise' : '') }, deed(s), h('div', { class: 'side' },
    missing > 0 ? h('p', { class: 'alert' }, t(raise ? 'short' : 'tooShort', { m: fmt(missing) })) : null,
    raise ? h('div', { class: 'row' }, pass, buy) : [buy, pass, pie('mid-size')],
    raise ? raiseList().map(propRow) : null));
}
function auctionPanel(a) {
  const min = BOARD[a.s].price; const max = me().cash; bidDraft ??= min;
  const step = (d) => { bidDraft = Math.max(min, Math.min(max, bidDraft + d)); render(); };
  const rivals = a.who.filter((i) => i !== S.you).map(who).join(', ');
  return h('div', { class: 'panel' }, h('div', { class: 'head' }, h('h2', {}, nameOf(a.s), h('div', { class: 'small dim' }, fmt(min))), pie('mid-size')), h('p', { class: 'small' }, t('rival', { p: rivals })),
    a.my != null ? h('p', { class: 'info' }, t('bidSent', { m: fmt(a.my) })) : [
      h('div', { class: 'step' }, [-50].map((d) => h('button', { onclick: () => step(d) }, '−' + fmt(-d))), h('b', {}, fmt(bidDraft)), [10, 50, 100].map((d) => h('button', { onclick: () => step(d) }, '+' + fmt(d)))),
      h('div', { class: 'row' }, h('button', { onclick: () => send({ t: 'bid', amount: 0 }) }, t('giveUp')), h('button', { class: 'go', onclick: () => send({ t: 'bid', amount: bidDraft }) }, t('bid', { m: fmt(bidDraft) })))]);
}
// Classic mode: bids are open, and each one buys the others a little more time.
function openAuctionPanel(a) {
  const out = a.my === 0; const lead = a.by === S.you; const at = a.top;
  return h('div', { class: 'panel' }, h('div', { class: 'head' }, h('h2', {}, nameOf(a.s), h('div', { class: 'small dim' }, `${t('price')}: ${fmt(BOARD[a.s].price)}`)), pie('mid-size')),
    h('div', { class: 'topbid', style: { '--c': a.by < 0 ? 'transparent' : color(a.by) } }, h('b', {}, a.by < 0 ? '–' : fmt(at)), h('span', {}, a.by < 0 ? t('noBids') : lead ? t('youLead') : t('leads', { p: who(a.by) }))),
    lead || !a.who.includes(S.you) || !canDecide() ? null : out ? h('p', { class: 'info' }, t('outBid')) : [
      h('div', { class: 'row' }, [10, 50, 100].map((d) => h('button', { k: 'bid' + d, class: d === 10 ? 'go' : null, disabled: at + d > me().cash, onclick: () => { unlock(); send({ t: 'bid', amount: at + d }); } }, fmt(at + d)))),
      h('button', { onclick: () => send({ t: 'bid', amount: 0 }) }, t('giveUp'))]);
}
function tradePanel() {
  // At the bottom, so an offer that comes in never moves the list under a finger.
  const waiting = inbox().filter((x) => x.id !== draft.counter).slice(0, 1).map((x) => h('button', { k: 'peek', class: 'peek', style: { '--c': color(x.from) }, onclick: () => { panel = null; draft.counter = null; render(); } }, t(x.n ? 'offerBack' : 'offer', { p: who(x.from) })));
  const partners = [0, 1, 2, 3].filter((i) => i !== S.you && (!draft.counter || i === draft.to) && alive(i) && !shut(i) && !S.seats[i].auto);
  if (!partners.includes(draft.to)) { draft.to = null; draft.get = []; }
  draft.give = draft.give.filter((s) => S.owner[s] === S.you && !setBuilt(s)); draft.get = draft.get.filter((s) => S.owner[s] === draft.to && !setBuilt(s));
  const toggle = (list, s) => { const i = list.indexOf(s); if (i < 0) list.push(s); else list.splice(i, 1); render(); };
  const col = (title, i, list) => h('div', {}, h('b', {}, title), props(i).filter((s) => !setBuilt(s)).map((s) => h('button', { k: s, class: 'pick' + (list.includes(s) ? ' on' : '') + mortClass(s), 'aria-pressed': String(list.includes(s)), style: { '--g': groupColor(s) }, onclick: () => toggle(list, s) }, nameOf(s), mortTag(s), priceLine(s))));
  const max = Math.max(0, me().cash); const min = draft.to == null ? 0 : -Math.max(0, S.players[draft.to].cash);
  const step = (d) => { draft.cash = Math.max(min, Math.min(max, draft.cash + d)); render(); };
  return h('div', { class: 'panel tall' }, h('div', { class: 'head' }, h('h2', {}, draft.counter ? t('counterTo', { p: who(draft.to ?? 0) }) : t('trade')), draft.counter ? pie('mid-size offer') : null, closeB()),
    draft.counter ? null : partners.length ? h('div', { class: 'seg' }, partners.map((i) => h('button', { class: draft.to === i ? 'on' : null, onclick: () => { if (draft.to !== i) { draft.to = i; draft.get = []; draft.cash = 0; } render(); } }, who(i)))) : h('p', {}, t('nobody')),
    draft.to == null ? [partners.length ? h('p', { class: 'dim' }, t('tradeHint')) : null, waiting] : [
      h('div', { class: 'cols' }, col(t('give'), S.you, draft.give), col(t('get'), draft.to, draft.get)),
      h('div', { class: 'foot' }, waiting, redeemSum(draft.get) ? h('p', { class: 'later', k: 'later' }, t('redeemGot', { m: fmt(redeemSum(draft.get)) })) : null, h('div', { class: 'step' }, [-100, -10].map((d) => h('button', { onclick: () => step(d) }, '−' + fmt(-d))), h('b', {}, draft.cash ? h('small', {}, draft.cash > 0 ? t('give') : t('get')) : h('small', {}, t('money')), fmt(Math.abs(draft.cash))), [10, 100].map((d) => h('button', { onclick: () => step(d) }, '+' + fmt(d)))),
      h('button', { class: 'go', disabled: !(draft.give.length + draft.get.length), onclick: () => { send({ ...draft, t: draft.counter ? 'counter' : 'trade', id: draft.counter }); panel = null; draft = { to: null, give: [], get: [], cash: 0 }; render(); } }, t('propose')))]);
}
// One side of a deal: a coloured deed per property, then the money on its own line.
function dealSide(title, list, cash, giver, taker, x) {
  const after = (o) => (x.give.includes(o) ? x.to : x.get.includes(o) ? x.from : S.owner[o]);
  const closed = new Set();
  const tag = (s) => {
    const set = setOf(s);
    if (BOARD[s].type !== 'street' || closed.has(set[0]) || !set.every((o) => after(o) === taker)) return null;
    closed.add(set[0]);
    return h('small', { class: taker === S.you ? 'up' : 'down' }, taker === S.you ? t('closesYou') : t('closesThem', { p: who(taker) }));
  };
  const total = list.reduce((a, s) => a + BOARD[s].price, 0);
  return h('div', { class: 'side-deal' }, h('b', {}, title),
    cash > 0 ? h('div', { class: 'bill' }, fmt(cash)) : null,
    [...list].sort((a, b) => a - b).map((s) => h('div', { class: 'mini' + mortClass(s), style: { '--g': groupColor(s) } }, h('span', {}, nameOf(s)), mortTag(s), priceLine(s), tag(s))),
    !list.length && cash <= 0 ? h('p', { class: 'dim' }, t('nothing')) : null,
    list.length > 1 ? h('small', { class: 'dim' }, `${t('listed')}: ${fmt(total)}`) : null,
    taker === S.you && redeemSum(list) ? h('p', { class: 'later' }, t('redeemGot', { m: fmt(redeemSum(list)) })) : null);
}
// Replies to my own offers come first, then the ones about to run out.
const inbox = () => (S.trades ?? []).filter((x) => x.to === S.you).sort((a, b) => (b.n > 0) - (a.n > 0) || a.left - b.left);
function counterOffer(x) { draft = { to: x.from, give: [...x.get], get: [...x.give], cash: -x.cash, counter: x.id }; panel = { k: 'trade' }; send({ t: 'hold', id: x.id }); render(); }
function offerPanel(x, more = 0) {
  const mine = x.from === S.you; const them = mine ? x.to : x.from;
  const give = mine ? x.give : x.get; const get = mine ? x.get : x.give; const pay = mine ? x.cash : -x.cash;
  const poor = !mine && pay > 0 && me().cash < pay;
  const title = mine ? t(x.held ? 'holding' : 'sent', { p: who(them) }) : t(x.n ? 'offerBack' : 'offer', { p: who(them) });
  return h('div', { class: 'panel tall deal', k: 'offer-' + x.id }, h('div', { class: 'head' }, h('h2', {}, title, more ? h('div', { class: 'small dim' }, t('moreOffers', { n: more })) : null), pie('mid-size offer')),
    h('div', { class: 'cols' }, dealSide(t('give'), give, pay, S.you, them, x), dealSide(t('get'), get, -pay, them, S.you, x)),
    h('div', { class: 'foot plain' }, mine ? h('button', { onclick: () => send({ t: 'answer', id: x.id, yes: false }) }, t('cancel')) : [
      h('button', { onclick: () => send({ t: 'answer', id: x.id, yes: false }) }, t('refuse')),
      x.n < RULES.maxCounters ? h('button', { onclick: () => counterOffer(x) }, t('counter')) : null,
      h('button', { class: 'go', disabled: poor, onclick: () => send({ t: 'answer', id: x.id, yes: true }) }, t('accept'))]));
}
const sayPanel = () => h('div', { class: 'panel tall' }, h('div', { class: 'head' }, h('h2', {}, t('say')), closeB()), h('div', { class: 'cols' }, ['nice', 'thanks', 'more', 'nodeal', 'hurry', 'ouch', 'wc', 'gg'].map((q) => h('button', { onclick: () => { send({ t: 'say', phrase: q }); panel = null; render(); } }, t('q_' + q)))),
  h('button', { k: 'finish', class: S.seats[S.you].finish ? 'on' : null, onclick: () => { send({ t: 'finish', on: !S.seats[S.you].finish }); panel = null; render(); } }, t(S.seats[S.you].finish ? 'keepOn' : 'finish')),
  h('p', { class: 'small dim' }, t('finishHint')));

function mainPanel() {
  if (animating || S.phase === 'over') return null;
  if (S.seats[S.you].auto && alive(S.you)) return h('div', { class: 'panel' }, h('p', {}, t('autoYou')), h('button', { class: 'go', onclick: () => send({ t: 'back' }) }, t('back')));
  if (draft.counter && !S.trades?.some((x) => x.id === draft.counter)) { draft.counter = null; if (panel?.k === 'trade' && !canStart()) panel = null; }
  if (panel?.k === 'trade' && draft.counter && S.phase === 'actions') return tradePanel();
  const offers = inbox();
  if (panel?.k === 'trade' && canStart()) return tradePanel();
  const settling = inDebt() && ['buy', 'auction', 'actions'].includes(S.phase) && !(S.phase === 'buy' && S.buy.deciders.includes(S.you) && S.buy.my === null) && !(S.phase === 'auction' && S.auctions.some((a) => a.who.includes(S.you)));
  if (settling && (panel?.k === 'deeds' || (!panel && debtShut !== S.round))) return debtPanel();
  if (panel?.k === 'deeds' && S.phase === 'actions') return deedsPanel();
  if (offers.length) return offerPanel(offers[0], offers.length - 1);
  if (S.phase === 'buy' && S.buy.deciders.includes(S.you) && S.buy.my === null && panel?.k !== 'deeds') return buyPanel();
  if (S.classic && S.phase === 'auction' && !panel) return openAuctionPanel(S.auctions[0]);
  const auc = !S.classic && S.phase === 'auction' && S.auctions.find((a) => a.who.includes(S.you)); if (auc) return auctionPanel(auc);
  if (S.vote && S.seats[S.you].ready && canDecide() && !S.vote.done.includes(S.you)) return h('div', { class: 'panel' }, h('h2', {}, t('voteQ', { p: S.waiting.map(who).join(', ') })), h('div', { class: 'row' }, h('button', { onclick: () => send({ t: 'vote', go: false }) }, t('voteWait')), h('button', { class: 'go', onclick: () => send({ t: 'vote', go: true }) }, t('voteGo'))));
  if (panel?.k === 'space') return spacePanel(panel.s);
  if (panel?.k === 'deeds') return deedsPanel();
  if (panel?.k === 'say') return sayPanel();
  const sent = S.trades?.find((x) => x.from === S.you); if (sent) return offerPanel(sent);
  return null;
}

// ---- how to play ---------------------------------------------------------------
let guide = false;
const openGuide = () => { guide = true; store.set('guide', 'seen'); render(); };
const closeGuide = () => { guide = false; render(); };
const guidePage = () => h('div', { class: 'end', k: 'guide', onclick: (e) => { if (e.target === e.currentTarget) closeGuide(); } }, h('div', { class: 'form guide' },
  h('div', { class: 'head' }, h('h2', {}, t('how')), h('button', { class: 'x', 'aria-label': t('close'), onclick: closeGuide }, '×')),
  h('div', { class: 'cards' }, GUIDE[lang].map(([a, b], n) => h('section', { k: n }, h('h3', {}, a), h('p', {}, b.replace('{m}', fmt(RULES.jailFee)))))),
  h('p', { class: 'small' }, legalLink())));
const legalLink = () => h('a', { href: termsUrl(), target: '_blank', rel: 'noopener' }, t('legal'));
const helpRow = () => h('div', { class: 'helprow' }, h('button', { type: 'button', class: store.get('guide') ? null : 'new', onclick: openGuide }, t('how')), legalLink());
// Three tips in a player's first game, each shown until its phase is over.
let tipsSeen = (store.get('tips') ?? '').split(',').filter(Boolean); let tipNow = null;
function tip() {
  if (animating || !canDecide() || inDebt()) return null;
  const want = S.phase === 'buy' && S.buy.deciders.includes(S.you) && S.buy.my === null ? 'buy' : S.classic ? null : S.phase === 'actions' && !me().jail ? (tipsSeen.includes('actions') ? 'look' : 'actions') : null;
  if (tipNow && (want !== tipNow.k || S.round !== tipNow.round)) { tipsSeen.push(tipNow.k); store.set('tips', tipsSeen.join()); tipNow = null; }
  if (!tipNow && want && !tipsSeen.includes(want)) tipNow = { k: want, round: S.round };
  return tipNow && !(panel && tipNow.k !== 'buy') ? h('p', { class: 'tip', k: 'tip' }, t('tip_' + tipNow.k)) : null;
}

// ---- screens --------------------------------------------------------------------
function setLocale(c) {
  country = c; store.set('country', c);
  applyLocale(); if (joined) send({ t: 'me', country }); demoTable(); render();
}
const boardField = () => h('label', {}, t('board'), h('select', { id: 'f-country', onchange: (e) => setLocale(e.target.value) }, Object.values(PACKS).map((p) => { const o = h('option', { value: p.code }, `${p.city} (${p.currency})`); if (p.code === country) o.setAttribute('selected', ''); return o; })));
const brand = () => h('div', { class: 'brand' }, h('h1', {}, TITLE), h('p', {}, t('tagline')));

// What the table plays: chosen on the first screen or in the lobby, and remembered in this browser.
let opts = { mode: 'fast', rounds: 50, deal: 0 }; try { opts = { ...opts, ...JSON.parse(store.get('opts')) }; } catch { /* nothing kept yet */ }
const setOpts = (o) => { opts = { ...opts, ...o }; store.set('opts', JSON.stringify(opts)); if (S) send({ t: 'opts', ...o }); else render(); };
const choices = (o, can, set) => [
  h('div', { class: 'mode', k: 'mode' }, h('div', { class: 'small dim' }, t('mode')), h('div', { class: 'seg' }, ['fast', 'classic'].map((k) => h('button', { type: 'button', class: o.mode === k ? 'on' : null, 'aria-pressed': String(o.mode === k), disabled: !can, onclick: () => set({ mode: k }) }, t('mode_' + k)))), h('p', { class: 'small dim' }, t('modeHint_' + o.mode))),
  h('div', { k: 'rounds' }, h('div', { class: 'small dim' }, t('rounds')), h('div', { class: 'seg' }, RULES.roundOptions.map((n) => h('button', { type: 'button', class: o.rounds === n ? 'on' : null, 'aria-pressed': String(o.rounds === n), disabled: !can, 'aria-label': n ? null : t('noLimit'), onclick: () => set({ rounds: n }) }, n ? String(n) : '∞'))), o.rounds ? null : h('div', { class: 'small', style: { 'margin-top': '6px' } }, t('noLimit'))),
  h('label', { class: 'check', k: 'deal' }, h('input', { type: 'checkbox', checked: !!o.deal, disabled: !can, onchange: (e) => set({ deal: e.target.checked ? 3 : 0 }) }), t('deal'))];
const nick = () => you3.nick; let nickT;
// The field stays the same element while someone types in it, and is made anew when the language changes what "You" says.
const field = (e, k, id) => { e._k = k; e.id = id; return e; };
const nickLabel = () => h('label', {}, t('name'), field(nickInput(), 'nick-' + lang, 'f-name'));
const who2 = () => h('div', { class: 'two three' }, nickLabel(), h('label', {}, t('language'), field(langSelect(), 'lang', 'f-lang')), boardField());
you3.on((keys) => {
  if (keys.includes('lang')) { lang = you3.lang; applyLocale(); if (!live(S)) demoTable(); }
  // Typing a nickname at the table reaches the others a moment later.
  if (keys.includes('nick')) { const f = el('f-name'); if (f && document.activeElement !== f) f.value = nick() || t('you'); if (joined) { clearTimeout(nickT); nickT = setTimeout(() => send({ t: 'me', name: nick() }), 300); } }
  render();
});
const playNow = () => { goFull(true); enter({ t: 'create', name: nick(), country, opts, solo: true }); };
const openTable = () => enter({ t: 'create', name: nick(), country, opts });
const rejoin = () => { code = away; away = null; goFull(true); enter({ t: 'join', code, token: store.get('seat-' + code) }); };
function home() {
  const ios = /iPhone/.test(navigator.userAgent) && !navigator.standalone; const go = code ? () => enter({ t: 'join', code, name: nick(), country }) : playNow;
  const big = (cls, key, note, props) => h('button', { class: cls + ' big', ...props }, t(key), h('small', {}, t(note)));
  return h('div', { class: 'home', k: 'home' }, h('you3-button', { class: 'hub' }), brand(), h('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); go(); } }, code ? h('h2', {}, t('invited')) : null,
    away ? h('button', { class: 'go', type: 'button', k: 'away', onclick: rejoin }, t('goBack')) : null, who2(),
    !table ? h('p', { class: 'err' }, t('no3d')) : null, error ? h('p', { class: 'err', role: 'alert' }, error) : null,
    code ? h('button', { class: 'go', type: 'submit' }, t('sit')) : [h('div', { class: 'two start' }, big(away ? '' : 'go', 'playNow', 'playNote', { type: 'submit' }), big('', 'withFriends', 'friendsNote', { type: 'button', onclick: openTable })), choices(opts, true, setOpts)],
    ios ? h('p', { class: 'small dim' }, t('iphone')) : null, helpRow()));
}
function lobby() {
  const host = S.host === S.you;
  const invite = async () => {
    const url = `${location.origin}/?m=${S.code}`;
    if (low && navigator.share) { try { await navigator.share({ title: TITLE, url }); } catch { /* closed */ } return; }
    try { await navigator.clipboard.writeText(url); showToast(t('copied')); } catch { prompt(t('invite'), url); }
  };
  return h('div', { class: 'home', k: 'lobby' }, brand(), h('div', { class: 'form lobby' },
    h('div', { class: 'title' }, h('you3-button', { small: true }), h('h2', {}, t('table')), h('button', { class: 'invite', onclick: invite }, t('invite'))),
    h('ul', { class: 'seats' }, [0, 1, 2, 3].map((i) => { const s = S.seats[i]; return h('li', { class: s ? null : 'empty' }, h('span', { class: 'dot', style: { '--c': color(i) } }), s ? `${i === S.you && !s.name ? t('you') : who(i)} · ${PACKS[s.country]?.city ?? ''}` : t('freeSeat')); })),
    choices(S.opts, host, setOpts),
    host ? h('button', { class: 'go', onclick: () => { unlock(); goFull(true); send({ t: 'start' }); } }, t('start')) : h('p', { class: 'info' }, t('hostStarts', { p: who(S.host) })), h('div', { class: 'two self' }, nickLabel(), boardField()), h('button', { type: 'button', onclick: leave }, t('leave'))));
}
function goFull(quiet) { const d = document.documentElement; try { if (document.fullscreenElement) { if (!quiet) document.exitFullscreen(); return; } if (quiet && !low) return; (d.requestFullscreen ?? d.webkitRequestFullscreen)?.call(d)?.then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } catch { /* unsupported */ } }

function status() {
  if (animating) return '';
  if (S.phase === 'buy') { const l = S.buy.deciders.filter((i) => !S.buy.done.includes(i)); return l.length ? t('others', { p: l.map(who).join(', ') }) : ''; }
  if (S.classic && S.phase === 'turn') return myTurn() ? '' : t('turnOf', { p: who(S.turn) });
  if (S.phase === 'actions' && S.talks?.length && S.left <= performance.now() - stateAt) return t('talking', { p: [...new Set(S.talks.flat())].map(who).join(', ') });
  const done = S.seats.map((x, i) => (x.finish && alive(i) ? who(i) : null)).filter(Boolean);
  if (done.length && S.phase !== 'ready') return t('wantsEnd', { p: done.join(', ') });
  if (S.classic && S.phase === 'actions' && !myTurn()) return t('turnOf', { p: who(S.turn) });
  if (S.phase === 'ready') return t('waitingFor', { p: S.waiting.map(who).join(', ') });
  return '';
}
function game() {
  const p = me(); const act = S.phase === 'actions' && !animating; const ready = S.seats[S.you].ready; const out = [];
  out.push(h('div', { class: 'top', k: 'top' },
    h('div', { class: 'phase' }, timing() ? pie('big') : null, h('div', {}, h('b', {}, S.classic && !animating && S.phase === 'turn' ? (myTurn() ? t('yourTurn') : t('turnOf', { p: who(S.turn) })) : t('ph_' + (animating ? 'roll' : S.classic && S.phase === 'auction' ? 'open' : S.phase))), h('span', {}, `${S.round}/${S.opts.rounds || '∞'}`))),
    h('div', { class: 'chips' }, S.players.map((q, i) => { const s = S.seats[i]; const d = deltas?.[i]; const jail = q.jail && !animating;
      const tag = q.out ? t('bust') : s.auto ? t('auto') : jail ? `${t('jailShort')} ${q.jail}` : ready_(i) ? '✓' : '';
      return h('div', { class: 'chip' + (q.out ? ' out' : '') + (S.classic && S.turn === i && S.phase !== 'over' ? ' turn' : ''), style: { '--c': color(i) } }, h('div', { class: 'n' }, h('b', {}, i === S.you && !s.name ? t('you') : who(i)), tag ? h('em', {}, tag) : null), h('div', { class: 'm' + (!animating && q.cash < 0 ? ' down' : '') }, fmt(shown?.[i] ?? q.cash), d && !animating ? h('span', { class: 'd ' + (d > 0 ? 'up' : 'down') }, (d > 0 ? '+' : '−') + fmt(Math.abs(d))) : null), bubbles[i] ? h('div', { class: 'bubble' }, bubbles[i]) : null); })),
    h('div', { class: 'icons' },
      h('button', { 'aria-label': t('camera'), k: 'camera', onclick: () => { if (table) table.setView(table.view === 'top' ? 'table' : 'top'); } }, svg('eye')), h('you3-button', { small: true, k: 'you3' }))));
  out.push(h('div', { class: 'feed', k: 'feed' }, feed.map((f) => h('p', { k: f.at + f.text, style: { '--c': f.i >= 0 ? color(f.i) : '#888' } }, f.text))));
  const late = act && canDecide() && myLeft() <= 0;
  const line = p.out ? t('watching') : p.cash < 0 && !animating ? t('debt', { m: fmt(-p.cash) }) : p.jail && !animating ? t(S.classic ? 'jailTries' : 'jailed', { n: p.jail }) : late && !S.classic ? t('answerOnly') : status();
  const b = [];
  if (canDecide() && !animating && S.phase !== 'over') {
    const mine = myTurn(); const door = S.classic ? S.phase === 'turn' && mine : act && !late; const fee = S.classic ? RULES.jailFee : p.jail * RULES.jailFee;
    if (door && p.jail) { if (p.pass) b.push(h('button', { class: 'go', onclick: () => op('usePass') }, t('usePass'))); b.push(h('button', { disabled: p.cash < fee, onclick: () => op('payJail') }, t('payJail', { m: fmt(fee) }))); }
    if (act || S.phase === 'ready' || S.phase === 'turn') b.push(h('button', { onclick: () => open('say') }, t('say')));
    if ((act && !late) || S.phase === 'turn') { b.push(h('button', { class: inDebt() ? 'bad' : null, onclick: () => { debtShut = 0; if (inDebt() && !panel) panel = { k: 'x' }; open('deeds'); } }, t('deeds'))); if (canStart() && !shut(S.you)) b.push(h('button', { onclick: () => open('trade') }, t('trade'))); }
    if (S.phase === 'turn' && mine) b.push(h('button', { class: 'go', id: 'throw', onclick: () => { unlock(); panel = null; send({ t: 'roll' }); } }, t('throwDice')));
    if ((act && mine) || (S.phase === 'ready' && !ready)) b.push(h('button', { class: ready ? null : 'go', id: 'ready', onclick: () => { unlock(); panel = null; send({ t: 'ready', on: !ready }); } }, ready ? t('notReady') : t(!S.classic ? 'ready' : p.bonus && !p.jail ? 'throwAgain' : 'endTurn')));
  }
  const mp = mainPanel();
  out.push(h('div', { class: 'bar', k: 'bar' }, h('div', { class: 'cash' + (inDebt() ? ' owed' : '') }, fmt(shown?.[S.you] ?? p.cash), h('small', {}, line)), h('div', { class: 'acts' }, mp && mp.classList.contains('tall') ? null : b)));
  const tp = S.trades?.some((x) => x.to === S.you) ? null : tip(); if (tp) out.push(tp);
  if (mp) { mp._k ??= 'panel-' + (S.phase === 'buy' || S.phase === 'auction' ? S.phase : panel?.k ?? 'info') + (panel?.s ?? ''); out.push(mp); }
  if (myCard) { const c = h('div', { class: 'mid', k: 'card' }); c._keep = myCard; if (!myCard.isConnected) c.append(myCard); out.push(c); }
  if (S.phase === 'over' && !animating) out.push(h('div', { class: 'end', k: 'end' }, h('div', { class: 'form' }, h('h2', {}, `${t('ph_over')}. ${t('wins', { p: who(S.result.ranking[0].i) })}`),
    h('div', { class: 'worth' }, t('worth')), h('ol', {}, S.result.ranking.map((r, n) => h('li', {}, h('span', { class: 'dot', style: { '--c': color(r.i) } }), h('b', {}, `${n + 1}. ${r.i === S.you ? t('you') : who(r.i)}`), r.out ? t('bust') : fmt(r.worth)))), h('p', { class: 'small dim' }, t('worthHow')), [h('div', { class: 'two' }, h('button', { onclick: leave }, t('leave')), h('button', { class: 'go', onclick: () => send({ t: 'rematch' }) }, t('again'))), h('you3-more', {})])));
  return out;
}
const ready_ = (i) => !animating && !S.classic && ['actions', 'ready'].includes(S.phase) && S.seats[i].ready;

function render() {
  const nodes = [S ? (S.phase === 'lobby' ? lobby() : S.players ? game() : null) : home()].flat();
  if (guide) nodes.push(guidePage());
  if (lost && (S || joined || pendingFirst)) nodes.push(h('div', { class: 'toast', k: 'toast' }, t('lost'))); else if (toast) nodes.push(h('div', { class: 'toast', k: 'toast' }, toast));
  document.body.classList.toggle('playing', live(S)); children(ui, h('div', {}, nodes));
  clock();
}
let wasLate = false; let lastTick = 0;
function clock() {
  if (!S?.players) return;
  const x = timing(); const secs = x ? Math.ceil(x.left / 1000) : 0;
  // Five seconds from the end it turns red, pulses and ticks, but only if I still have something to do.
  const busy = x && canDecide() && !S.seats[S.you].ready && !(S.classic && S.phase !== 'auction' && !myTurn()) && !(S.classic && S.phase === 'auction' && S.auctions[0].by === S.you) && !(S.phase === 'buy' && (S.buy.my !== null || !S.buy.deciders.includes(S.you))) && !(S.phase === 'auction' && !S.auctions.some((a) => a.who.includes(S.you) && a.my === null));
  const hot = secs <= 5;
  const deal = S.trades?.find((o) => o.id === draft.counter) ?? inbox()[0] ?? S.trades?.find((o) => o.from === S.you);
  for (const p of ui.querySelectorAll('.pie.offer')) {
    if (!deal) continue;
    const left = Math.max(0, deal.left - (performance.now() - stateAt)); const n = Math.ceil(left / 1000);
    p.style.setProperty('--f', Math.min(1, left / (deal.held ? RULES.counterMs : RULES.offerMs)).toFixed(4)); p.classList.toggle('hot', n <= 5); p.classList.toggle('warm', n > 5 && n <= 10);
    if (p.firstChild.textContent !== String(n)) p.firstChild.textContent = n;
  }
  for (const p of ui.querySelectorAll('.pie:not(.offer)')) {
    const f = x ? Math.min(1, x.left / x.total) : 0;
    p.style.setProperty('--f', f.toFixed(4)); p.classList.toggle('hot', !!x && hot); p.classList.toggle('warm', !!x && !hot && f < 0.5); p.classList.toggle('beat', !!busy && hot && secs > 0);
    if (p.firstChild.textContent !== String(secs)) p.firstChild.textContent = secs;
  }
  if (secs !== lastTick) { lastTick = secs; if (busy && hot && secs > 0) play.tick(); }
  const late = !!x && S.phase === 'actions' && x.left <= 0; if (late !== wasLate) { wasLate = late; render(); }
}
setInterval(clock, 50);
addEventListener('resize', render);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && guide) closeGuide();
  else if (e.key === 'Escape' && panel) { panel = null; table?.highlight(null); render(); } });

// The entry page can send people straight to a table with friends.
const straight = new URLSearchParams(location.search).has('friends') && !code; if (straight) history.replaceState(null, '', location.pathname);

// Fonts must be loaded before anything is drawn on the board.
Promise.all(['500', '600', '700'].map((w) => document.fonts.load(`${w} 40px "Barlow Condensed"`, 'Aş'))).catch(() => {}).then(() => { if (!S?.players) demoTable(); render(); connect(); if (straight) openTable(); });
render();
// For automated tests.
window.__game = { get S() { return S; }, get table() { return table; }, get animating() { return animating; }, send };
