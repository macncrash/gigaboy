// Skylines: what lies beyond the street, a different town for every mood.
//
// Every feature is built at its TRUE position in a virtual landscape (metres,
// street along -Z, +X to the right of the rider) around an anchor:
//
//   period 0    fixed in the world: comes slowly nearer over a run (mountains
//               4-7 km away grow a little, a city 3 km away a lot)
//   period > 0  repeats every `period` metres along the street: landmarks
//               beside the road come nearer, grow and slide past, then
//               reappear far ahead (faded in through the haze)
//   period < 0  locked to the camera (infinitely far: the last ridge)
//
// Backdrop's vertex shader slides every vertex along its own view ray into a
// thin shell 150-205 m out (inside the chase camera's far plane). The image
// is unchanged by that — direction is preserved — so parallax, size and the
// order things cover each other are those of the true landscape.
//
// Glow codes (aGlow): 0 plain, 0.5 a window (dark glass by day), 1 a lit
// window, 2 a red beacon (blinks), 3 a white strobe, 4 a facade whose
// windows are drawn by the shader (fading to their average when tiny).
// Animation (aAnim): [1, rad/s] spins about the anchor's Z axis (turbine
// blades, a ferris wheel); [2, m] bobs up and down (floating things).
import * as THREE from 'three';
import { paletteColor } from '../MaterialLibrary.js';

const TAU = Math.PI * 2;
const pal = (k) => paletteColor(k);
const mix = (a, b, t) => (typeof a === 'string' ? pal(a) : a).clone().lerp(typeof b === 'string' ? pal(b) : b, t);

export class Builder {
  constructor() {
    this.pos = []; this.nor = []; this.col = []; this.anc = []; this.anim = []; this.glow = []; this.per = [];
    this.a = [0, 0, 0]; this.p = 0; this.an = [0, 0];
  }

  /** Start a feature: anchor (world), period (see header), anim. */
  at(x, y, z, { period = 0, anim = null } = {}) {
    this.a = [x, y, z];
    this.p = period;
    this.an = anim ?? [0, 0];
    return this;
  }

  tri(a, b, c, color, glow = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(nx, ny, nz);
      this.col.push(color.r, color.g, color.b);
      this.anc.push(this.a[0], this.a[1], this.a[2]);
      this.anim.push(this.an[0], this.an[1]);
      this.glow.push(glow);
      this.per.push(this.p);
    }
  }

  quad(a, b, c, d, color, glow = 0) {
    this.tri(a, b, c, color, glow);
    this.tri(a, c, d, color, glow);
  }

  /** Axis box: centre (cx, cz), foot y0; faces outward. glow applies to the walls. */
  box(cx, y0, cz, w, h, d, color, { glow = 0, top = true, roof = null } = {}) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, y1 = y0 + h;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, glow);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, glow);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color, glow);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, glow);
    if (top) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], roof ?? color);
  }

  /** Gable roof, ridge along X, on top of a box footprint. */
  gable(cx, y0, cz, w, d, h, color, over = 0.6) {
    const x0 = cx - w / 2 - over, x1 = cx + w / 2 + over, z0 = cz - d / 2 - over, z1 = cz + d / 2 + over, y1 = y0 + h;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, cz], [x0, y1, cz], color);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, cz], [x1, y1, cz], color);
    this.tri([x1 - over, y0, z1 - over], [x1 - over, y0, z0 + over], [x1 - over, y1, cz], color);
    this.tri([x0 + over, y0, z0 + over], [x0 + over, y0, z1 - over], [x0 + over, y1, cz], color);
  }

  /** Tapered cylinder (r0 at the foot, r1 at the top). */
  frustum(cx, y0, cz, r0, r1, h, color, { n = 10, top = true, glow = 0, cap = null } = {}) {
    const y1 = y0 + h;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU;
      const p = (a, r, y) => [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r];
      this.quad(p(a0, r0, y0), p(a1, r0, y0), p(a1, r1, y1), p(a0, r1, y1), color, glow);
      if (top && r1 > 0) this.tri([cx, y1, cz], p(a0, r1, y1), p(a1, r1, y1), cap ?? color);
    }
  }

  cone(cx, y0, cz, r, h, color, n = 10) {
    this.frustum(cx, y0, cz, r, 0.001, h, color, { n, top: false });
  }

  /** A flat, camera-facing (+Z) panel: a small light, a sign. */
  panel(cx, cy, cz, w, h, color, glow = 0) {
    this.quad([cx - w / 2, cy - h / 2, cz], [cx + w / 2, cy - h / 2, cz], [cx + w / 2, cy + h / 2, cz], [cx - w / 2, cy + h / 2, cz], color, glow);
  }

  /** Flat silhouette facing +Z between x0 and x1: height fn(x), from `foot`. */
  ridge(fn, x0, x1, step, z, foot, color) {
    for (let x = x0; x < x1; x += step) {
      const xb = Math.min(x + step, x1);
      this.quad([x, foot, z], [xb, foot, z], [xb, fn(xb), z], [x, fn(x), z], color);
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aAnchor', new THREE.Float32BufferAttribute(this.anc, 3));
    g.setAttribute('aAnim', new THREE.Float32BufferAttribute(this.anim, 2));
    g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.glow, 1));
    g.setAttribute('aPeriod', new THREE.Float32BufferAttribute(this.per, 1));
    return g;
  }
}

// ------------------------------------------------------------ profiles

/** Smooth profile: sum of sines over x (metres), random phases. */
function waves(rng, terms) {
  const t = terms.map(([len, amp]) => [TAU / len, amp, rng.range(0, TAU)]);
  return (x) => t.reduce((s, [k, a, ph]) => s + a * Math.sin(k * x + ph), 0);
}

/** A mountain range: base + waves, optional snow caps above a snowline. */
function range(b, rng, { z, x0, x1, base, terms, color, snow = null, step = 60, period = 0, peaks = 0 }) {
  b.at(0, 0, z, { period });
  const w = waves(rng, terms);
  const pk = [];
  for (let i = 0; i < peaks; i++) pk.push([rng.range(x0, x1), rng.range(0.5, 1) * base * 0.9, rng.range(250, 700)]);
  const h = (x) => {
    let y = base + w(x);
    for (const [px, ph, pw] of pk) y += ph * Math.max(0, 1 - Math.abs(x - px) / pw);
    return Math.max(y, 8);
  };
  b.ridge(h, x0, x1, step, 0, -40, color);
  if (snow) {
    const white = pal('white');
    for (let x = x0; x < x1; x += step) {
      const xb = Math.min(x + step, x1);
      const ha = h(x), hb = h(xb);
      if (ha < snow && hb < snow) continue;
      const la = Math.max(snow + (ha - snow) * 0.45 + Math.sin(x * 0.05) * 18, ha - 140);
      const lb = Math.max(snow + (hb - snow) * 0.45 + Math.sin(xb * 0.05) * 18, hb - 140);
      b.quad([x, Math.min(la, ha), 3], [xb, Math.min(lb, hb), 3], [xb, hb, 3], [x, ha, 3], white);
    }
  }
  return h;
}

/** Rolling hills with round tree crowns (and a conifer now and then). */
function wooded(b, rng, { z, x0, x1, base, terms, ground, trees, crown = [14, 26], dens = 0.7, step = 30, period = 0, pine = 0.2 }) {
  b.at(0, 0, z, { period });
  const w = waves(rng, terms);
  const h = (x) => Math.max(base + w(x), 4);
  b.ridge(h, x0, x1, step, 0, -30, ground);
  const cols = trees.map((k) => (typeof k === 'string' ? pal(k) : k));
  for (let x = x0 + rng.range(0, 20); x < x1; x += crown[0] * rng.range(0.8, 1.4)) {
    if (rng.random() > dens) continue;
    const r = rng.range(crown[0], crown[1]) / 2;
    const y = h(x) - r * 0.3;
    const c = cols[rng.int(cols.length)];
    if (rng.random() < pine) b.tri([x - r * 0.7, y, 1], [x + r * 0.7, y, 1], [x, y + r * 2.6, 1], c);
    else {
      for (let k = 0; k < 7; k++) {
        const a0 = (k / 7) * Math.PI, a1 = ((k + 1) / 7) * Math.PI;
        b.tri([x, y, 1], [x + Math.cos(a0) * r, y + Math.sin(a0) * r * 1.1, 1], [x + Math.cos(a1) * r, y + Math.sin(a1) * r * 1.1, 1], c);
      }
    }
  }
  return h;
}

// ------------------------------------------------------------- features

const SIDINGS = ['siding.cream', 'siding.butter', 'siding.coral', 'siding.sky', 'siding.sage', 'siding.lavender', 'siding.mint', 'siding.barn', 'siding.mustard'];
const ROOFS = ['roof.charcoal', 'roof.slate', 'roof.terracotta', 'roof.brown', 'roof.moss'];

function house(b, rng, x, z, s = 1) {
  const w = rng.range(8, 13) * s, d = rng.range(7, 10) * s, h = rng.range(5, 9) * s;
  b.box(x, 0, z, w, h, d, pal(SIDINGS[rng.int(SIDINGS.length)]), { glow: 4, top: false });
  b.gable(x, h, z, w, d, rng.range(3, 6) * s, pal(ROOFS[rng.int(ROOFS.length)]));
}

function block(b, rng, x, z, s = 1, color = null) {
  const w = rng.range(14, 24) * s, d = rng.range(10, 16) * s, h = rng.range(12, 22) * s;
  const c = color ?? pal(rng.random() < 0.5 ? 'masonry.brick' : SIDINGS[rng.int(SIDINGS.length)]);
  b.box(x, 0, z, w, h, d, c, { glow: 4, roof: pal('roof.charcoal') });
  b.box(x, h, z, w + 1, 1.2 * s, d + 1, pal('masonry.chimney'));
}

function church(b, x, z, s = 1) {
  const white = pal('trim.white');
  const slate = pal('roof.slate');
  b.box(x, 0, z, 14 * s, 14 * s, 26 * s, white, { top: false, glow: 0.5 });
  b.gable(x, 14 * s, z, 14 * s, 26 * s, 8 * s, slate);
  b.box(x, 0, z + 14 * s, 8 * s, 32 * s, 8 * s, white);
  b.panel(x, 25 * s, z + 18.2 * s, 3 * s, 4 * s, pal('glass.lit'), 1);
  b.frustum(x, 32 * s, z + 14 * s, 5 * s, 0.01, 30 * s, slate, { n: 4, top: false });
  b.box(x, 62 * s, z + 14 * s, 0.5 * s, 5 * s, 0.5 * s, white);
  b.box(x, 64.5 * s, z + 14 * s, 3 * s, 0.5 * s, 0.5 * s, white);
}

function waterTower(b, x, z, s = 1, tank = 'siding.sky', lit = false) {
  const steel = pal('metal.steel');
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    b.quad([x + dx * 9 * s - 0.6 * s, 0, z + dz * 9 * s], [x + dx * 9 * s + 0.6 * s, 0, z + dz * 9 * s], [x + dx * 5 * s + 0.5 * s, 30 * s, z + dz * 5 * s], [x + dx * 5 * s - 0.5 * s, 30 * s, z + dz * 5 * s], steel);
    b.quad([x + dx * 9 * s, 0, z + dz * 9 * s + 0.6 * s], [x + dx * 9 * s, 0, z + dz * 9 * s - 0.6 * s], [x + dx * 5 * s, 30 * s, z + dz * 5 * s - 0.5 * s], [x + dx * 5 * s, 30 * s, z + dz * 5 * s + 0.5 * s], steel);
  }
  b.frustum(x, 14 * s, z, 7.6 * s, 7.6 * s, 0.8 * s, steel, { n: 12 });
  b.frustum(x, 28 * s, z, 5 * s, 9 * s, 3 * s, pal(tank), { n: 12, top: false });
  b.frustum(x, 31 * s, z, 9 * s, 9 * s, 9 * s, pal(tank), { n: 12, top: false, glow: lit ? 1 : 0 });
  b.cone(x, 40 * s, z, 9.8 * s, 6 * s, pal('roof.slate'), 12);
  b.frustum(x, 36 * s, z, 9.15 * s, 9.15 * s, 1.2 * s, pal('trim.white'), { n: 12, top: false });
  b.panel(x, 47 * s, z, 1.6 * s, 1.6 * s, pal('emit.led_red'), 2);
}

function mast(b, x, z, h, { beacons = 3, strobe = false } = {}) {
  const red = pal('hazard.red');
  const white = pal('trim.white');
  const seg = h / 6;
  for (let i = 0; i < 6; i++) {
    const r0 = 3.2 * (1 - i / 6) + 0.5, r1 = 3.2 * (1 - (i + 1) / 6) + 0.5;
    b.frustum(x, i * seg, z, r0, r1, seg, i % 2 ? white : red, { n: 3, top: false });
  }
  for (let k = 1; k <= beacons; k++) b.panel(x, (h * k) / beacons + 1, z + 1.2, 3.4, 3.4, pal('emit.led_red'), 2);
  if (strobe) b.panel(x, h + 3, z + 1.3, 3, 3, pal('white'), 3);
}

function smokestack(b, x, z, h, r = 5) {
  const brick = pal('masonry.brick');
  const dark = mix('masonry.brick', 'ink', 0.35);
  // a boiler house at the foot, the stack in brick courses (darker bands),
  // a white and a red band and a soot-dark crown, a caged ladder, a lamp
  b.box(x + r * 2.2, 0, z, r * 3.2, r * 2.4, r * 2.6, mix('masonry.brick', 'masonry.chimney', 0.4), { glow: 4, roof: pal('roof.charcoal') });
  b.frustum(x, 0, z, r * 1.3, r, h, brick, { n: 12 });
  for (let k = 1; k < 6; k++) {
    const t = k / 6;
    const rr = r * 1.3 + (r - r * 1.3) * t + 0.12;
    b.frustum(x, h * t * 0.84, z, rr, rr, h * 0.012, dark, { n: 12, top: false });
  }
  b.frustum(x, h * 0.86, z, r * 1.08, r * 1.08, h * 0.04, pal('trim.white'), { n: 12, top: false });
  b.frustum(x, h * 0.92, z, r * 1.06, r * 1.06, h * 0.04, pal('hazard.red'), { n: 12, top: false });
  b.frustum(x, h * 0.985, z, r * 1.1, r * 1.1, h * 0.03, pal('ink'), { n: 12, top: false });
  const steel = pal('metal.steel');
  for (const dx of [-0.5, 0.5]) b.box(x + dx, 2, z + r * 1.12, 0.22, h - 4, 0.22, steel);
  for (let y = 4; y < h - 4; y += 3) b.box(x, y, z + r * 1.2, 1.6, 0.14, 0.9, steel, { top: false });
  b.panel(x, h + 1.5, z + r, 3, 3, pal('emit.led_red'), 2);
  b.panel(x, h * 0.5, z + r * 1.25, 2.2, 2.2, pal('emit.led_red'), 2);
}

function silos(b, x, z, s = 1) {
  // a grain elevator: a row of weathered concrete bins with pour-joint bands
  // and rust streaks, a gallery along the top, the tall headhouse with its
  // windows, a caged ladder, the co-op's painted name board, a lamp on top
  const conc = pal('concrete.foundation');
  const band = mix('concrete.foundation', 'masonry.chimney', 0.45);
  const rust = mix('concrete.foundation', 'siding.barn', 0.35);
  for (let i = 0; i < 5; i++) {
    const cx = x - 20 * s + i * 9 * s;
    b.frustum(cx, 0, z, 4.6 * s, 4.6 * s, 34 * s, conc, { n: 12, cap: pal('concrete.curb') });
    for (let k = 1; k < 6; k++) b.frustum(cx, k * 5.8 * s, z, 4.72 * s, 4.72 * s, 0.5 * s, band, { n: 12, top: false });
    if (i % 2) b.box(cx + 1.2 * s, 6 * s, z + 4.62 * s, 0.9 * s, 26 * s, 0.1 * s, rust, { top: false });
  }
  const head = mix('concrete.foundation', 'masonry.chimney', 0.3);
  b.box(x + 26 * s, 0, z, 12 * s, 52 * s, 12 * s, head, { glow: 0.5 });
  for (let r = 0; r < 4; r++) for (const dx of [-3, 0, 3]) b.panel(x + 26 * s + dx * s, (24 + r * 7) * s, z + 6.1 * s, 1.4 * s, 2.2 * s, pal('glass.dark'), 0.5);
  b.gable(x + 26 * s, 52 * s, z, 12 * s, 12 * s, 4 * s, pal('roof.slate'), 0.3);
  b.box(x + 2 * s, 34 * s, z, 46 * s, 4 * s, 6 * s, head);
  for (let k = 0; k < 9; k++) b.panel(x - 19 * s + k * 5 * s, 36 * s, z + 3.1 * s, 2 * s, 1.4 * s, pal('glass.dark'), 0.5);
  b.panel(x + 26 * s, 44 * s, z + 6.2 * s, 9 * s, 3 * s, pal('siding.barn'));
  b.panel(x + 26 * s, 44 * s, z + 6.25 * s, 7 * s, 0.8 * s, pal('trim.cream'));
  const steel = pal('metal.steel');
  for (const dx of [-0.35, 0.35]) b.box(x + 20.6 * s + dx * s, 0, z + 6.3 * s, 0.15 * s, 50 * s, 0.15 * s, steel);
  for (let y = 2; y < 50; y += 2.4) b.box(x + 20.6 * s, y * s, z + 6.6 * s, 1.3 * s, 0.12 * s, 0.7 * s, steel, { top: false });
  // a loading shed and a truck scale at the foot
  b.box(x + 10 * s, 0, z + 9 * s, 14 * s, 5 * s, 6 * s, pal('metal.aluminium'), { roof: pal('roof.galvanised') });
  b.panel(x + 26 * s, 55.5 * s, z + 2, 1.6 * s, 1.6 * s, pal('emit.led_red'), 2);
}

function barn(b, x, z, s = 1) {
  b.box(x, 0, z, 16 * s, 9 * s, 24 * s, pal('siding.barn'), { top: false });
  b.gable(x, 9 * s, z, 16 * s, 24 * s, 7 * s, pal('roof.charcoal'), 0.8);
  b.panel(x, 4 * s, z + 12.1 * s, 6 * s, 7 * s, pal('trim.white'));
  b.frustum(x + 14 * s, 0, z - 4 * s, 4 * s, 4 * s, 22 * s, pal('metal.aluminium'), { n: 10, top: false });
  b.cone(x + 14 * s, 22 * s, z - 4 * s, 4.3 * s, 3.5 * s, pal('metal.aluminium'), 10);
}

function turbine(b, x, z, h, { period = 0, speed = 0.9, phase = 0, detail = false } = {}) {
  const white = pal('white');
  b.at(x, 0, z, { period });
  b.frustum(0, 0, 0, 2.2, 1.1, h, white, { n: 8 });
  b.box(0, h - 1.4, -1.5, 3, 3, 7, white);
  if (detail) {
    // the near one: a grey foot band, a door, the transformer box, a red
    // aviation light on the nacelle
    b.frustum(0, 0, 0, 2.25, 2.05, h * 0.06, pal('concrete.foundation'), { n: 8, top: false });
    b.panel(0, 1.4, 2.25, 1.1, 2.2, pal('metal.steel'));
    b.box(4.5, 0, 1, 2.4, 2.2, 1.8, pal('metal.aluminium'));
    b.box(0, 0, 0, 9, 0.4, 9, pal('concrete.foundation'), { top: true });
    b.panel(0, h + 0.4, -4.6, 1.2, 1.2, pal('emit.led_red'), 2);
    b.box(0, h - 1.6, -4.9, 3.1, 3.2, 0.4, pal('metal.aluminium'));
  }
  b.at(x, h, z + 2.2, { period, anim: [1, speed] });
  const L = h * 0.48;
  for (let k = 0; k < 3; k++) {
    const a = phase + (k / 3) * TAU;
    const ca = Math.cos(a), sa = Math.sin(a);
    const p = (r, w) => [ca * r - sa * w, sa * r + ca * w, 0];
    b.quad(p(1.2, -1.1), p(L, -0.4), p(L, 0.3), p(1.2, 1.4), white);
  }
  b.frustum(0, -1.2, 0, 1.4, 1.4, 2.4, white, { n: 6 });
}

function tower(b, rng, x, z, w, d, h, color) {
  b.box(x, 0, z, w, h, d, color, { glow: 4, roof: pal('roof.charcoal') });
  let y = h;
  // stepped crown or a slab top, maybe a spire
  if (rng.random() < 0.55) {
    const w2 = w * rng.range(0.55, 0.8), d2 = d * rng.range(0.55, 0.8), h2 = h * rng.range(0.08, 0.18);
    b.box(x, y, z, w2, h2, d2, color, { glow: 4, roof: pal('roof.charcoal') });
    y += h2;
  }
  if (rng.random() < 0.45) {
    b.box(x, y, z, 1.4, h * 0.2, 1.4, pal('metal.steel'));
    b.panel(x, y + h * 0.2 + 2, z + 1, 4, 4, pal('emit.led_red'), 2);
  } else b.box(x, y, z, w * 0.4, 4, d * 0.4, pal('masonry.chimney'));
}

function skyline(b, rng, { z, x0, x1, hmin, hmax, colors, period = 0, gap = 1 }) {
  let x = x0;
  while (x < x1) {
    const w = rng.range(36, 80);
    const t = 1 - Math.abs((x - (x0 + x1) / 2) / ((x1 - x0) / 2)); // taller toward the middle
    const h = rng.range(hmin, hmin + (hmax - hmin) * (0.35 + 0.65 * t));
    b.at(x + w / 2, 0, z + rng.range(-260, 260), { period });
    tower(b, rng, 0, 0, w, rng.range(30, 70), h, pal(colors[rng.int(colors.length)]));
    x += w * rng.range(0.55, 1.1) * gap;
  }
}

// A town, optionally on a hill (y > 0: a rounded hump in front, the houses on its crown) so it
// shows over the street's own roofs.
function town(b, rng, { x, z, period, n = 14, spread = 160, s = 1.6, blocks = 3, extras = [], y = 0, hill = null }) {
  if (y > 0) {
    b.at(x, 0, z + spread * 0.5, { period });
    const half = spread * 1.9;
    const c = hill ?? mix('grass.shade', 'foliage.hedge', 0.45);
    b.ridge((u) => y * Math.pow(Math.max(0, 1 - (u / half) ** 2), 0.6) + 2, -half, half, half / 12, 0, -40, c);
  }
  for (let i = 0; i < n; i++) {
    b.at(x + rng.range(-spread, spread), y, z + rng.range(-spread * 0.6, spread * 0.2), { period });
    if (i < blocks) block(b, rng, 0, 0, s);
    else house(b, rng, 0, 0, s);
  }
  for (const fn of extras) fn();
}

function pylons(b, { x, z0, every, count, period, h = 44 }) {
  const steel = pal('metal.aluminium');
  const wire = pal('ink');
  for (let i = 0; i < count; i++) {
    b.at(x, 0, z0 - i * every, { period });
    // lattice: two splayed legs each way, cross arms
    for (const s of [-1, 1]) {
      b.quad([s * 5, 0, 0], [s * 5 + s * 0.8, 0, 0], [s * 1.2 + s * 0.4, h, 0], [s * 1.2, h, 0], steel);
      b.quad([0, 0, s * 4], [0, 0, s * 4.8], [0, h, s * 1.4], [0, h, s * 0.9], steel);
    }
    for (const y of [h * 0.72, h * 0.9]) b.box(0, y, 0, 18, 0.9, 0.9, steel);
    b.cone(0, h, 0, 1.4, 5, steel, 4);
    // wires sag to the next pylon (same anchor, so they wrap together)
    for (const wx of [-8.5, 8.5]) {
      for (const y of [h * 0.72, h * 0.9]) {
        const n = 6;
        for (let k = 0; k < n; k++) {
          const t0 = k / n, t1 = (k + 1) / n;
          const s0 = 4 * t0 * (1 - t0) * 5, s1 = 4 * t1 * (1 - t1) * 5;
          b.quad([wx, y - 0.55 - s0, -t0 * every], [wx, y - 0.55 - s1, -t1 * every], [wx, y - 0.38 - s1, -t1 * every], [wx, y - 0.38 - s0, -t0 * every], wire);
        }
      }
    }
  }
}

function billboard(b, x, z, h, face, period) {
  b.at(x, 0, z, { period });
  const steel = pal('metal.steel');
  b.box(-5, 0, 0, 1, h, 1, steel);
  b.box(5, 0, 0, 1, h, 1, steel);
  b.box(0, h, 0.4, 24, 11, 1, pal('trim.white'));
  b.panel(0, h + 5.5, 1.0, 22, 9, pal(face));
  b.panel(-3, h + 6.5, 1.1, 11, 2.2, pal('trim.white'));
  b.panel(5, h + 3.2, 1.1, 7, 5, pal('paint.gig_orange'));
}

function ferris(b, x, z, r, period = 0) {
  const steel = pal('metal.aluminium');
  const hub = r + 10;
  b.at(x, 0, z, { period });
  for (const s of [-1, 1]) {
    b.quad([s * r * 0.55, 0, -3], [s * r * 0.55 + s * 2, 0, -3], [s * 1.2, hub, -3], [0, hub, -3], steel);
    b.quad([s * r * 0.55, 0, 3], [s * r * 0.55 + s * 2, 0, 3], [s * 1.2, hub, 3], [0, hub, 3], steel);
  }
  b.at(x, hub, z, { period, anim: [1, 0.12] });
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU;
    const p = (a, rr, zz = 0) => [Math.cos(a) * rr, Math.sin(a) * rr, zz];
    b.quad(p(a0, r - 0.8), p(a1, r - 0.8), p(a1, r + 0.8), p(a0, r + 0.8), steel); // rim
    b.quad(p(a0 - 0.012, 1), p(a0 + 0.012, 1), p(a0 + 0.004, r), p(a0 - 0.004, r), steel); // spoke
    const c = p(a0, r, 0.6);
    const cols = ['paint.player_pink', 'paint.player_cyan', 'hazard.yellow', 'paint.player_green'];
    b.panel(c[0], c[1], 0.8, 2.8, 2.8, pal(cols[i % 4]), 1); // a lit cabin
  }
}

function floater(b, rng, x, y, z, r, { period, bob = 4 }) {
  b.at(x, y, z, { period, anim: [2, bob] });
  const rock = mix('masonry.chimney', 'siding.lavender', 0.4);
  b.frustum(0, -r * 1.6, 0, 0.01, r, r * 1.6, rock, { n: 7, top: false });
  b.frustum(0, 0, 0, r, r * 0.95, 1.5, pal('grass.lawn'), { n: 7 });
  house(b, rng, -r * 0.25, r * 0.1, 0.9);
  b.at(x, y, z, { period, anim: [2, bob] });
  b.frustum(r * 0.45, 1.5, -r * 0.2, 0.6, 0.4, r * 0.5, pal('foliage.bark'), { n: 5 });
  b.cone(r * 0.45, 1.5 + r * 0.4, -r * 0.2, r * 0.35, r * 0.7, pal('foliage.lime'), 6);
}

// ------------------------------------------------------------ the towns

export const SKYLINES = {
  // L1 morning: a valley town. Blue hills, a wooded ridge, a town with a
  // steeple and water tower across the fields; a barn and silo, a water tower
  // and a radio mast pass close by; a hot-air balloon drifts over.
  valley(b, rng) {
    range(b, rng, { z: -7000, x0: -14000, x1: 14000, base: 420, terms: [[9000, 140], [4100, 90], [1700, 50], [700, 18]], color: mix('foliage.pine', 'roof.slate', 0.45), period: -1, step: 120 });
    wooded(b, rng, { z: -3200, x0: -6000, x1: 6000, base: 150, terms: [[3800, 60], [1500, 35], [600, 14]], ground: mix('grass.shade', 'foliage.hedge', 0.4), trees: ['foliage.hedge', 'foliage.oak', 'foliage.pine'], crown: [28, 46], dens: 0.75 });
    const P = 3600;
    town(b, rng, {
      x: -80, z: -1500, period: P, n: 16, spread: 70, y: 34, extras: [
        () => { b.at(-60, 30, -1490, { period: P }); church(b, 0, 0, 1.5); },
        () => { b.at(-140, 28, -1530, { period: P }); waterTower(b, 0, 0, 1.3); },
      ],
    });
    town(b, rng, { x: 130, z: -3100, period: P, n: 14, spread: 90, y: 70, extras: [() => { b.at(100, 66, -3080, { period: P }); church(b, 0, 0, 1.9); }] });
    const N = 2100;
    // (Z2: the roadside landmarks stand well beyond the tree-lines, |x| >= 125
    // m, so they read as landmarks across the fields, not slabs over a fence)
    b.at(132, 0, -420, { period: N }); barn(b, 0, 0, 1.5);
    b.at(-150, 0, -1150, { period: N }); waterTower(b, 0, 0, 1.6);
    b.at(170, 0, -1750, { period: N }); mast(b, 0, 0, 125, { beacons: 3 });
    // the balloon: envelope, basket
    b.at(60, 95, -1500, { period: N, anim: [2, 3] });
    b.frustum(0, 0, 0, 4, 11, 10, pal('cloth.red'), { n: 10, top: false });
    b.frustum(0, 10, 0, 11, 9, 8, pal('hazard.yellow'), { n: 10, top: false });
    b.frustum(0, 18, 0, 9, 0.01, 6, pal('cloth.red'), { n: 10, top: false });
    b.box(0, -6, 0, 3, 2.4, 3, pal('wood.natural'));
  },

  // L2 noon: big country. Snow-capped mountains, a pine ridge, a wind farm on
  // the right; a turbine, a fire lookout and a billboard pass by the road.
  mountains(b, rng) {
    range(b, rng, { z: -8000, x0: -16000, x1: 16000, base: 520, terms: [[7000, 200], [3100, 160], [1300, 90], [520, 36]], color: mix('roof.slate', 'siding.sky', 0.35), snow: 640, peaks: 7, period: -1, step: 90 });
    wooded(b, rng, { z: -3000, x0: -6000, x1: 6000, base: 160, terms: [[2600, 70], [1100, 40], [400, 14]], ground: mix('foliage.pine', 'grass.shade', 0.4), trees: ['foliage.pine', 'foliage.hedge'], crown: [24, 40], dens: 0.85, pine: 0.85 });
    for (let i = 0; i < 9; i++) turbine(b, -260 + i * 75 + rng.range(-20, 20), -1500 - ((i * 7) % 9) * 140, 110, { period: 4200, speed: 0.7 + rng.range(-0.1, 0.1), phase: rng.range(0, TAU) });
    const N = 1800;
    turbine(b, 150, -620, 96, { period: N, speed: 0.85, detail: true });
    b.at(-140, 0, -1260, { period: N });
    for (const s of [-1, 1]) b.quad([s * 7, 0, 0], [s * 7 + s, 0, 0], [s * 2.5, 44, 0], [s * 1.5, 44, 0], pal('wood.fence'));
    b.box(0, 44, 0, 10, 6, 10, pal('wood.natural'), { glow: 0.5 });
    b.gable(0, 50, 0, 10, 10, 3.5, pal('roof.terracotta'), 0.8);
    billboard(b, 128, -1580, 16, 'siding.sky', N);
  },

  // L3 sunset: downtown. A tower skyline silhouetted against the glow with
  // its windows coming on; a grain elevator, a billboard, a church and the
  // old water tower pass on the way in.
  downtown(b, rng) {
    range(b, rng, { z: -6500, x0: -14000, x1: 14000, base: 260, terms: [[6000, 90], [2400, 60], [900, 20]], color: mix('roof.slate', 'siding.lavender', 0.5), period: -1, step: 120 });
    skyline(b, rng, { z: -2700, x0: -820, x1: 640, hmin: 90, hmax: 330, colors: ['siding.sky', 'siding.cream', 'masonry.brick', 'metal.aluminium', 'siding.lavender', 'trim.navy'] });
    town(b, rng, { x: 150, z: -1500, period: 3400, n: 10, blocks: 6, s: 1.8, spread: 80, y: 26 });
    const N = 2000;
    b.at(-165, 0, -520, { period: N }); silos(b, 0, 0, 1.25);
    billboard(b, 126, -980, 15, 'paint.gig_orange', N);
    b.at(160, 0, -1480, { period: N }); church(b, 0, 0, 1.6);
    b.at(-145, 0, -1820, { period: N }); waterTower(b, 0, 0, 1.5, 'siding.coral');
  },

  // L4 rain: a mill town in the murk. A low wooded ridge, a works with
  // sawtooth sheds, smokestacks and a gas holder; power pylons march beside
  // the road, a stack and a water tower loom out of the rain.
  milltown(b, rng) {
    wooded(b, rng, { z: -5200, x0: -12000, x1: 12000, base: 220, terms: [[5000, 70], [1900, 40], [700, 16]], ground: mix('foliage.pine', 'roof.slate', 0.3), trees: ['foliage.pine', 'foliage.hedge'], crown: [36, 60], dens: 0.85, period: -1, step: 80 });
    const works = (x, z, period) => {
      for (let i = 0; i < 5; i++) {
        b.at(x + i * 46, 0, z, { period });
        b.box(0, 0, 0, 44, 16, 70, mix('masonry.brick', 'masonry.chimney', 0.5), { glow: 4, top: false });
        for (let k = 0; k < 5; k++) b.quad([-22, 16, 35 - k * 14], [22, 16, 35 - k * 14], [22, 25, 28 - k * 14], [-22, 25, 28 - k * 14], pal('roof.charcoal'));
      }
      b.at(x - 60, 0, z - 30, { period }); smokestack(b, 0, 0, 120, 7);
      b.at(x + 90, 0, z - 60, { period }); smokestack(b, 0, 0, 140, 8);
      b.at(x + 250, 0, z + 10, { period }); smokestack(b, 0, 0, 105, 6);
      b.at(x - 160, 0, z + 20, { period });
      b.frustum(0, 0, 0, 38, 38, 46, mix('metal.steel', 'siding.sage', 0.3), { n: 16 });
      for (let k = 1; k < 4; k++) b.frustum(0, k * 11.5, 0, 38.6, 38.6, 1, pal('metal.aluminium'), { n: 16, top: false });
    };
    works(-200, -1900, 0);
    works(120, -3600, 0);
    pylons(b, { x: 135, z0: -150, every: 260, count: 6, period: 1560 });
    const N = 1560;
    b.at(-170, 0, -700, { period: N }); smokestack(b, 0, 0, 104, 5.5);
    b.at(-140, 0, -1280, { period: N }); waterTower(b, 0, 0, 1.5, 'metal.aluminium');
  },

  // L5 night: city lights. A great lit skyline with beacons and strobes, a
  // ferris wheel turning at the fair, radio masts blinking beside the road.
  citynight(b, rng) {
    range(b, rng, { z: -6500, x0: -14000, x1: 14000, base: 320, terms: [[6000, 110], [2600, 70], [900, 24]], color: mix('trim.navy', 'roof.slate', 0.5), period: -1, step: 120 });
    skyline(b, rng, { z: -3100, x0: -1000, x1: 950, hmin: 110, hmax: 430, colors: ['trim.navy', 'metal.steel', 'masonry.brick', 'siding.sky', 'roof.slate', 'metal.aluminium'], gap: 0.85 });
    ferris(b, 120, -1500, 44);
    town(b, rng, { x: -120, z: -1800, period: 3600, n: 14, blocks: 4, s: 1.8, spread: 80, y: 30 });
    const N = 1900;
    b.at(-150, 0, -620, { period: N }); mast(b, 0, 0, 130, { beacons: 4, strobe: true });
    b.at(135, 0, -1120, { period: N }); waterTower(b, 0, 0, 1.5, 'siding.cream', true);
    b.at(165, 0, -1640, { period: N }); mast(b, 0, 0, 110, { beacons: 3 });
  },

  // L6 the mirror world: crystal spires on the horizon, islands floating over
  // a town that is not quite right, a mushroom water tower, a ring that turns.
  bizarro(b, rng) {
    b.at(0, 0, -7000, { period: -1 });
    for (let x = -14000; x < 14000; x += rng.range(260, 700)) {
      const h = rng.range(380, 1300), w = rng.range(120, 300);
      const c = mix('siding.teal', 'siding.lavender', rng.random());
      b.tri([x - w, -40, 0], [x + w, -40, 0], [x + rng.range(-w, w) * 0.5, h, 0], c);
    }
    wooded(b, rng, { z: -3100, x0: -6000, x1: 6000, base: 120, terms: [[2800, 50], [900, 20]], ground: mix('siding.teal', 'grass.shade', 0.5), trees: ['flower.pink', 'siding.lavender', 'foliage.lime'], crown: [30, 50], dens: 0.7, pine: 0.4 });
    for (let i = 0; i < 6; i++) floater(b, rng, -260 + i * 100 + rng.range(-30, 30), rng.range(120, 260), -2300 - rng.range(0, 900), rng.range(30, 55), { period: 0, bob: 12 });
    town(b, rng, { x: -110, z: -1600, period: 3400, n: 12, blocks: 3, s: 1.7, spread: 80, y: 30, hill: mix('siding.teal', 'grass.shade', 0.5) });
    const N = 2000;
    // the mushroom water tower
    b.at(132, 0, -700, { period: N, anim: [0, 0] });
    b.frustum(0, 0, 0, 3.5, 2.6, 30, pal('trim.cream'), { n: 10 });
    b.frustum(0, 28, 0, 6, 15, 6, pal('cloth.red'), { n: 12, top: false });
    b.frustum(0, 34, 0, 15, 0.01, 9, pal('cloth.red'), { n: 12, top: false });
    for (let k = 0; k < 5; k++) b.panel(Math.cos(k * 1.3) * 8, 37 + Math.sin(k * 2.1) * 1.5, 13.6 - Math.abs(Math.cos(k * 1.3)) * 4, 2.6, 2.6, pal('trim.white'));
    floater(b, rng, -110, 62, -1250, 18, { period: N, bob: 3 });
    // the ring
    b.at(120, 72, -1750, { period: N, anim: [1, 0.35] });
    for (let i = 0; i < 18; i++) {
      const a0 = (i / 18) * TAU, a1 = ((i + 1) / 18) * TAU;
      const p = (a, r) => [Math.cos(a) * r, Math.sin(a) * r, 0];
      b.quad(p(a0, 16), p(a1, 16), p(a1, 20), p(a0, 20), i % 2 ? pal('paint.player_pink') : pal('siding.teal'), i % 3 === 0 ? 1 : 0);
    }
  },
};

/** Which skyline a preset gets (presets name it; this is the fallback). */
export const SKYLINE_FOR = {
  golden_morning: 'valley',
  noon: 'mountains',
  sunset: 'downtown',
  overcast_rain: 'milltown',
  night: 'citynight',
  bizarro_dusk: 'bizarro',
};
