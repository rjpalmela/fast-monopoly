// Everything printed on the table is drawn here: board, deeds, notes, cards.
import { BOARD, PROPS } from '../shared/board.js';

export const GROUP_COLORS = ['#7468B5', '#7DAA45', '#1F9E98', '#D9739B', '#EE9F2D', '#C4452F', '#2C5FC4', '#20222E'];
export const PLAYER_COLORS = ['#FFCF33', '#FF6A5A', '#35CF91', '#AE93FF'];
export const INK = '#14283A';
const PAPER = '#F4F6F1';
const COND = '"Barlow Condensed"';

// Small line icons on a 24-unit grid.
export const ICONS = {
  train: 'M6 3h12a2 2 0 0 1 2 2v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2zM4 11h16M12 3v8M8 21l2-3M16 21l-2-3M8 14.5h.01M16 14.5h.01',
  bolt: 'M13 2L5 13h6l-1 9 9-12h-6z',
  fibre: 'M12 21v-9M12 12C12 7 7 8 7 3M12 12c0-5 5-4 5-9M12 12V3M8 21h8',
  coins: 'M9 4a5 5 0 1 0 0 10A5 5 0 0 0 9 4zM14.5 9.5a5 5 0 1 1-4.8 6.5M9 7v4',
  arrow: 'M21 12H4M10 5l-7 7 7 7',
  bars: 'M4 3h16v18H4zM8 3v18M12 3v18M16 3v18',
  tree: 'M12 22v-8M12 14a5.5 5.5 0 1 0-4.5-8.6A4.5 4.5 0 0 0 7 14zM12 17l3-2',
  whistle: 'M3 9h11l7-3v5h-4a6 6 0 1 1-11.5-1zM9 14h.01M8 3l1 2M12 2v3',
  spark: 'M12 2v6M12 16v6M2 12h6M16 12h6M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4',
  door: 'M5 21V4l10-2v20zM15 5h4v16M3 21h18M11.5 12h.01',
  key: 'M8 11a4 4 0 1 0 0 .1M12 11h9v4M17 11v3',
  star: 'M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.300l-5.900 3.200 1.200-6.500L2.500 9.400l6.600-.9z',
  note: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z',
  cone: 'M12 3l6 17H6zM3 20h18M9.500 10h5M8 15h8',
  pass: 'M3 7h18v10H3zM7 11h6M7 14h4M17 10v4',
  phone: 'M7 2h10v20H7zM11 19h2',
  scooter: 'M6 20a2 2 0 1 0 0-.1M18 20a2 2 0 1 0 0-.1M8 19h7l1-13h-3',
  brush: 'M4 4h13v5H4zM17 6h3v5h-9v3M9.500 14h3v7h-3z',
  dice: 'M4 4h16v16H4zM8.500 8.500h.01M15.500 15.500h.01M12 12h.01',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3zM12 9.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z',
  frame: 'M3 4h18v16H3zM6 16l4-5 3 3 2-2 3 4zM15.500 8.500h.01',
  flame: 'M12 22a6.500 6.500 0 0 0 6-7c0-5-5-6-5-12-4 2-7 7-7 12a6.500 6.500 0 0 0 6 7zM12 22c-2-1-2-4 0-6 2 2 2 5 0 6z',
  flags: 'M2 5c6 4 14 4 20 0M5 7l1 5 3-4M11 8l1.500 5L15 8M18 7l1.500 5L21 6',
  sofa: 'M5 11V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4M3 11h3v4h12v-4h3v8H3zM6 19v2M18 19v2',
  building: 'M6 22V3h12v19M4 22h16M9.500 7h1M13.500 7h1M9.500 11h1M13.500 11h1M9.500 15h1M13.500 15h1M11 22v-3h2v3',
  drill: 'M3 6h11v6H3zM14 8h3v2h-3M17 9h5M6 12l-1 8h4l1-8',
  scales: 'M12 3v18M7 21h10M5 6h14M5 6l-3 7h6zM19 6l-3 7h6z',
  car: 'M3 16v-4l3-5h11l4 5v4zM7 18a1.500 1.500 0 1 0 0-.1M17 18a1.500 1.500 0 1 0 0-.1M6 12h14',
  cat: 'M5 9V3l4 3h6l4-3v6a7 7 0 1 1-14 0zM9.500 11h.01M14.500 11h.01M11 14h2',
  cake: 'M4 21v-8h16v8zM4 17c3 2 5-2 8 0s5-2 8 0M12 13V8M12 5h.01',
  lift: 'M5 2h14v20H5zM9 10l3-4 3 4M9 14l3 4 3-4',
};
const CARD_ICON = { a1: 'key', a2: 'star', a3: 'note', a4: 'train', a5: 'cone', a6: 'whistle', a7: 'pass', a8: 'phone', a9: 'scooter', a10: 'brush', a11: 'dice', a12: 'camera', b1: 'frame', b2: 'flame', b3: 'flags', b4: 'sofa', b5: 'building', b6: 'drill', b7: 'scales', b8: 'car', b9: 'bolt', b10: 'cat', b11: 'cake', b12: 'lift' };

export function icon(ctx, name, x, y, size, color, weight = 1.7) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2); ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color; ctx.lineWidth = weight; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.stroke(new Path2D(ICONS[name])); ctx.restore();
}
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

function wrap(ctx, text, max) {
  const out = []; let line = '';
  for (const w of text.split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (line && ctx.measureText(t).width > max) { out.push(line); line = w; } else line = t;
  }
  out.push(line); return out;
}
// Largest size at which the text fits the box.
export function fitText(ctx, text, x, y, w, h, size, { weight = 600, family = COND, color = INK, align = 'center', valign = 'middle', lead = 1.02 } = {}) {
  let lines;
  for (; size > 6; size -= size * 0.05) {
    ctx.font = `${weight} ${size}px ${family}`;
    lines = wrap(ctx, text, w);
    if (lines.length * size * lead <= h && lines.every((l) => ctx.measureText(l).width <= w)) break;
  }
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  const H = lines.length * size * lead;
  let yy = valign === 'middle' ? y - H / 2 : y;
  for (const l of lines) { ctx.fillText(l, x, yy + (size * lead) / 2); yy += size * lead; }
  return yy;
}

export const BOARD_SIZE = 12.2; export const CORNER = 1.6;
const H = BOARD_SIZE / 2;
export function cell(i) {
  const e = H - CORNER / 2; const k = i % 10; const side = Math.floor(i / 10);
  const along = k === 0 ? e : 4 - (k - 1);
  // side 0 bottom (right to left), 1 left (up), 2 top (left to right), 3 right (down)
  const [x, z] = [[along, e], [-e, along], [-along, -e], [e, -along]][side];
  return { x, z, side, corner: k === 0 };
}

// A made-up street map for the middle of the board.
function streetMap(c, S) {
  const a = (CORNER / BOARD_SIZE) * S; const b = S - a;
  c.save(); c.beginPath(); c.rect(a, a, b - a, b - a); c.clip();
  c.fillStyle = '#1B4059'; c.fillRect(a, a, b - a, b - a);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  c.translate(S / 2, S / 2); c.rotate(-0.38);
  const u = S / 24;
  for (let x = -14; x < 14; x++) for (let y = -14; y < 14; y++) {
    if (rnd() < 0.1) continue;
    const w = u * (0.8 - rnd() * 0.08); const h = u * (0.8 - rnd() * 0.08);
    c.fillStyle = rnd() < 0.09 ? '#28645C' : ['#23506D', '#214B66', '#265673'][Math.floor(rnd() * 3)];
    c.fillRect(x * u, y * u, w, h);
  }
  c.lineCap = 'round';
  c.strokeStyle = '#1B4059'; c.lineWidth = u * 0.75;
  c.beginPath(); c.moveTo(-16 * u, 5 * u); c.lineTo(16 * u, -7 * u); c.stroke();
  c.beginPath(); c.arc(1.5 * u, -1.600 * u, 2.400 * u, 0, 7); c.fillStyle = '#1B4059'; c.fill();
  c.beginPath(); c.arc(1.500 * u, -1.600 * u, 1.500 * u, 0, 7); c.fillStyle = '#28645C'; c.fill();
  c.strokeStyle = '#3B86A6'; c.lineWidth = u * 1.700;
  c.beginPath(); c.moveTo(-15 * u, -9 * u); c.bezierCurveTo(-6 * u, -3 * u, -8 * u, 6 * u, 4 * u, 14 * u); c.stroke();
  c.restore();
}

export function drawBoard(size, { nameOf, t, fmt }) {
  const cv = canvas(size, size); const c = cv.getContext('2d'); const u = size / BOARD_SIZE;
  c.fillStyle = PAPER; c.fillRect(0, 0, size, size);
  streetMap(c, size);
  for (let i = 0; i < 40; i++) {
    const { x, z, side, corner } = cell(i); const sp = BOARD[i];
    c.save(); c.translate((x + H) * u, (z + H) * u);
    c.rotate((side * Math.PI) / 2);
    const w = (corner ? CORNER : 1) * u; const h = CORNER * u;
    c.fillStyle = PAPER; c.fillRect(-w / 2, -h / 2, w, h);
    c.strokeStyle = INK; c.lineWidth = u * 0.018; c.strokeRect(-w / 2, -h / 2, w, h);
    const top = -h / 2;
    if (corner) {
      const conf = {
        start: ['#EE9F2D', INK, 'arrow', t('sp_start')], jail: ['#C9D3D6', INK, 'bars', t('sp_jail')],
        park: ['#BFDDB6', '#1D5B3C', 'tree', t('sp_park')], gotojail: ['#C4452F', '#fff', 'whistle', t('sp_gotojail')],
      }[sp.type];
      c.fillStyle = conf[0]; c.fillRect(-w / 2 + u * 0.06, top + u * 0.06, w - u * 0.12, h - u * 0.12);
      c.rotate(-Math.PI / 4);
      icon(c, conf[2], 0, -u * 0.18, u * 0.72, conf[1], 1.800);
      fitText(c, conf[3], 0, u * 0.42, u * 1.250, u * 0.3, u * 0.3, { color: conf[1], weight: 700 });
      if (sp.type === 'jail') { fitText(c, t('sp_visit'), 0, u * 0.68, u * 0.8, u * 0.2, u * 0.17, { weight: 500 }); }
      if (sp.type === 'start') fitText(c, '+' + fmt(200), 0, u * 0.68, u * 0.9, u * 0.22, u * 0.2, { weight: 600 });
    } else if (sp.type === 'street') {
      c.fillStyle = GROUP_COLORS[sp.group]; c.fillRect(-w / 2 + u * 0.009, top + u * 0.009, w - u * 0.018, u * 0.36);
      fitText(c, nameOf(i), 0, u * 0.02, w * 0.9, u * 0.72, u * 0.23);
      fitText(c, fmt(sp.price), 0, h / 2 - u * 0.19, w * 0.9, u * 0.24, u * 0.21, { weight: 500 });
    } else {
      const ic = { transport: 'train', utility: sp.slot ? 'fibre' : 'bolt', tax: 'coins', card: sp.deck === 'a' ? 'spark' : 'door' }[sp.type];
      const tint = { transport: '#DCE3E6', utility: '#E9E4C8', tax: '#EFD9D2', card: sp.deck === 'a' ? '#F9DEB4' : '#CBE4E2' }[sp.type];
      c.fillStyle = tint; c.fillRect(-w / 2 + u * 0.009, top + u * 0.009, w - u * 0.018, u * 0.72);
      icon(c, ic, 0, top + u * 0.37, u * 0.46, INK);
      const bottom = sp.price ? fmt(sp.price) : sp.amount ? '−' + fmt(sp.amount) : null;
      fitText(c, nameOf(i), 0, bottom ? u * 0.200 : u * 0.300, w * 0.9, u * 0.46, u * 0.22);
      if (bottom) fitText(c, bottom, 0, h / 2 - u * 0.19, w * 0.9, u * 0.24, u * 0.21, { weight: 500 });
    }
    c.restore();
  }
  c.strokeStyle = INK; c.lineWidth = u * 0.04; c.strokeRect(0, 0, size, size);
  return cv;
}

// Small deeds for the table, all in one atlas.
export const ATLAS = { cols: 7, rows: 4 };
export function drawDeedAtlas(cw, { nameOf, fmt }) {
  const ch = Math.round(cw * 1.4); const cv = canvas(cw * 7, ch * 4); const c = cv.getContext('2d');
  PROPS.forEach((s, n) => {
    const sp = BOARD[s];
    c.save(); c.translate((n % 7) * cw, Math.floor(n / 7) * ch);
    c.fillStyle = PAPER; c.fillRect(0, 0, cw, ch);
    c.fillStyle = sp.type === 'street' ? GROUP_COLORS[sp.group] : sp.type === 'transport' ? '#56666F' : '#A8935A';
    c.fillRect(cw * 0.06, cw * 0.06, cw * 0.88, ch * 0.3);
    if (sp.type !== 'street') icon(c, sp.type === 'transport' ? 'train' : sp.slot ? 'fibre' : 'bolt', cw / 2, cw * 0.06 + ch * 0.15, ch * 0.24, '#fff', 2);
    fitText(c, nameOf(s), cw / 2, ch * 0.6, cw * 0.84, ch * 0.38, cw * 0.2);
    fitText(c, fmt(sp.price), cw / 2, ch * 0.89, cw * 0.8, ch * 0.12, cw * 0.16, { weight: 500 });
    c.strokeStyle = INK; c.lineWidth = cw * 0.02; c.strokeRect(0, 0, cw, ch);
    c.restore();
  });
  return cv;
}

export const DENOMS = [500, 100, 50, 20, 10, 5];
const NOTE_COLORS = ['#B98AC9', '#E9B44C', '#8DBF7F', '#74A9D8', '#E98B79', '#C9CFC9'];
export function drawNote(k, { fmt }) {
  const cv = canvas(320, 150); const c = cv.getContext('2d'); const col = NOTE_COLORS[k];
  c.fillStyle = col; c.fillRect(0, 0, 320, 150);
  c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.500;
  for (let r = 0; r < 26; r++) { c.beginPath(); c.ellipse(160, 75, 30 + r * 7, 10 + r * 3.200 + Math.sin(r) * 5, (r * Math.PI) / 26, 0, 7); c.stroke(); }
  c.fillStyle = 'rgba(255,255,255,.72)'; c.beginPath(); c.ellipse(160, 75, 88, 42, 0, 0, 7); c.fill();
  c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(8, 8, 304, 134);
  fitText(c, fmt(DENOMS[k]), 160, 77, 160, 64, 58, { weight: 700 });
  icon(c, ['star', 'building', 'tree', 'train', 'key', 'cat'][k], 40, 40, 38, INK, 1.600);
  icon(c, ['star', 'building', 'tree', 'train', 'key', 'cat'][k], 280, 110, 38, INK, 1.600);
  return cv;
}

export function drawCard(id, w, { text, title }) {
  const h = Math.round(w * 0.64); const cv = canvas(w, h); const c = cv.getContext('2d');
  const a = id[0] === 'a'; const bg = a ? '#F6B24A' : '#7CC4BF';
  c.fillStyle = PAPER; c.fillRect(0, 0, w, h);
  c.fillStyle = bg; c.fillRect(w * 0.03, w * 0.03, w * 0.34, h - w * 0.06);
  icon(c, CARD_ICON[id], w * 0.2, h / 2, w * 0.2, INK, 1.500);
  fitText(c, title, w * 0.42, h * 0.1, w * 0.52, h * 0.12, w * 0.05, { align: 'left', valign: 'top', weight: 700, color: a ? '#A85F00' : '#0F6E68' });
  fitText(c, text, w * 0.42, h * 0.55, w * 0.53, h * 0.6, w * 0.077, { align: 'left', lead: 1.1 });
  c.strokeStyle = INK; c.lineWidth = w * 0.008; c.strokeRect(0, 0, w, h);
  return cv;
}
export function drawCardBack(deck, title) {
  const w = 512; const h = 328; const cv = canvas(w, h); const c = cv.getContext('2d');
  c.fillStyle = deck === 'a' ? '#F6B24A' : '#7CC4BF'; c.fillRect(0, 0, w, h);
  c.strokeStyle = INK; c.lineWidth = 6; c.strokeRect(18, 18, w - 36, h - 36);
  icon(c, deck === 'a' ? 'spark' : 'door', w / 2, h * 0.4, 130, INK, 1.500);
  fitText(c, title, w / 2, h * 0.76, w * 0.8, 60, 54, { weight: 700 });
  return cv;
}
export function drawWood(size) {
  const cv = canvas(size, size); const c = cv.getContext('2d');
  c.fillStyle = '#6B4128'; c.fillRect(0, 0, size, size);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const planks = 6; const ph = size / planks;
  for (let p = 0; p < planks; p++) {
    c.fillStyle = `rgba(${rnd() < 0.5 ? '40,18,6' : '190,125,75'},${0.05 + rnd() * 0.1})`; c.fillRect(0, p * ph, size, ph);
    for (let k = 0; k < 60; k++) {
      const y = p * ph + rnd() * ph; const amp = rnd() * 5; const f = 0.004 + rnd() * 0.006;
      c.strokeStyle = `rgba(35,14,4,${0.04 + rnd() * 0.13})`; c.lineWidth = 0.6 + rnd() * 1.800;
      c.beginPath(); for (let x = 0; x <= size; x += 16) c.lineTo(x, Math.min((p + 1) * ph, Math.max(p * ph, y + Math.sin(x * f + k) * amp))); c.stroke();
    }
    c.fillStyle = 'rgba(20,8,2,.55)'; c.fillRect(0, p * ph, size, 2);
  }
  return cv;
}
export function drawPips(n, color) {
  const cv = canvas(128, 128); const c = cv.getContext('2d');
  c.fillStyle = color; c.fillRect(0, 0, 128, 128); c.fillStyle = INK;
  const P = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]] }[n];
  for (const [x, y] of P) { c.beginPath(); c.arc(32 + x * 32, 32 + y * 32, 11.500, 0, 7); c.fill(); }
  return cv;
}
