import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes, randomInt } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room } from './room.js';

const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const PORT = process.env.PORT || 3000;
const MAX_ROOMS = 500;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

// Shorter clocks for automated tests only.
const rules = process.env.TEST_RULES ? JSON.parse(process.env.TEST_RULES) : {};

const rooms = new Map();
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newCode() {
  let c;
  do c = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(c));
  return c;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/health') { res.end('ok'); return; }
  let rel;
  try { rel = path.normalize(decodeURIComponent(url.pathname)); } catch { res.writeHead(400).end(); return; }
  let file = path.join(DIST, rel);
  if (file !== DIST && !file.startsWith(DIST + path.sep)) { res.writeHead(403).end(); return; }
  if (!path.extname(file)) file = path.join(DIST, 'index.html');
  try {
    const body = await readFile(file);
    const hashed = /-[A-Z0-9]{8}\./.test(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache' });
    res.end(body);
  } catch { res.writeHead(404).end('not found'); }
});

const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const wss = new WebSocketServer({ server, maxPayload: 4096 });

wss.on('connection', (ws) => {
  let room = null; let seat = null;
  let budget = 40; let stamp = Date.now();
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  const send = (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  const index = () => room.seats.indexOf(seat);
  const enter = (r, i, then) => {
    if (room) { const old = index(); if (old >= 0) room.detach(old, send); }
    room = r; seat = r.seats[i];
    r.attach(i, send);
    send({ t: 'joined', code: r.code, token: seat.token });
    then?.(i);
    r.flush();
  };

  ws.on('message', (raw) => {
    const t = Date.now();
    budget = Math.min(40, budget + ((t - stamp) / 1000) * 15); stamp = t;
    if (--budget < 0) return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if ('name' in m) m.name = clean(m.name, 16);
    if ('country' in m) m.country = clean(m.country, 2).toUpperCase();

    if (m.t === 'create') {
      if (rooms.size >= MAX_ROOMS) return send({ t: 'error', k: 'busy' });
      const r = new Room(newCode(), { rules });
      rooms.set(r.code, r);
      return enter(r, r.addHuman({ name: m.name ?? '', country: m.country, token: randomBytes(12).toString('hex') }), (i) => {
        if (m.opts && typeof m.opts === 'object') r.handle(i, { ...m.opts, t: 'opts' });
        if (m.solo) r.handle(i, { t: 'start' }); // one click, straight into a game against the computers
      });
    }
    // Is the seat this browser had still there? Asked by the first screen, without sitting down.
    if (m.t === 'look') {
      const r = rooms.get(clean(m.code, 5).toUpperCase()); const there = !!r && r.phase !== 'over' && r.seats.some((s) => s?.token && s.token === m.token);
      return send({ t: 'seat', code: m.code, there });
    }
    if (m.t === 'join') {
      const r = rooms.get(clean(m.code, 5).toUpperCase());
      if (!r) return send({ t: 'error', k: 'gone' });
      const back = r.seats.findIndex((s) => s.token && s.token === m.token);
      if (back >= 0) {
        enter(r, back);
        if (r.last && !['lobby', 'over'].includes(r.phase)) send({ t: 'resume' });
        return;
      }
      if (m.peek) return send({ t: 'room', phase: r.phase, n: r.seats.length });
      const i = r.addHuman({ name: m.name ?? '', country: m.country, token: randomBytes(12).toString('hex') });
      return i < 0 ? send({ t: 'error', k: r.phase === 'lobby' ? 'full' : 'started' }) : enter(r, i);
    }
    if (!room) return;
    const i = index();
    if (i < 0) return;
    try { room.handle(i, m); } catch (e) { console.error('message failed', m.t, e); }
    if (m.t === 'leave') { room.detach(room.seats.indexOf(seat), send); room.flush(); room = null; seat = null; }
  });

  const opened = Date.now();
  ws.on('close', (why) => {
    console.log(`closed code=${why} after=${Math.round((Date.now() - opened) / 1000)}s seat=${room ? index() : '-'} phase=${room?.phase ?? '-'}`);
    if (room && index() >= 0) { room.detach(index(), send); room.flush(); }
  });
});

setInterval(() => {
  const t = Date.now();
  for (const r of rooms.values()) {
    try { r.tick(); } catch (e) { console.error('tick failed', r.code, e); }
    if (!r.connected() && t - r.touched > 45 * 60000) rooms.delete(r.code);
  }
}, 100);
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
}, 20000);

// A redeploy stops the old container with SIGTERM. Leave cleanly, or Railway
// reports a crash. Start with `node`, not `npm start`, so the signal arrives here.
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => {
  for (const ws of wss.clients) ws.close(1001);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
});

server.listen(PORT, '0.0.0.0', () => console.log(`listening on ${PORT}`));
