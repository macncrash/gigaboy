// The world beyond the houses, so the street does not end in haze.
//
//   ring    a cyclorama that travels with the camera (so it never gets closer —
//           it reads as kilometres away): a far blue ridge, nearer wooded hills
//           with tree-line silhouettes, and a small town straddling the end of
//           the street (water tower, church spire, rooftops, a few blocks and
//           a radio mast) whose windows light up at night. Radii 176-205 m keep
//           it inside the chase camera's 220 m far plane; it also hides the
//           edge of the ground and the street's stream-in.
//   strips  tree-lines behind the back yards on both sides (|x| 60-120 m),
//           world-fixed in Z and repeated every PERIOD metres, so they slide past
//           with true parallax against the ring.
//
// All flat, low-poly cut-outs, built procedurally once, two draw calls, one
// small shader: palette colour x preset light, darkened toward the sun,
// melted into the exact fog colour by depth and toward the ground, lamps on
// at night. Perspective (chase) cameras only — an orthographic iso view never
// looks at the horizon.
import * as THREE from 'three';
import { Rng } from '../../core/Rng.js';
import { paletteColor } from '../MaterialLibrary.js';

const PERIOD = 180; // strip repeat length along Z (m)
const AHEAD = 250; // strips cover at least this far ahead of the camera
const BEHIND = 60;

const VERT = /* glsl */ `
attribute float aHaze;
attribute float aGlow;
varying vec3 vColor;
varying vec3 vWorld;
varying float vHaze;
varying float vGlow;
varying float vY;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vColor = color;
  vHaze = aHaze;
  vGlow = aGlow;
  vY = position.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
uniform vec3 uTint, uSunDir, uFogOut, uFogSunOut, uLampOut, uBeaconOut;
uniform float uFogGlow, uEmit, uTime, uSat, uLow, uNear, uFar;
varying vec3 vColor;
varying vec3 vWorld;
varying float vHaze;
varying float vGlow;
varying float vY;
void main() {
  vec3 c = vColor;
  c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, uSat);
  c *= uTint;
  // a little darker at the foot, lighter on crowns and ridgelines
  c *= mix(0.78, 1.08, smoothstep(-2.0, 22.0, vY));
  vec3 rel = vWorld - cameraPosition;
  float dist = length(rel);
  vec3 v = rel / dist;
  // looking into a low sun, hills turn to silhouettes
  vec2 vh = normalize(v.xz + vec2(1e-5));
  vec2 sh = normalize(uSunDir.xz + vec2(1e-5));
  c *= 1.0 - 0.4 * uLow * pow(max(dot(vh, sh), 0.0), 2.0);
  float glow = min(vGlow, 1.0);
  c *= 1.0 - 0.5 * glow; // windows read as dark glass by day
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  float hz;
  if (vHaze >= 0.0) hz = vHaze;
  else {
    float f = clamp((dist - uNear) / (uFar - uNear), 0.0, 1.0);
    hz = f * f * (3.0 - 2.0 * f) * 0.85;
  }
  // the foot melts into the ground haze; tall ridgelines hold a little longer
  hz = mix(1.0, hz, smoothstep(-5.0, 5.0, vY));
  hz *= mix(1.0, 0.85, smoothstep(12.0, 34.0, vY));
  float s = max(dot(v, uSunDir), 0.0);
  vec3 fogc = mix(uFogOut, uFogSunOut, uFogGlow * (pow(s, 6.0) * 0.7 + pow(s, 32.0) * 0.3));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogc, hz);
  // lamps: windows glow, the mast beacon blinks
  float beacon = step(1.5, vGlow);
  float on = mix(glow, step(0.55, fract(uTime * 0.7)), beacon);
  vec3 lamp = mix(uLampOut, uBeaconOut, beacon);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, lamp, on * uEmit * (1.0 - hz * 0.55));
}`;

// ---- geometry building --------------------------------------------------

class Builder {
  constructor() {
    this.pos = []; this.col = []; this.haze = []; this.glow = [];
  }
  // triangle from three [x, y, z]
  tri(a, b, c, color, haze, glow = 0) {
    this.pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) { this.col.push(color.r, color.g, color.b); this.haze.push(haze); this.glow.push(glow); }
  }
  quad(a, b, c, d, color, haze, glow = 0) {
    this.tri(a, b, c, color, haze, glow);
    this.tri(a, c, d, color, haze, glow);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aHaze', new THREE.Float32BufferAttribute(this.haze, 1));
    g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.glow, 1));
    return g;
  }
}

const pal = (k) => paletteColor(k);
const mixc = (a, b, t) => a.clone().lerp(b, t);

// A flat "painting plane" on the ring: local (u, v) metres -> world, where u
// runs along the ring (tangent) and v is up.
// `d` pulls a piece toward the camera (m) so overlapping cut-outs never
// z-fight (depth resolution out there is ~2 cm).
function ringFrame(theta, r, d0 = 0, lift = 0) {
  const nx = Math.sin(theta), nz = -Math.cos(theta);
  const tx = Math.cos(theta), tz = Math.sin(theta);
  return (u, v, d = 0) => [nx * (r - d0 - d) + tx * u, v + lift, nz * (r - d0 - d) + tz * u];
}

// Smooth periodic profile around the ring: sum of integer-frequency sines.
function ridge(rng, terms) {
  const t = terms.map(([k, a]) => [k, a, rng.range(0, Math.PI * 2)]);
  return (theta) => t.reduce((s, [k, a, ph]) => s + a * Math.sin(k * theta + ph), 0);
}

// Heights along a run of length `len` sampled every `step` m: a base profile
// plus rounded tree crowns where `wooded(s)` says so. Periodic when `wrap`.
function canopy(rng, len, step, base, wooded, { w0 = 2.2, w1 = 4.2, h0 = 3, h1 = 7, wrap = false } = {}) {
  const n = Math.round(len / step);
  const h = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) h[i] = base(i * step);
  let s = rng.range(0, 3);
  while (s < len) {
    const w = rng.range(w0, w1);
    if (wooded(s)) {
      const top = rng.range(h0, h1) * (0.75 + 0.5 * Math.min(1, wooded(s)));
      const b = base(s);
      const pointy = rng.random() < 0.22; // a conifer among the round crowns
      for (let j = -Math.ceil(w / step); j <= Math.ceil(w / step); j++) {
        let i = Math.round(s / step) + j;
        if (wrap) i = ((i % n) + n) % n;
        if (i < 0 || i > n) continue;
        const x = (i * step - s) / w;
        const x2 = wrap ? ((((i * step - s) % len) + len * 1.5) % len - len / 2) / w : x;
        if (Math.abs(x2) >= 1) continue;
        const y = pointy ? b + top * 1.25 * (1 - Math.abs(x2)) : b + top * Math.sqrt(1 - x2 * x2) * (0.85 + 0.15 * (1 - x2 * x2));
        if (y > h[i]) h[i] = y;
      }
      if (wrap) h[n] = h[0];
    }
    s += w * rng.range(0.9, 1.5);
  }
  return h;
}

function buildRing() {
  const b = new Builder();
  const rng = new Rng(9177);
  const TAU = Math.PI * 2;
  const FOOT = -12;

  // Far ridge (r 205): soft blue-green mountains, mostly haze.
  {
    const r = 205, n = 240;
    const prof = ridge(rng, [[2, 5], [3, 4], [5, 3.2], [8, 2], [13, 1.2], [21, 0.6]]);
    const c = mixc(pal('foliage.pine'), pal('roof.slate'), 0.35);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU;
      const y0 = 21 + prof(a0), y1 = 21 + prof(a1);
      const p = (a, y) => [Math.sin(a) * r, y, -Math.cos(a) * r];
      b.quad(p(a0, FOOT), p(a1, FOOT), p(a1, y1), p(a0, y0), c, 0.62);
    }
  }

  // Wooded hills (r 190): rolling ground with a tree-line on top.
  {
    const r = 190, step = 1.6;
    const len = TAU * r;
    const prof = ridge(rng, [[3, 2.6], [4, 2], [7, 1.6], [11, 1], [17, 0.5]]);
    const base = (s) => 5.5 + prof(s / r);
    const woods = ridge(rng, [[5, 1], [9, 0.7], [14, 0.5]]);
    const wooded = (s) => {
      const t = woods(s / r);
      return t > -0.2 ? 0.4 + t * 0.4 : 0;
    };
    const h = canopy(rng, len, step, base, wooded, { w0: 2.5, w1: 5, h0: 3, h1: 6, wrap: true });
    const n = h.length - 1;
    const grass = mixc(pal('grass.shade'), pal('foliage.hedge'), 0.4);
    const tree = pal('foliage.hedge');
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU;
      const p = (a, y) => [Math.sin(a) * r, y, -Math.cos(a) * r];
      const b0 = base(i * step), b1 = base((i + 1) * step);
      b.quad(p(a0, FOOT), p(a1, FOOT), p(a1, b1), p(a0, b0), grass, 0.46);
      if (h[i] > b0 + 0.05 || h[i + 1] > b1 + 0.05)
        b.quad(p(a0, b0), p(a1, b1), p(a1, h[i + 1]), p(a0, h[i]), tree, 0.46);
    }
    // radio mast on the hill, off to the left, beacon on top
    const am = -0.62;
    const mast = ringFrame(am, r - 2);
    const mb = base((am * r + len) % len);
    const steel = pal('metal.aluminium');
    b.quad(mast(-0.6, mb), mast(0.6, mb), mast(0.15, mb + 34), mast(-0.15, mb + 34), steel, 0.5);
    b.quad(mast(-0.5, mb + 34), mast(0.5, mb + 34), mast(0.5, mb + 35.4), mast(-0.5, mb + 35.4), pal('emit.led_red'), 0.45, 2);
  }

  // Town (r 176) straddling the end of the street.
  {
    const r = 176;
    const HZ = 0.4;
    const sidings = ['siding.cream', 'siding.butter', 'siding.coral', 'siding.sky', 'siding.sage', 'siding.lavender', 'siding.mint'].map(pal);
    const roofs = ['roof.charcoal', 'roof.slate', 'roof.terracotta', 'roof.brown', 'roof.moss'].map(pal);
    const brick = pal('masonry.brick');
    const win = pal('emit.lamp');
    // the town climbs a low hill so it shows over the street's own roofs
    const lift = (u) => 5.5 + 0.045 * Math.abs(u) + 1.2 * Math.sin(u * 0.05);
    const at = (u, d = rng.range(0, 3)) => ringFrame(u / r, r, d, lift(u));
    {
      const grass = mixc(pal('grass.shade'), pal('foliage.hedge'), 0.25);
      const p = (u, y) => { const a = u / (r + 4); return [Math.sin(a) * (r + 4), y, -Math.cos(a) * (r + 4)]; };
      for (let x = -104; x < 100; x += 4) {
        const y0 = lift(x) - 0.5, y1 = lift(x + 4) - 0.5;
        const e0 = Math.max(0, Math.min(1, (104 - Math.abs(x)) / 16)), e1 = Math.max(0, Math.min(1, (104 - Math.abs(x + 4)) / 16));
        b.quad(p(x, -12), p(x + 4, -12), p(x + 4, -12 + (y1 + 12) * e1), p(x, -12 + (y0 + 12) * e0), grass, HZ + 0.04);
      }
    }

    const windows = (f, x0, x1, y0, y1, cols, rows, chance) => {
      const cw = (x1 - x0) / cols, rh = (y1 - y0) / rows;
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          if (rng.random() > chance) continue;
          const wx = x0 + cw * (i + 0.3), wy = y0 + rh * (j + 0.3);
          b.quad(f(wx, wy, 0.25), f(wx + cw * 0.4, wy, 0.25), f(wx + cw * 0.4, wy + rh * 0.45, 0.25), f(wx, wy + rh * 0.45, 0.25), win, HZ, 1);
        }
    };
    const house = (u, w, hgt, roofH, flat = false) => {
      const f = at(u);
      const body = sidings[rng.int(sidings.length)];
      b.quad(f(-w / 2, -6), f(w / 2, -6), f(w / 2, hgt), f(-w / 2, hgt), body, HZ);
      if (flat) b.quad(f(-w / 2 - 0.3, hgt), f(w / 2 + 0.3, hgt), f(w / 2 + 0.3, hgt + 0.8), f(-w / 2 - 0.3, hgt + 0.8), roofs[rng.int(2)], HZ);
      else b.tri(f(-w / 2 - 0.8, hgt), f(w / 2 + 0.8, hgt), f(0, hgt + roofH), roofs[rng.int(roofs.length)], HZ);
      windows(f, -w / 2 + 0.6, w / 2 - 0.6, 0.6, hgt - 0.6, Math.max(1, Math.round(w / 2.6)), Math.max(1, Math.round(hgt / 3)), 0.55);
    };
    const tree = (u, s) => {
      const f = at(u);
      const c = pal(rng.random() < 0.5 ? 'foliage.oak' : 'foliage.maple');
      const cy = 4 + s * 3.2;
      for (let k = 0; k < 8; k++) {
        const a0 = (k / 8) * TAU, a1 = ((k + 1) / 8) * TAU;
        b.tri(f(0, cy), f(Math.cos(a0) * 3.2 * s, cy + Math.sin(a0) * 3 * s), f(Math.cos(a1) * 3.2 * s, cy + Math.sin(a1) * 3 * s), c, HZ);
      }
      b.quad(f(-0.4, -4, -0.3), f(0.4, -4, -0.3), f(0.4, cy, -0.3), f(-0.4, cy, -0.3), pal('foliage.bark'), HZ);
    };

    // rooftops across the whole spread, a denser core near the street's end
    let u = -88;
    while (u < 80) {
      const core = Math.abs(u) > 14 && Math.abs(u) < 70;
      const w = rng.range(6, 11);
      if (rng.random() < 0.25) tree(u, rng.range(0.8, 1.3));
      else if (core && rng.random() < 0.45) house(u, w + 4, rng.range(9, 14), 0, true); // brick-and-cream blocks
      else house(u, w, rng.range(4, 7.5), rng.range(2.5, 4.5));
      u += w * rng.range(0.7, 1.05);
    }
    // church: nave, tower, spire
    {
      const f = at(26, 4);
      const white = pal('trim.white');
      b.quad(f(-5, -6), f(5, -6), f(5, 8), f(-5, 8), white, HZ - 0.02);
      b.tri(f(-5.6, 8), f(5.6, 8), f(0, 12.5), pal('roof.slate'), HZ - 0.02);
      const t = at(19.5, 4.6);
      b.quad(t(-2.4, -6), t(2.4, -6), t(2.4, 17), t(-2.4, 17), white, HZ - 0.03);
      b.quad(t(-1.1, 12.5, 0.25), t(1.1, 12.5, 0.25), t(1.1, 14.8, 0.25), t(-1.1, 14.8, 0.25), win, HZ - 0.03, 1);
      b.tri(t(-2.8, 17), t(2.8, 17), t(0, 31), pal('roof.slate'), HZ - 0.03);
      b.quad(t(-0.15, 31), t(0.15, 31), t(0.15, 33.4), t(-0.15, 33.4), white, HZ - 0.03);
      b.quad(t(-0.9, 32.2, 0.2), t(0.9, 32.2, 0.2), t(0.9, 32.6, 0.2), t(-0.9, 32.6, 0.2), white, HZ - 0.03);
    }
    // water tower on legs: four splayed legs, rounded tank, cone cap
    {
      const f = at(-30, 5);
      const legC = pal('metal.steel');
      const tankC = pal('siding.sky');
      for (const [x0, x1] of [[-6.5, -3.6], [-2.2, -1.2], [2.2, 1.2], [6.5, 3.6]])
        b.quad(f(x0 - 0.35, -4), f(x0 + 0.35, -4), f(x1 + 0.3, 21), f(x1 - 0.3, 21), legC, HZ);
      b.quad(f(-6, 9, 0.2), f(6, 9, 0.2), f(6, 9.5, 0.2), f(-6, 9.5, 0.2), legC, HZ); // cross brace
      const ty = 21, tr = 6;
      b.quad(f(-tr, ty + 1.8, 0.4), f(tr, ty + 1.8, 0.4), f(tr, ty + 7.5, 0.4), f(-tr, ty + 7.5, 0.4), tankC, HZ - 0.03);
      for (let k = 0; k < 6; k++) {
        const a0 = Math.PI + (k / 6) * Math.PI, a1 = Math.PI + ((k + 1) / 6) * Math.PI;
        b.tri(f(0, ty + 1.8, 0.4), f(Math.cos(a0) * tr, ty + 1.8 + Math.sin(a0) * 2.2, 0.4), f(Math.cos(a1) * tr, ty + 1.8 + Math.sin(a1) * 2.2, 0.4), tankC, HZ - 0.03);
      }
      b.tri(f(-tr - 0.5, ty + 7.5, 0.4), f(tr + 0.5, ty + 7.5, 0.4), f(0, ty + 11, 0.4), pal('roof.slate'), HZ - 0.03);
      b.quad(f(-tr - 0.3, ty + 5, 0.6), f(tr + 0.3, ty + 5, 0.6), f(tr + 0.3, ty + 5.5, 0.6), f(-tr - 0.3, ty + 5.5, 0.6), pal('trim.white'), HZ - 0.03);
    }
    // a little brick downtown block with a lit sign row
    {
      const f = at(-56, 3.5);
      b.quad(f(-9, -6), f(9, -6), f(9, 15), f(-9, 15), brick, HZ);
      b.quad(f(-9.4, 15, 0.1), f(9.4, 15, 0.1), f(9.4, 16, 0.1), f(-9.4, 16, 0.1), pal('masonry.chimney'), HZ);
      windows(f, -8, 8, 3, 14, 7, 4, 0.7);
    }
  }

  // Low far-off hills behind the camera close the ring (seen when turning).
  return b.geometry();
}

function buildStrips() {
  const b = new Builder();
  const rng = new Rng(4421);
  const rows = [
    // x, base height fn, crown sizes, colours, how wooded
    { x: 60, base: () => 0, w0: 2.6, w1: 4.6, h0: 4.5, h1: 8, c: ['foliage.oak', 'foliage.maple', 'foliage.lime'], dens: 0.62 },
    { x: 84, base: (s) => 1.5 + 1.5 * Math.sin((s / PERIOD) * Math.PI * 2 * 2 + 1), w0: 3, w1: 5.5, h0: 5, h1: 9, c: ['foliage.hedge', 'foliage.pine', 'foliage.maple'], dens: 0.9 },
    { x: 118, base: (s) => 4 + 3 * Math.sin((s / PERIOD) * Math.PI * 2 + 2) + 1.2 * Math.sin((s / PERIOD) * Math.PI * 6), w0: 3, w1: 5, h0: 3.5, h1: 6.5, c: ['foliage.pine', 'foliage.hedge'], dens: 0.75 },
  ];
  const step = 1.2;
  const copies = Math.ceil((AHEAD + BEHIND + PERIOD) / PERIOD);
  for (const row of rows) {
    for (const side of [-1, 1]) {
      // gaps between groves: a periodic mask
      const ph = rng.range(0, 6);
      const wooded = (s) => {
        const m = Math.sin((s / PERIOD) * Math.PI * 2 * 3 + ph) + 0.6 * Math.sin((s / PERIOD) * Math.PI * 2 * 7 + ph * 2);
        return m > 1 - row.dens * 2 ? 1 : 0;
      };
      const h = canopy(rng, PERIOD, step, row.base, wooded, { w0: row.w0, w1: row.w1, h0: row.h0, h1: row.h1, wrap: true });
      const n = h.length - 1;
      const cols = row.c.map(pal);
      const ground = mixc(pal('grass.shade'), pal('foliage.hedge'), 0.3);
      const x = side * row.x;
      for (let k = 0; k < copies; k++) {
        const z0 = BEHIND + PERIOD - k * PERIOD; // copy k covers [z0 - PERIOD, z0]
        for (let i = 0; i < n; i++) {
          const za = z0 - i * step, zb = z0 - (i + 1) * step;
          const ba = row.base(i * step), bb = row.base((i + 1) * step);
          b.quad([x, -3, za], [x, -3, zb], [x, bb, zb], [x, ba, za], ground, -1);
          if (h[i] > ba + 0.05 || h[i + 1] > bb + 0.05) {
            const c = cols[(i * 7 + k * 0 + Math.floor(i / 5)) % cols.length];
            b.quad([x, ba, za], [x, bb, zb], [x, h[i + 1], zb], [x, h[i], za], c, -1);
          }
        }
      }
    }
  }
  return b.geometry();
}

// ---- the system -----------------------------------------------------------

const _c = new THREE.Color();
const _h = new THREE.Color();
const toOut = (target, color) => target.copy(color).convertLinearToSRGB();

export class Backdrop {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = {
      uTint: { value: new THREE.Color(1, 1, 1) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uFogOut: { value: new THREE.Color() }, uFogSunOut: { value: new THREE.Color() },
      uLampOut: { value: new THREE.Color() }, uBeaconOut: { value: new THREE.Color() },
      uFogGlow: { value: 0 }, uEmit: { value: 0 }, uTime: { value: 0 }, uSat: { value: 1 }, uLow: { value: 0 },
      uNear: { value: 50 }, uFar: { value: 250 },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG,
      vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false,
    });
    this.ring = new THREE.Mesh(buildRing(), this.material);
    this.strips = new THREE.Mesh(buildStrips(), this.material);
    for (const m of [this.ring, this.strips]) {
      m.frustumCulled = false;
      m.matrixAutoUpdate = true;
      m.castShadow = m.receiveShadow = false;
    }
    this.ring.name = 'backdrop_ring';
    this.strips.name = 'backdrop_strips';
    this.group = new THREE.Group();
    this.group.name = 'backdrop';
    this.group.add(this.ring, this.strips);
    scene.add(this.group);
  }

  apply(p) {
    const u = this.uniforms;
    const sun = new THREE.Vector3(...p.sun.dir).normalize();
    u.uSunDir.value.copy(sun);
    // Approximate the scene's light on a distant vertical surface: sky fill
    // plus some sun, in the presets' calibration (see presets.js).
    const bd = p.backdrop ?? {};
    _c.set(p.hemi.sky).multiplyScalar((p.hemi.intensity / Math.PI) * 0.95);
    _h.set(p.sun.color).multiplyScalar((p.sun.intensity / Math.PI) * 0.3 * Math.max(0.25, Math.sqrt(1 - sun.y * sun.y)));
    u.uTint.value.copy(_c).add(_h).multiplyScalar(bd.light ?? 1);
    u.uSat.value = bd.sat ?? 1;
    u.uLow.value = THREE.MathUtils.clamp(1 - sun.y / 0.6, 0, 1) * (p.sun.disc > 0 ? 1 : 0);
    toOut(u.uFogOut.value, _c.set(p.fog.color));
    toOut(u.uFogSunOut.value, _c.set(p.fog.sunColor ?? p.sun.color));
    u.uFogGlow.value = p.fog.glow ?? 0.4;
    toOut(u.uLampOut.value, paletteColor('emit.lamp'));
    toOut(u.uBeaconOut.value, paletteColor('emit.led_red'));
    u.uEmit.value = p.emit ?? 0;
    u.uNear.value = p.fog.near;
    u.uFar.value = p.fog.far;
    // a different skyline per mood: the ring turns a little (the town stays
    // around the street's end); the mirror world gets it mirrored
    this.ring.rotation.y = bd.turn ?? 0;
    this.ring.scale.x = bd.mirror ? -1 : 1;
    this.strips.scale.x = bd.mirror ? -1 : 1;
  }

  update(dt, camera) {
    this.uniforms.uTime.value += dt;
    const persp = !!camera?.isPerspectiveCamera;
    this.group.visible = persp;
    if (!persp) return;
    const cp = camera.position;
    this.ring.position.set(cp.x, 0, cp.z);
    const w = ((cp.z % PERIOD) + PERIOD) % PERIOD;
    this.strips.position.set(0, 0, cp.z - w);
  }

  dispose() {
    this.scene.remove(this.group);
    this.ring.geometry.dispose();
    this.strips.geometry.dispose();
    this.material.dispose();
  }
}
