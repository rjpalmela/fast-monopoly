// Tiny synthesised sounds; no files to load.
import { Music } from './music.js';
let ctx = null; let music = null;
// 'on': music and sounds, 'fx': sounds only, 'off': silence.
const MODES = ['on', 'fx', 'off']; let mode = 'on'; let on = true;
try { const m = localStorage.getItem('sound'); if (MODES.includes(m)) mode = m; } catch { /* private mode */ }
on = mode !== 'off';
export const soundMode = () => mode;
export function nextSound() { mode = MODES[(MODES.indexOf(mode) + 1) % 3]; on = mode !== 'off'; try { localStorage.setItem('sound', mode); } catch { /* ignore */ } tune(); return mode; }
// Browsers allow sound only after a touch; call this from one.
export function unlock() { try { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume().then(tune, () => {}); tune(); } catch { /* no audio */ } }
// Music plays while the page is in view, never from a pocket.
function tune() {
  if (!ctx) return;
  if (mode === 'on' && !document.hidden) { if (ctx.state === 'running') (music ??= new Music(ctx, ctx.destination)).start(); } else music?.stop();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx?.state !== 'running') ctx?.resume().then(tune, () => {}); tune(); });
addEventListener('pointerup', unlock); addEventListener('keydown', unlock);
function noise(dur, freq, vol, q = 1.2) {
  if (!on || !ctx || ctx.state !== 'running') return;
  const n = ctx.sampleRate * dur; const b = ctx.createBuffer(1, n, ctx.sampleRate); const d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const s = ctx.createBufferSource(); s.buffer = b; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = vol; s.connect(f).connect(g).connect(ctx.destination); s.start();
}
function tone(freq, at, dur, vol, type = 'triangle') {
  if (!on || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + at; const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
}
export const play = {
  die: (v = 1) => noise(0.07, 1500 + Math.random() * 900, 0.5 * v, 2.5),
  tap: () => noise(0.035, 700, 0.16, 3),
  card: () => noise(0.16, 3200, 0.16, 0.7),
  gain: () => { tone(660, 0, 0.18, 0.09); tone(990, 0.08, 0.25, 0.09); },
  loss: () => { tone(330, 0, 0.2, 0.09); tone(247, 0.1, 0.3, 0.09); },
  buy: () => { noise(0.12, 2400, 0.2); tone(523, 0.05, 0.15, 0.08); tone(784, 0.14, 0.3, 0.08); },
  tick: () => tone(1250, 0, 0.05, 0.07, 'square'),
  alarm: () => [0, 0.2, 0.4].forEach((d) => tone(392, d, 0.16, 0.11, 'sawtooth')),
  ping: () => { tone(880, 0, 0.12, 0.08); tone(1175, 0.1, 0.22, 0.08); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.5, 0.1)),
};
