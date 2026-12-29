import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BOARD, PROPS, setOf } from '../shared/board.js';
import * as TX from './textures.js';

const { BOARD_SIZE, cell, PLAYER_COLORS } = TX;
const TOP = 0.16; // height of the board's surface
const seatAngle = (seat) => (-seat * Math.PI) / 2;
const place = (seat, x, y, z) => new THREE.Vector3(x, y, z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, seatAngle(seat));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Break an amount into notes, keeping some small change like a real player would.
export function notesFor(cash) {
  const quota = [0, 4, 2, 3, 2, 2]; const out = []; let rem = Math.max(0, cash);
  TX.DENOMS.forEach((d, k) => {
    let keep = 0; for (let j = k + 1; j < 6; j++) keep += quota[j] * TX.DENOMS[j];
    const n = k === 5 ? Math.floor(rem / d) : Math.max(0, Math.floor((rem - keep) / d));
    out.push(n); rem -= n * d;
  });
  return out;
}

export class Table {
  constructor(el, { low = false } = {}) {
    this.low = low;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' }));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#0D1720'); this.scene.fog = new THREE.Fog('#0D1720', 26, 52);
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.38;
    this.cam = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    this.tweens = new Set(); this.me = 0; this.view = 'table'; this.orbit = { a: 0, p: 0, zoom: 1 };
    this.camPos = new THREE.Vector3(0, 15, 17); this.camAt = new THREE.Vector3(); this.focus = null;
    this.busy = 0; this.last = 0;
    this.lights(); this.furniture(); this.input(el);
    this.resize(); addEventListener('resize', () => this.resize());
    r.setAnimationLoop((t) => this.frame(t));
  }

  lights() {
    const s = new THREE.SpotLight('#FFE2B8', 900, 60, 0.75, 0.6, 1.9);
    s.position.set(3.500, 19, 3); s.target.position.set(0, 0, 0); s.castShadow = true;
    s.shadow.mapSize.setScalar(this.low ? 1024 : 2048); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.02; s.shadow.radius = 4;
    s.shadow.camera.near = 8; s.shadow.camera.far = 32;
    this.scene.add(s, s.target);
    const fill = new THREE.DirectionalLight('#9CC4E8', 0.55); fill.position.set(-8, 9, -10); this.scene.add(fill);
  }

  tex(cv, aniso = true) {
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    if (aniso) t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    return t;
  }
  mesh(geo, mat, cast = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; }

  furniture() {
    const wood = this.tex(TX.drawWood(1024)); wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(1.500, 1.500);
    const top = this.mesh(new RoundedBoxGeometry(20.6, 0.8, 20.6, 3, 0.35), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.5 }), false);
    top.position.y = -0.4; this.scene.add(top);
    this.boardMat = new THREE.MeshStandardMaterial({ roughness: 0.62 });
    const edge = new THREE.MeshStandardMaterial({ color: TX.INK, roughness: 0.7 });
    const b = this.mesh(new THREE.BoxGeometry(BOARD_SIZE + 0.16, TOP - 0.02, BOARD_SIZE + 0.16), edge); b.position.y = TOP / 2 - 0.01;
    this.boardMesh = this.mesh(new THREE.PlaneGeometry(BOARD_SIZE, BOARD_SIZE), this.boardMat, false);
    this.boardMesh.rotation.x = -Math.PI / 2; this.boardMesh.position.y = TOP;
    this.scene.add(b, this.boardMesh);
    this.hilite = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#FFCF33', transparent: true, opacity: 0.38, depthWrite: false }));
    this.hilite.rotation.x = -Math.PI / 2; this.hilite.visible = false; this.scene.add(this.hilite);
  }

  // Build everything that depends on who is playing and what they see.
  setup({ me, look }) {
    this.dynamic?.removeFromParent(); this.dynamic = new THREE.Group(); this.scene.add(this.dynamic);
    this.tweens.clear();
    this.me = me; this.look = look;
    this.boardMat.map?.dispose(); this.boardMat.map = this.tex(TX.drawBoard(this.low ? 2048 : 4096, look)); this.boardMat.needsUpdate = true;
    this.makePlayers(); this.makeNotes(); this.makeDeeds(); this.makeCards(); this.makeDice();
    this.build = new THREE.Group(); this.dynamic.add(this.build); this.builtKey = null;
    this.pos = [0, 0, 0, 0]; this.jailed = [0, 0, 0, 0];
    this.pawns.forEach((p, i) => p.position.copy(this.spot(i, 0)));
  }

  makePlayers() {
    const std = (color, roughness = 0.4, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
    // Four pawns: tram, coffee pot, cactus, snail.
    const shapes = [
      (g, m, dark) => { const b = this.mesh(new RoundedBoxGeometry(0.3, 0.3, 0.56, 3, 0.06), m); b.position.y = 0.26; const w = this.mesh(new THREE.BoxGeometry(0.31, 0.11, 0.44), dark); w.position.y = 0.31; const r = this.mesh(new THREE.BoxGeometry(0.03, 0.12, 0.2), dark); r.position.y = 0.47; g.add(b, w, r); },
      (g, m, dark) => { const a = this.mesh(new THREE.CylinderGeometry(0.11, 0.18, 0.24, 8), m); a.position.y = 0.2; const c = this.mesh(new THREE.CylinderGeometry(0.17, 0.11, 0.24, 8), m); c.position.y = 0.44; const k = this.mesh(new THREE.SphereGeometry(0.045, 12, 8), dark); k.position.y = 0.6; const h = this.mesh(new THREE.TorusGeometry(0.1, 0.028, 8, 16), dark); h.position.set(0.2, 0.44, 0); g.add(a, c, k, h); },
      (g, m, dark) => { const p = this.mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.16, 16), dark); p.position.y = 0.15; const t = this.mesh(new THREE.CapsuleGeometry(0.1, 0.34, 6, 16), m); t.position.y = 0.42; g.add(p, t); for (const s of [-1, 1]) { const a = this.mesh(new THREE.CapsuleGeometry(0.05, 0.12, 4, 12), m); a.position.set(s * 0.17, 0.42 + s * 0.05, 0); const j = this.mesh(new THREE.CapsuleGeometry(0.045, 0.08, 4, 12), m); j.rotation.z = Math.PI / 2; j.position.set(s * 0.11, 0.36 + s * 0.05, 0); g.add(a, j); } },
      (g, m, dark) => { const b = this.mesh(new THREE.CapsuleGeometry(0.08, 0.4, 6, 14), dark); b.rotation.x = Math.PI / 2; b.position.y = 0.14; const s = this.mesh(new THREE.TorusGeometry(0.12, 0.09, 12, 24), m); s.rotation.y = Math.PI / 2; s.position.set(0, 0.32, 0.03); const h = this.mesh(new THREE.SphereGeometry(0.085, 16, 12), dark); h.position.set(0, 0.28, -0.26); g.add(b, s, h); for (const x of [-0.04, 0.04]) { const e = this.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14), dark); e.position.set(x, 0.4, -0.29); g.add(e); } },
    ];
    this.pawns = PLAYER_COLORS.map((col, i) => {
      const g = new THREE.Group(); const m = std(col, 0.28, { metalness: 0.1 }); const dark = std(TX.INK, 0.4);
      const base = this.mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.07, 28), dark); base.position.y = 0.035; g.add(base);
      shapes[i](g, m, dark); g.scale.setScalar(1.15); this.dynamic.add(g); return g;
    });
    // The other people at the table: turned wooden figures in their colour.
    const pts = [[0, 0], [1.45, 0], [1.55, 0.4], [1.3, 1.6], [0.95, 2.5], [0.5, 3.05], [0.42, 3.3]].map(([x, y]) => new THREE.Vector2(x, y));
    const body = new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(36), 40);
    this.people = PLAYER_COLORS.map((col, i) => {
      const g = new THREE.Group(); if (i === this.me) return g;
      const wood = std('#D9A877', 0.55); const hair = std(['#3A2418', '#C8742E', '#22252E', '#E8E2D4'][i], 0.7);
      const b = this.mesh(body, std(col, 0.5)); const h = this.mesh(new THREE.SphereGeometry(0.92, 36, 28), wood); h.position.y = 4;
      g.add(b, h);
      for (const x of [-0.3, 0.3]) { const e = this.mesh(new THREE.SphereGeometry(0.085, 12, 10), std('#16181D', 0.2), false); e.position.set(x, 4.1, 0.87); g.add(e); }
      const cap = this.mesh(new THREE.SphereGeometry(0.97, 32, 20, 0, Math.PI * 2, 0, [1.25, 1.5, 1.15, 1.35][i]), hair); cap.position.y = 4.04; cap.rotation.x = -0.35; g.add(cap);
      if (i === 1) { const bun = this.mesh(new THREE.SphereGeometry(0.38, 20, 16), hair); bun.position.set(0, 5.05, -0.3); g.add(bun); }
      if (i === 2) { const brim = this.mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.08, 36), std(col, 0.6)); brim.position.set(0, 4.6, 0); const crown = this.mesh(new THREE.CylinderGeometry(0.72, 0.85, 0.6, 36), std(col, 0.6)); crown.position.y = 4.9; g.add(brim, crown); }
      g.scale.setScalar(0.82); g.position.copy(place(i, 0, -1.500, 11.900)); g.rotation.y = seatAngle(i) + Math.PI; g.userData.base = g.position.y;
      this.dynamic.add(g); return g;
    });
  }

  makeNotes() {
    const side = new THREE.MeshStandardMaterial({ color: '#E8E6DC', roughness: 0.9 });
    const geo = new THREE.BoxGeometry(1.12, 0.018, 0.525);
    this.notes = TX.DENOMS.map((_, k) => {
      const face = new THREE.MeshStandardMaterial({ map: this.tex(TX.drawNote(k, this.look)), roughness: 0.85 });
      const m = new THREE.InstancedMesh(geo, [side, side, face, side, side, side], 4 * 14);
      m.castShadow = m.receiveShadow = true; m.count = 0; m.frustumCulled = false; this.dynamic.add(m); return m;
    });
  }
  setCash(cash) {
    const o = new THREE.Object3D();
    this.notes.forEach((m, k) => {
      let n = 0;
      cash.forEach((c, seat) => {
        const count = Math.min(14, notesFor(c)[k]);
        for (let j = 0; j < count; j++) {
          const jit = Math.sin(seat * 91 + k * 37 + j * 13);
          o.position.copy(place(seat, -5.200 + (k % 3) * 1.250 + jit * 0.03, 0.012 + j * 0.0205, 7.200 + Math.floor(k / 3) * 0.72 + Math.cos(j * 7 + k) * 0.02));
          o.rotation.set(0, seatAngle(seat) + jit * 0.05, 0); o.updateMatrix(); m.setMatrixAt(n++, o.matrix);
        }
      });
      m.count = n; m.instanceMatrix.needsUpdate = true;
    });
  }

  makeDeeds() {
    const map = this.tex(TX.drawDeedAtlas(this.low ? 146 : 220, this.look));
    const front = new THREE.MeshStandardMaterial({ map, roughness: 0.7 });
    const back = new THREE.MeshStandardMaterial({ color: '#8C979C', roughness: 0.8 });
    this.deeds = {};
    PROPS.forEach((s, n) => {
      const g = new THREE.BoxGeometry(0.66, 0.02, 0.92); const uv = g.attributes.uv; const c = n % 7; const r = Math.floor(n / 7);
      for (let v = 8; v < 12; v++) uv.setXY(v, (c + uv.getX(v)) / 7, 1 - (r + 1 - uv.getY(v)) / 4);
      const m = this.mesh(g, [back, back, front, back, back, back]); m.visible = false; m.userData = { space: s, owner: -1 }; this.dynamic.add(m); this.deeds[s] = m;
    });
  }
  // Deeds lie in front of their owner, fanned by colour group.
  setDeeds(owner, mort) {
    for (let seat = 0; seat < 4; seat++) {
      const groups = [];
      for (const s of PROPS) if (owner[s] === seat) { const id = setOf(s)[0]; let g = groups.find((x) => x.id === id); if (!g) groups.push((g = { id, l: [] })); g.l.push(s); }
      groups.forEach((g, n) => g.l.forEach((s, j) => {
        const row = Math.floor(n / 6); const x = -1.250 + (n % 6) * 0.9 + j * 0.055; const z = 7.050 + row * 1.300 + j * 0.3;
        this.deedTo(s, seat, place(seat, x, 0.015 + j * 0.021, z), mort[s]);
      }));
    }
    for (const s of PROPS) if (owner[s] < 0) { this.deeds[s].visible = false; this.deeds[s].userData.owner = -1; }
  }
  deedTo(s, seat, to, flipped) {
    const m = this.deeds[s]; const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, seatAngle(seat), flipped ? Math.PI : 0, 'YXZ'));
    if (m.userData.owner < 0) { const c = cell(s); m.position.set(c.x, TOP + 0.3, c.z); m.visible = true; }
    m.userData.owner = seat;
    if (m.position.distanceTo(to) < 0.001 && m.quaternion.angleTo(q) < 0.01) return;
    const p0 = m.position.clone(); const q0 = m.quaternion.clone(); const lift = Math.min(2, p0.distanceTo(to) * 0.25);
    this.tween(700, (k) => { const e = ease(k); m.position.lerpVectors(p0, to, e); m.position.y += Math.sin(e * Math.PI) * lift; m.quaternion.slerpQuaternions(q0, q, e); }, m);
  }

  makeCards() {
    this.decks = {};
    for (const [d, x, z] of [['a', -2.150, -2.150], ['b', 2.150, 2.150]]) {
      const back = new THREE.MeshStandardMaterial({ map: this.tex(TX.drawCardBack(d, this.look.t('sp_' + d))), roughness: 0.7 });
      const side = new THREE.MeshStandardMaterial({ color: '#EDEFEA', roughness: 0.9 });
      const m = this.mesh(new THREE.BoxGeometry(1.700, 0.22, 1.090), [side, side, back, side, side, side]);
      m.position.copy(new THREE.Vector3(x, TOP + 0.11, z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, seatAngle(this.me)));
      m.rotation.y = seatAngle(this.me) + Math.PI / 4; this.dynamic.add(m); this.decks[d] = m;
    }
  }
  async showCard(seat, id, cv) {
    const face = new THREE.MeshStandardMaterial({ map: this.tex(cv), roughness: 0.7, side: THREE.DoubleSide });
    const m = this.mesh(new THREE.PlaneGeometry(1.700, 1.090), face);
    const from = this.decks[id[0]].position.clone(); const to = place(seat, 0, 1.500, seat === this.me ? 5.200 : 4.700);
    const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
    m.position.copy(from); m.quaternion.copy(q0); this.dynamic.add(m);
    const look = new THREE.Object3D(); look.position.copy(to); look.lookAt(this.cam.position);
    await this.tween(420, (k) => { const e = ease(k); m.position.lerpVectors(from, to, e); m.quaternion.slerpQuaternions(q0, look.quaternion, e); });
    await wait(1000);
    await this.tween(240, (k) => { m.position.y = to.y - k * 1.300; m.scale.setScalar(1 - k * 0.7); });
    m.removeFromParent(); face.map.dispose(); face.dispose(); m.geometry.dispose();
  }

  makeDice() {
    // Box faces +x -x +y -y +z -z carry 1 6 2 5 3 4.
    const up = { 1: [1, 0, 0], 6: [-1, 0, 0], 2: [0, 1, 0], 5: [0, -1, 0], 3: [0, 0, 1], 4: [0, 0, -1] };
    this.dieUp = Object.fromEntries(Object.entries(up).map(([n, v]) => [n, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...v), THREE.Object3D.DEFAULT_UP)]));
    const geo = new RoundedBoxGeometry(0.52, 0.52, 0.52, 4, 0.075);
    this.dice = PLAYER_COLORS.map((col, seat) => {
      const mats = [1, 6, 2, 5, 3, 4].map((n) => new THREE.MeshStandardMaterial({ map: this.tex(TX.drawPips(n, col), false), roughness: 0.32 }));
      return [0, 1].map((k) => { const m = this.mesh(geo, mats); m.visible = false; m.position.copy(place(seat, k * 0.8 - 0.4, TOP + 0.26, 3)); this.dynamic.add(m); return m; });
    });
  }
  throwDice(report, knock) {
    report.forEach((r, seat) => {
      this.dice[seat].forEach((m, k) => {
        m.visible = !!r; if (!r) return;
        const from = place(seat, (k - 0.5) * 0.9, 2.400, 8.500);
        const to = place(seat, (k - 0.5) * 1.150 + (Math.random() - 0.5) * 0.4, TOP + 0.26, 2.500 + (Math.random() - 0.5) * 0.7);
        const end = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.random() * 6).multiply(this.dieUp[r.dice[k]]);
        const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); const spin = 14 + Math.random() * 8; const q = new THREE.Quaternion();
        const delay = seat * 70 + k * 50;
        setTimeout(() => {
          let hits = 0;
          this.tween(1250, (t) => {
            const e = 1 - (1 - t) ** 2.200; m.position.lerpVectors(from, to, e);
            // Drop, then two shrinking bounces.
            const y = t < 0.42 ? 1 - (t / 0.42) ** 2 : t < 0.72 ? 0.34 * (1 - ((t - 0.57) / 0.15) ** 2) : t < 0.9 ? 0.1 * (1 - ((t - 0.81) / 0.09) ** 2) : 0;
            m.position.y = to.y + Math.max(0, y) * 2.300;
            m.quaternion.copy(end).premultiply(q.setFromAxisAngle(axis, spin * (1 - t) ** 2));
            if (hits === 0 && t > 0.42) { hits = 1; knock(1); } else if (hits === 1 && t > 0.72) { hits = 2; knock(0.4); }
          });
        }, delay);
      });
    });
  }

  spot(i, s) {
    const c = cell(s); const inJail = this.jailed?.[i];
    const local = c.corner ? [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]][i] : [[-0.22, -0.02], [0.22, -0.02], [-0.22, 0.5], [0.22, 0.5]][i];
    const v = new THREE.Vector3(local[0], 0, local[1]).applyAxisAngle(THREE.Object3D.DEFAULT_UP, (-c.side * Math.PI) / 2);
    if (inJail) v.multiplyScalar(0.55);
    return v.add(new THREE.Vector3(c.x, TOP, c.z));
  }
  async hop(i, from, n, tap) {
    const p = this.pawns[i]; const steps = Math.abs(n); const dir = Math.sign(n);
    const ms = (Math.min(12, steps) * 130) / steps;
    for (let k = 1; k <= steps; k++) {
      const s = (from + dir * k + 40) % 40; const a = p.position.clone(); const b = this.spot(i, s);
      const c = cell(s); const turn = (-c.side * Math.PI) / 2 + Math.PI / 2;
      await this.tween(ms, (t) => { p.position.lerpVectors(a, b, t); p.position.y = TOP + Math.sin(t * Math.PI) * 0.34; });
      p.rotation.y = turn; tap?.();
    }
  }
  async slide(i, s) {
    const p = this.pawns[i]; const a = p.position.clone(); const b = this.spot(i, s);
    await this.tween(450, (t) => { const e = ease(t); p.position.lerpVectors(a, b, e); p.position.y = TOP + Math.sin(e * Math.PI) * 1.800; });
  }
  setPawns(pos, jail, out) {
    this.pos = [...pos]; this.jailed = [...jail];
    this.pawns.forEach((p, i) => { p.visible = !out[i]; p.position.copy(this.spot(i, pos[i])); p.rotation.y = (-cell(pos[i]).side * Math.PI) / 2 + Math.PI / 2; });
    this.people.forEach((g, i) => { g.visible = i !== this.me; g.userData.out = out[i]; });
  }

  setHouses(houses) {
    const key = houses.join(); if (key === this.builtKey) return; this.builtKey = key;
    this.build.clear();
    this.hGeo ??= { wall: new THREE.BoxGeometry(0.17, 0.15, 0.2), roof: new THREE.ConeGeometry(0.165, 0.13, 4, 1), tower: new RoundedBoxGeometry(0.3, 0.62, 0.24, 2, 0.02), cap: new THREE.BoxGeometry(0.2, 0.07, 0.16), band: new THREE.BoxGeometry(0.31, 0.045, 0.25) };
    this.hMat ??= { wall: new THREE.MeshStandardMaterial({ color: '#FAF6EA', roughness: 0.6 }), roof: new THREE.MeshStandardMaterial({ color: '#D2553A', roughness: 0.6 }), tower: new THREE.MeshStandardMaterial({ color: '#F6F3E8', roughness: 0.35 }), glass: new THREE.MeshStandardMaterial({ color: '#1C6E86', roughness: 0.2, metalness: 0.3 }) };
    houses.forEach((n, s) => {
      if (!n) return;
      const c = cell(s); const g = new THREE.Group(); g.position.set(c.x, TOP, c.z); g.rotation.y = (-c.side * Math.PI) / 2;
      const add = (geo, mat, x, y, z, ry = 0) => { const m = this.mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); };
      if (n === 5) { add(this.hGeo.tower, this.hMat.tower, 0, 0.31, -0.62); for (let k = 0; k < 4; k++) add(this.hGeo.band, this.hMat.glass, 0, 0.13 + k * 0.13, -0.62); add(this.hGeo.cap, this.hMat.roof, 0, 0.65, -0.62); }
      else for (let k = 0; k < n; k++) { const x = (k - (n - 1) / 2) * 0.225; add(this.hGeo.wall, this.hMat.wall, x, 0.075, -0.62); add(this.hGeo.roof, this.hMat.roof, x, 0.21, -0.62, Math.PI / 4); }
      this.build.add(g);
    });
  }

  highlight(s) {
    this.hilite.visible = s != null; if (s == null) return;
    const c = cell(s); const w = c.corner ? 1.600 : 1; this.hilite.scale.set(c.side % 2 ? 1.600 : w, c.side % 2 ? w : 1.600, 1);
    this.hilite.position.set(c.x, TOP + 0.012, c.z);
  }

  tween(ms, fn, key) {
    return new Promise((done) => {
      if (key) for (const t of this.tweens) if (t.key === key) this.tweens.delete(t);
      this.tweens.add({ t0: performance.now(), ms, fn, done, key });
    });
  }

  resize() {
    const w = innerWidth; const h = innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.low ? 1.700 : 2)); this.renderer.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  // Where the camera wants to be, in my seat's frame.
  goal() {
    const wide = Math.min(1, this.cam.aspect / 1.500); const z = this.orbit.zoom / wide;
    let pos; let at;
    if (this.view === 'top') { pos = [0, 24 * z, 3.200]; at = [0, 0, 0.9]; }
    else if (this.view === 'space' && this.focus != null) {
      const c = cell(this.focus); const v = new THREE.Vector3(c.x, 0, c.z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -seatAngle(this.me));
      // Keep the space left of centre: the decision card sits on the right.
      at = [v.x * 0.86 + 1.700, 0, v.z * 0.86]; pos = [at[0] * 0.8, 7.400 * z, at[2] + 7.200 * z];
    } else if (this.view === 'roll') { pos = [0, 12.200 * z, 16 * z]; at = [0, 0, 0.2]; }
    else { pos = [0, 12.300 * z, 18.600 * z - 0.6]; at = [0, 0.2, -0.35]; }
    const p = new THREE.Vector3(...pos); const a = new THREE.Vector3(...at);
    const off = p.sub(a); const sph = new THREE.Spherical().setFromVector3(off);
    sph.theta += this.orbit.a; sph.phi = Math.min(1.350, Math.max(0.08, sph.phi + this.orbit.p));
    off.setFromSpherical(sph).add(a);
    const up = THREE.Object3D.DEFAULT_UP; const ang = seatAngle(this.me);
    return [off.applyAxisAngle(up, ang), a.applyAxisAngle(up, ang)];
  }
  setView(v, focus = null, keepOrbit = false) { this.view = v; this.focus = focus; if (!keepOrbit) this.orbit = { a: 0, p: 0, zoom: 1 }; }

  input(el) {
    const pts = new Map(); let moved = 0; let pinch = 0;
    el.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p[0]; const dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.zoom(pinch / d); pinch = d; }
      else if (moved > 8) { this.orbit.a = Math.max(-0.9, Math.min(0.9, this.orbit.a - dx * 0.004)); this.orbit.p = Math.max(-0.7, Math.min(0.5, this.orbit.p - dy * 0.003)); }
    });
    const up = (e) => {
      if (pts.delete(e.pointerId) && moved < 8 && e.type === 'pointerup' && !pinch) this.pick(e.clientX, e.clientY);
      if (!pts.size) pinch = 0;
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(1 + Math.sign(e.deltaY) * 0.06); }, { passive: false });
  }
  zoom(k) { this.orbit.zoom = Math.max(0.45, Math.min(1.350, this.orbit.zoom * k)); }
  pick(x, y) {
    if (!this.deeds) return;
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.cam);
    const d = ray.intersectObjects(Object.values(this.deeds).filter((m) => m.visible))[0];
    if (d) return this.onPick?.(d.object.userData.space);
    const hit = ray.intersectObject(this.boardMesh)[0]; if (!hit) return this.onPick?.(null);
    let best = null;
    for (let i = 0; i < 40; i++) { const c = cell(i); const w = c.corner ? 0.8 : 0.5; const [hw, hh] = c.side % 2 && !c.corner ? [0.8, w] : [w, 0.8]; if (Math.abs(hit.point.x - c.x) <= hw && Math.abs(hit.point.z - c.z) <= hh) best = i; }
    this.onPick?.(best);
  }

  frame(t) {
    // Half rate when nothing is moving: saves battery on phones.
    const [p, a] = this.goal(); const still = this.camPos.distanceTo(p) < 0.01 && !this.tweens.size;
    if (still && t - this.last < 30) return;
    const dt = Math.min(0.1, (t - this.last) / 1000); this.last = t;
    const now = performance.now();
    for (const w of [...this.tweens]) { const k = Math.min(1, (now - w.t0) / w.ms); w.fn(k); if (k >= 1) { this.tweens.delete(w); w.done(); } }
    const f = 1 - Math.exp(-dt * 4.500); this.camPos.lerp(p, f); this.camAt.lerp(a, f);
    this.cam.position.copy(this.camPos); this.cam.lookAt(this.camAt);
    this.people?.forEach((g, i) => { if (g.userData.base !== undefined) { g.rotation.z = Math.sin(t / 1700 + i * 2) * 0.018; g.position.y += ((g.userData.out ? -7 : g.userData.base) - g.position.y) * 0.04; } });
    if (this.hilite.visible) this.hilite.material.opacity = 0.28 + Math.sin(t / 260) * 0.12;
    this.renderer.render(this.scene, this.cam);
  }
}
