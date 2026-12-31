// Quiet background music, composed on the fly: slow electric-piano chords, a
// soft bass and a sparse tune that never repeats exactly. Original; no files.
const BEAT = 60 / 63; const BAR = BEAT * 4;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
// [bass, chord voicing, notes the tune may use]
const C = {
  Cmaj9: [36, [52, 55, 59, 62], [67, 71, 72, 74, 76, 79]], Am9: [33, [52, 55, 59, 60], [67, 69, 71, 72, 76]],
  Fmaj9: [29, [52, 55, 57, 60], [67, 69, 72, 76, 77]], G13: [31, [53, 57, 59, 64], [67, 69, 71, 74, 76]],
  Dm9: [38, [53, 57, 60, 64], [65, 69, 72, 74, 76]], Em7: [40, [50, 55, 59, 62], [67, 71, 74, 76]],
  Bbmaj9: [34, [53, 57, 60, 62], [65, 69, 72, 74]], Ebmaj9: [39, [53, 55, 58, 62], [65, 67, 70, 74]],
};
const PARTS = [
  ['Cmaj9', 'Am9', 'Dm9', 'G13'], ['Cmaj9', 'Em7', 'Fmaj9', 'G13'],
  ['Fmaj9', 'Em7', 'Dm9', 'Cmaj9'], ['Am9', 'Dm9', 'G13', 'Cmaj9'], ['Fmaj9', 'Bbmaj9', 'Ebmaj9', 'G13'],
];
const FORM = [0, 1, 0, 3, 2, 3, 0, 4];

export class Music {
  constructor(ctx, out, level = 0.34) {
    this.ctx = ctx; this.level = level; this.bar = 0; this.next = 0; this.last = 72;
    this.gain = ctx.createGain(); this.gain.gain.value = 0; this.gain.connect(out);
    const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1700; soft.Q.value = 0.3; soft.connect(this.gain);
    // A small warm room.
    const len = Math.floor(ctx.sampleRate * 2.4); const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
    const room = ctx.createConvolver(); room.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.35; room.connect(wet).connect(soft);
    this.bus = ctx.createGain(); this.bus.connect(soft); this.bus.connect(room);
  }
  key(m, at, dur, vol, pan = 0) {
    const { ctx } = this; const g = ctx.createGain(); const p = ctx.createStereoPanner(); p.pan.value = pan;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.025); g.gain.exponentialRampToValueAtTime(vol * 0.35, at + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    // A tine: the note, plus a faint bell that dies quickly.
    for (const [ratio, v, d, detune] of [[1, 1, dur, -3], [1, 0.5, dur, 4], [4, 0.09, 0.5, 0]]) {
      const o = ctx.createOscillator(); const a = ctx.createGain(); o.frequency.value = hz(m) * ratio; o.detune.value = detune;
      a.gain.setValueAtTime(v, at); a.gain.exponentialRampToValueAtTime(Math.max(0.0001, d === dur ? v : 0.0001), at + d);
      o.connect(a).connect(g); o.start(at); o.stop(at + d + 0.05);
    }
    g.connect(p).connect(this.bus);
  }
  bass(m, at, dur) {
    const { ctx } = this; const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = hz(m + 12);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.16, at + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(this.bus); o.start(at); o.stop(at + dur + 0.05);
  }
  playBar(t) {
    const r = Math.random; const part = PARTS[FORM[Math.floor(this.bar / 4) % FORM.length]]; const [root, chord, tune] = C[part[this.bar % 4]];
    chord.forEach((m, i) => this.key(m, t + i * 0.035 + r() * 0.012, BAR * 1.15, 0.085, (i - 1.5) * 0.22));
    if (r() < 0.45) chord.slice(1).forEach((m, i) => this.key(m, t + BEAT * 2.5 + i * 0.02, BEAT * 2, 0.04, (i - 1) * 0.25));
    this.bass(root, t, BEAT * 2.6); if (r() < 0.5) this.bass(root + 7, t + BEAT * 3, BEAT * 1.2);
    // The tune rests every fourth bar or so and moves in small steps.
    if (this.bar % 4 !== 3 && r() < 0.8) {
      const spots = [0, 1, 1.5, 2, 3, 3.5].filter(() => r() < 0.42);
      for (const s of spots) {
        const near = tune.filter((m) => Math.abs(m - this.last) <= 5 && m !== this.last); const m = near.length ? near[Math.floor(r() * near.length)] : tune[0];
        this.last = m; this.key(m, t + s * BEAT + r() * 0.02, BEAT * 2.4, 0.075, 0.15);
      }
    }
    this.bar++;
  }
  fill(until) { while (this.next < until) { this.playBar(this.next); this.next += BAR; } }
  start() {
    const t = this.ctx.currentTime; const level = this.level * (this.volume ?? 1);
    if (this.timer) return void this.gain.gain.setTargetAtTime(level, t, 0.08);
    if (this.next < t + 0.1) this.next = t + 0.1;
    this.gain.gain.cancelScheduledValues(t); this.gain.gain.setTargetAtTime(level, t, 1.8);
    const go = () => { if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + 0.1; this.fill(this.ctx.currentTime + BAR + 1); };
    go(); this.timer = setInterval(go, 1000);
  }
  stop() {
    if (!this.timer) return; clearInterval(this.timer); this.timer = null;
    const t = this.ctx.currentTime; this.gain.gain.cancelScheduledValues(t); this.gain.gain.setTargetAtTime(0, t, 0.25);
  }
}
