// Pooled, instanced particle system: every particle of every effect lives in
// one of two instanced meshes (2 draw calls in total) — `soft` (alpha-blended:
// dust, smoke, confetti, coins, shards, debris, splats) and `glow` (additive:
// sparks, sparkles, wind streaks, shockwave rings). Sprites come from one
// runtime-generated atlas; no image assets, no per-frame allocation.
//
//   const fx = new Particles(root, { max: 900, quality: 1 })
//   fx.emit('dust', at, 8, { color, dir, speed, size, floor })
//   fx.update(dt)        fx.reset()        fx.dispose()
//   fx.setQuality(q)     emission multiplier follows the quality tier (the
//                        pools are sized once, for the tier at construction
//                        or 1, whichever is larger — so stepping up works too)
//
// Each particle is a camera-facing billboard (mode 0), a flat decal lying on
// the ground (mode 1) or a billboard stretched along its velocity (mode 2).
// Game-agnostic: effect types are plain data (TYPES below; define(name, def)
// adds more). Randomness is a private seeded PRNG so screenshots repeat.
import * as THREE from 'three';
import { Rng } from '../core/Rng.js';

// Atlas cells (4×4, 64 px each).
const CELL = { puff: 0, disc: 1, star: 2, square: 3, shard: 4, ring: 5, streak: 6, blob: 7, spark: 8, chunk: 9, coin: 10, drop: 11 };
const ATLAS = 4;

/**
 * Effect definition:
 *   layer 'soft'|'glow', cell (CELL key), mode 0 billboard | 1 ground | 2 stretched
 *   life [a,b] s, speed [a,b] m/s, up (0..1: 0 = flat radial, 1 = straight up), cone (0..1 spread around dir)
 *   gravity m/s², drag 1/s, rise m/s (buoyancy), size [start, end] m, jitter (size ±), spin rad/s
 *   alpha peak, fadeIn (fraction of life), colors [hex], bounce (0..1), stretch (s, mode 2 length = speed·stretch)
 *   flip (coins: x-scale follows |cos| of the spin)
 */
const TYPES = {
  dust: { layer: 'soft', cell: 'puff', life: [0.6, 1.1], speed: [0.8, 2.2], up: 0.25, rise: 0.7, drag: 3, size: [0.35, 1.25], jitter: 0.3, alpha: 0.55, fadeIn: 0.08, colors: [0xcfc6b4, 0xbdb3a0] },
  smoke: { layer: 'soft', cell: 'puff', life: [0.8, 1.3], speed: [0.3, 0.9], up: 0.5, rise: 0.5, drag: 2, size: [0.2, 1.0], jitter: 0.25, alpha: 0.38, fadeIn: 0.1, colors: [0xe8e6e2, 0xd6d3cf] },
  trail: { layer: 'soft', cell: 'puff', life: [0.35, 0.6], speed: [0.2, 0.6], up: 0.3, rise: 0.3, drag: 3, size: [0.12, 0.42], jitter: 0.2, alpha: 0.32, fadeIn: 0.1, colors: [0xd8cfbd] },
  confetti: { layer: 'soft', cell: 'square', life: [1.4, 2.2], speed: [6, 11], up: 0.85, cone: 0.6, gravity: 8, drag: 1.4, size: [0.34, 0.28], jitter: 0.3, spin: 9, alpha: 1, flip: true, colors: [0xff5fa2, 0xffd23f, 0x2ec4f1, 0x39e05a, 0xff8a3d, 0xa77bff], floorFade: true },
  coin: { layer: 'soft', cell: 'coin', life: [1.1, 1.5], speed: [5, 8], up: 0.9, cone: 0.5, gravity: 12, drag: 0.6, size: [0.5, 0.45], jitter: 0.15, spin: 12, alpha: 1, flip: true, bounce: 0.45, colors: [0xffc93a], bright: 1.25 },
  sparkle: { layer: 'glow', cell: 'star', life: [0.4, 0.8], speed: [0.8, 2.6], up: 0.5, drag: 2.5, rise: 0.6, size: [0.55, 0.0], jitter: 0.4, spin: 3, alpha: 1, fadeIn: 0.15, colors: [0xfff3b0] },
  aura: { layer: 'glow', cell: 'star', life: [0.35, 0.6], speed: [0.2, 0.6], up: 0.6, drag: 0, rise: 0.4, size: [0.5, 0.0], jitter: 0.4, spin: 3, alpha: 1, fadeIn: 0.2, colors: [0xfff3b0] },
  spark: { layer: 'glow', cell: 'spark', mode: 2, life: [0.3, 0.6], speed: [5, 11], up: 0.6, cone: 1, gravity: 14, drag: 1.2, size: [0.16, 0.08], stretch: 0.06, alpha: 1, bounce: 0.35, colors: [0xffd25a, 0xff9a3a] },
  debris: { layer: 'soft', cell: 'chunk', life: [0.9, 1.4], speed: [3, 7], up: 0.75, cone: 0.9, gravity: 14, drag: 0.8, size: [0.26, 0.22], jitter: 0.4, spin: 10, alpha: 1, bounce: 0.3, colors: [0x5b5560, 0x8a8790, 0x3c3640] },
  shard: { layer: 'soft', cell: 'shard', life: [0.9, 1.4], speed: [3, 7], up: 0.6, cone: 0.9, gravity: 12, drag: 0.7, size: [0.28, 0.22], jitter: 0.45, spin: 14, alpha: 0.95, bounce: 0.25, colors: [0xcfeefa, 0xffffff, 0x9fd8f0], bright: 1.3 },
  glint: { layer: 'glow', cell: 'star', life: [0.25, 0.5], speed: [1.5, 4], up: 0.5, cone: 1, drag: 3, size: [0.6, 0.0], jitter: 0.4, alpha: 1, colors: [0xe8fbff] },
  splat: { layer: 'soft', cell: 'blob', mode: 1, life: [1.8, 2.2], speed: [0, 0], size: [0.3, 1.5], grow: 0.1, jitter: 0.25, spin: 0, alpha: 0.95, colors: [0xd8452f] },
  bits: { layer: 'soft', cell: 'drop', life: [0.6, 1.0], speed: [2.5, 5], up: 0.65, cone: 1, gravity: 13, drag: 1, size: [0.22, 0.15], jitter: 0.4, spin: 6, alpha: 1, colors: [0xd8452f, 0xf2c14e] },
  ring: { layer: 'glow', cell: 'ring', mode: 1, life: [0.55, 0.55], speed: [0, 0], size: [0.6, 9], grow: 1, alpha: 0.9, colors: [0xffd23f] },
  pulse: { layer: 'glow', cell: 'ring', life: [0.4, 0.4], speed: [0, 0], size: [0.3, 2.6], grow: 1, alpha: 0.9, colors: [0xffffff] },
  streak: { layer: 'glow', cell: 'streak', mode: 2, life: [0.28, 0.45], speed: [16, 24], up: 0, cone: 0, size: [0.035, 0.035], stretch: 0.1, alpha: 0.42, fadeIn: 0.25, colors: [0xffffff] },
  grit: { layer: 'soft', cell: 'chunk', life: [0.35, 0.6], speed: [2, 4], up: 0.6, cone: 0.5, gravity: 14, drag: 1, size: [0.09, 0.07], jitter: 0.4, spin: 12, alpha: 1, bounce: 0.3, colors: [0x9c8a5a, 0x6f7a3a, 0x8a8790] },
  flash: { layer: 'glow', cell: 'puff', life: [0.22, 0.22], speed: [0, 0], size: [1.5, 4], alpha: 0.85, colors: [0xfff1c4] },
};

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec3 iAxis;
attribute vec3 iSize;   // x = width, y = length, z = rotation
attribute vec4 iColor;
attribute vec2 iCell;   // x = atlas cell, y = mode
varying vec2 vUv;
varying vec4 vColor;
#include <fog_pars_vertex>
void main() {
  vec2 c = position.xy;
  float cs = cos(iSize.z), sn = sin(iSize.z);
  vec2 r = vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs) * iSize.xy;
  vec4 mvPosition;
  if (iCell.y < 0.5) {
    mvPosition = modelViewMatrix * vec4(iPos, 1.0);
    mvPosition.xy += r;
  } else if (iCell.y < 1.5) {
    mvPosition = modelViewMatrix * vec4(iPos + vec3(r.x, 0.0, r.y), 1.0);
  } else {
    vec4 centre = modelViewMatrix * vec4(iPos, 1.0);
    vec3 ax = (modelViewMatrix * vec4(iAxis, 0.0)).xyz;
    ax = length(ax) > 1e-5 ? normalize(ax) : vec3(0.0, 1.0, 0.0);
    vec3 view = projectionMatrix[3][3] > 0.5 ? vec3(0.0, 0.0, 1.0) : normalize(-centre.xyz);
    vec3 side = cross(ax, view);
    side = length(side) > 1e-5 ? normalize(side) : vec3(1.0, 0.0, 0.0);
    mvPosition = vec4(centre.xyz + ax * c.y * iSize.y + side * c.x * iSize.x, 1.0);
  }
  gl_Position = projectionMatrix * mvPosition;
  float col = mod(iCell.x, ${ATLAS}.0);
  float row = floor(iCell.x / ${ATLAS}.0);
  vUv = (vec2(col, ${ATLAS - 1}.0 - row) + uv) / ${ATLAS}.0;
  vColor = iColor;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uLight;
varying vec2 vUv;
varying vec4 vColor;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(uMap, vUv);
  float a = vColor.a * t.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor.rgb * t.rgb * uLight, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// One 256² atlas of white sprites (colour comes from the instance).
function makeAtlas() {
  const S = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S * ATLAS;
  const g = cv.getContext('2d');
  const at = (cell, fn) => {
    g.save();
    g.translate((cell % ATLAS) * S + S / 2, Math.floor(cell / ATLAS) * S + S / 2);
    g.fillStyle = '#fff';
    g.strokeStyle = '#fff';
    fn(g, S / 2);
    g.restore();
  };
  const radial = (r, stops) => {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
    for (const [o, a] of stops) gr.addColorStop(o, `rgba(255,255,255,${a})`);
    return gr;
  };
  at(CELL.puff, (g, r) => {
    // Lumpy cloud: a few overlapping soft discs.
    for (const [x, y, s] of [[0, 0, 1], [-0.3, 0.12, 0.62], [0.32, 0.1, 0.58], [0.05, -0.28, 0.55]]) {
      g.save();
      g.translate(x * r * 0.6, y * r * 0.6);
      g.fillStyle = radial(r * 0.62 * s + 6, [[0, 0.9], [0.55, 0.55], [1, 0]]);
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  });
  at(CELL.disc, (g, r) => {
    g.beginPath();
    g.arc(0, 0, r * 0.86, 0, Math.PI * 2);
    g.fill();
  });
  at(CELL.coin, (g, r) => {
    g.beginPath();
    g.arc(0, 0, r * 0.88, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.lineWidth = r * 0.1;
    g.beginPath();
    g.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    g.stroke();
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.font = `900 ${r * 0.9}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.globalCompositeOperation = 'destination-out';
    g.fillText('$', 0, r * 0.04);
  });
  at(CELL.star, (g, r) => {
    g.fillStyle = radial(r, [[0, 1], [0.18, 0.9], [0.4, 0.25], [1, 0]]);
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rr = i % 2 ? r * 0.16 : r;
      g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.fill();
    g.fillStyle = radial(r * 0.45, [[0, 1], [1, 0]]);
    g.beginPath();
    g.arc(0, 0, r * 0.45, 0, Math.PI * 2);
    g.fill();
  });
  at(CELL.square, (g, r) => g.fillRect(-r * 0.8, -r * 0.55, r * 1.6, r * 1.1));
  at(CELL.shard, (g, r) => {
    g.beginPath();
    g.moveTo(-r * 0.7, r * 0.8);
    g.lineTo(r * 0.1, -r * 0.9);
    g.lineTo(r * 0.75, r * 0.45);
    g.closePath();
    g.globalAlpha = 0.8;
    g.fill();
    g.globalAlpha = 1;
    g.lineWidth = 3;
    g.stroke();
  });
  at(CELL.ring, (g, r) => {
    g.fillStyle = radial(r, [[0, 0], [0.62, 0], [0.8, 1], [0.9, 0.7], [1, 0]]);
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
  });
  at(CELL.streak, (g, r) => {
    const gr = g.createLinearGradient(0, -r, 0, r);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.7, 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(-r * 0.35, -r, r * 0.7, r * 2);
  });
  at(CELL.blob, (g, r) => {
    g.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const rr = r * (0.62 + 0.14 * Math.sin(a * 5 + 1) + 0.08 * Math.sin(a * 3));
      g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.fill();
    for (const [x, y, s] of [[0.8, 0.15, 0.12], [-0.6, 0.62, 0.09], [0.3, -0.82, 0.08], [-0.85, -0.35, 0.07]]) {
      g.beginPath();
      g.arc(x * r, y * r, s * r, 0, Math.PI * 2);
      g.fill();
    }
  });
  at(CELL.spark, (g, r) => {
    g.fillStyle = radial(r, [[0, 1], [0.35, 0.85], [1, 0]]);
    g.fillRect(-r, -r, r * 2, r * 2);
  });
  at(CELL.chunk, (g, r) => {
    g.beginPath();
    g.moveTo(-r * 0.7, -r * 0.4);
    g.lineTo(-r * 0.1, -r * 0.8);
    g.lineTo(r * 0.75, -r * 0.3);
    g.lineTo(r * 0.55, r * 0.65);
    g.lineTo(-r * 0.5, r * 0.7);
    g.closePath();
    g.fill();
  });
  at(CELL.drop, (g, r) => {
    g.beginPath();
    g.arc(0, r * 0.15, r * 0.6, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(-r * 0.45, -r * 0.1);
    g.lineTo(0, -r * 0.9);
    g.lineTo(r * 0.45, -r * 0.1);
    g.fill();
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

class Layer {
  constructor(cap, map, additive) {
    this.cap = cap;
    this.n = 0;
    // Simulation state (struct of arrays).
    this.pos = new Float32Array(cap * 3);
    this.vel = new Float32Array(cap * 3);
    this.age = new Float32Array(cap);
    this.life = new Float32Array(cap);
    this.size0 = new Float32Array(cap);
    this.size1 = new Float32Array(cap);
    this.rot = new Float32Array(cap);
    this.spin = new Float32Array(cap);
    this.floor = new Float32Array(cap);
    this.rgb = new Float32Array(cap * 3);
    this.type = new Uint8Array(cap);
    // GPU attributes.
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute('position', base.getAttribute('position'));
    geo.setAttribute('uv', base.getAttribute('uv'));
    const attr = (name, size) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      return a;
    };
    this.aPos = attr('iPos', 3);
    this.aAxis = attr('iAxis', 3);
    this.aSize = attr('iSize', 3);
    this.aColor = attr('iColor', 4);
    this.aCell = attr('iCell', 2);
    geo.instanceCount = 0;
    this._v3 = [this.pos, this.vel, this.rgb];
    this._v1 = [this.age, this.life, this.size0, this.size1, this.rot, this.spin, this.floor, this.type];
    this.attrs = [[this.aPos, 3], [this.aAxis, 3], [this.aSize, 3], [this.aColor, 4], [this.aCell, 2]];
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMap: { value: null }, uLight: { value: 1 } }]),
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      fog: !additive,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.material.uniforms.uMap.value = map;
    this.geometry = geo;
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 11 : 10;
    this.mesh.name = additive ? 'particles_glow' : 'particles_soft';
    base.dispose(); // its attributes live on in `geo`; only the base wrapper goes
  }

  // Index for a new particle: append, or overwrite the oldest when full.
  alloc() {
    if (this.n < this.cap) return this.n++;
    let oldest = 0;
    let best = -1;
    for (let i = 0; i < this.n; i++) {
      const k = this.age[i] / this.life[i];
      if (k > best) {
        best = k;
        oldest = i;
      }
    }
    return oldest;
  }

  kill(i) {
    const j = --this.n;
    if (i === j) return;
    // Move the last particle into slot i.
    const v3 = this._v3;
    for (let a = 0; a < v3.length; a++) {
      const arr = v3[a];
      arr[i * 3] = arr[j * 3];
      arr[i * 3 + 1] = arr[j * 3 + 1];
      arr[i * 3 + 2] = arr[j * 3 + 2];
    }
    const v1 = this._v1;
    for (let a = 0; a < v1.length; a++) v1[a][i] = v1[a][j];
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }
}

export class Particles {
  constructor(root, { max = 900, quality = 1 } = {}) {
    this.root = root;
    this.quality = Math.max(0.1, quality);
    const cap = Math.max(48, Math.floor(max * Math.min(1, Math.max(0.6, this.quality))));
    this.rng = new Rng(0x9e3779b1);
    this.types = [];
    this.byName = new Map();
    for (const [name, def] of Object.entries(TYPES)) this.define(name, def);
    this.atlas = makeAtlas();
    this.layers = { soft: new Layer(cap, this.atlas, false), glow: new Layer(Math.floor(cap * 0.7), this.atlas, true) };
    for (const l of Object.values(this.layers)) root.add(l.mesh);
    this.light = 1;
    this._c = new THREE.Color();
    this._lightProbe = 0;
  }

  /** Emission multiplier (the quality tier's `particles`), e.g. after a runtime step-down. */
  setQuality(q) {
    if (typeof q === 'number' && q > 0) this.quality = Math.max(0.1, q);
  }

  /** Register (or replace) an effect type. */
  define(name, def) {
    const d = {
      layer: 'soft',
      mode: 0,
      life: [0.5, 1],
      speed: [1, 2],
      up: 0.5,
      cone: 1,
      gravity: 0,
      drag: 0,
      rise: 0,
      size: [0.2, 0.2],
      jitter: 0,
      spin: 0,
      alpha: 1,
      fadeIn: 0.05,
      bounce: 0,
      stretch: 0,
      grow: 0,
      bright: 1,
      ...def,
    };
    d.cellIndex = typeof d.cell === 'number' ? d.cell : (CELL[d.cell] ?? 0);
    d.palette = (d.colors || [0xffffff]).map((c) => new THREE.Color(c));
    d.index = this.byName.has(name) ? this.byName.get(name).index : this.types.length;
    d.name = name;
    this.types[d.index] = d;
    this.byName.set(name, d);
    return d;
  }

  /** Recolour a type (e.g. from the game's palette). colors: THREE.Color | hex | css. */
  setColors(type, colors) {
    const d = this.byName.get(type);
    if (d && colors?.length) d.palette = colors.map((c) => (c?.isColor ? c.clone() : new THREE.Color(c)));
  }

  has(type) {
    return this.byName.has(type);
  }

  /**
   * Spawn `count` particles of `type` at `at` (Vector3-like).
   * opts: color (THREE.Color | hex) overrides the type palette; dir (Vector3, unit) aims the
   * burst; speed / size / life multiply; spread (m) jitters the start position; floor (y)
   * for bouncing (default: at.y); vel (Vector3) is added to every particle.
   */
  emit(type, at, count = 6, opts = null) {
    const d = this.byName.get(type);
    if (!d || !at) return;
    const n = Math.max(1, Math.round(count * this.quality));
    const L = this.layers[d.layer];
    const rng = this.rng;
    const o = opts || EMPTY;
    const spMul = o.speed ?? 1;
    const szMul = o.size ?? 1;
    const lfMul = o.life ?? 1;
    const spread = o.spread ?? 0;
    const floor = o.floor ?? Math.max(0, at.y - 0.02);
    let col = null;
    if (o.color != null) col = o.color.isColor ? o.color : this._c.set(o.color);
    const dir = o.dir;
    for (let k = 0; k < n; k++) {
      const i = L.alloc();
      const i3 = i * 3;
      L.pos[i3] = at.x + (rng.random() - 0.5) * 2 * spread;
      L.pos[i3 + 1] = Math.max(floor, at.y + (rng.random() - 0.5) * spread);
      L.pos[i3 + 2] = at.z + (rng.random() - 0.5) * 2 * spread;
      // Direction: around `dir` (cone) or a radial burst tilted up by `up`.
      const sp = (d.speed[0] + (d.speed[1] - d.speed[0]) * rng.random()) * spMul;
      let vx;
      let vy;
      let vz;
      const a = rng.random() * Math.PI * 2;
      if (dir) {
        const c = d.cone * (o.cone ?? 1);
        vx = dir.x + (rng.random() - 0.5) * 2 * c;
        vy = dir.y + (rng.random() - 0.5) * 2 * c;
        vz = dir.z + (rng.random() - 0.5) * 2 * c;
      } else {
        const up = d.up + (rng.random() - 0.5) * 0.4 * (d.cone ?? 1);
        const h = Math.sqrt(Math.max(0, 1 - up * up));
        vx = Math.cos(a) * h;
        vy = up;
        vz = Math.sin(a) * h;
      }
      const len = Math.hypot(vx, vy, vz) || 1;
      L.vel[i3] = (vx / len) * sp + (o.vel?.x || 0);
      L.vel[i3 + 1] = (vy / len) * sp + (o.vel?.y || 0);
      L.vel[i3 + 2] = (vz / len) * sp + (o.vel?.z || 0);
      L.age[i] = 0;
      L.life[i] = (d.life[0] + (d.life[1] - d.life[0]) * rng.random()) * lfMul;
      const j = 1 + (rng.random() - 0.5) * 2 * d.jitter;
      L.size0[i] = d.size[0] * j * szMul;
      L.size1[i] = d.size[1] * j * szMul;
      L.rot[i] = rng.random() * Math.PI * 2;
      L.spin[i] = (rng.random() - 0.5) * 2 * d.spin;
      L.floor[i] = floor;
      const c = col || d.palette[Math.floor(rng.random() * d.palette.length)];
      L.rgb[i3] = c.r * d.bright;
      L.rgb[i3 + 1] = c.g * d.bright;
      L.rgb[i3 + 2] = c.b * d.bright;
      L.type[i] = d.index;
    }
  }

  /** Live particle count (both layers). */
  get count() {
    return this.layers.soft.n + this.layers.glow.n;
  }

  update(dt) {
    // Unlit sprites follow the scene's brightness: the fog colour is a good
    // proxy for how much light the mood has (bright by day, dim at night).
    if (--this._lightProbe <= 0) {
      this._lightProbe = 30;
      const fog = this.root.parent?.fog?.color;
      if (fog) {
        const lum = 0.2126 * fog.r + 0.7152 * fog.g + 0.0722 * fog.b;
        this.light = Math.min(1, Math.max(0.3, 0.3 + lum * 1.6));
      }
    }
    this.layers.soft.material.uniforms.uLight.value = this.light;
    for (const L of Object.values(this.layers)) this._step(L, dt);
  }

  _step(L, dt) {
    const types = this.types;
    for (let i = L.n - 1; i >= 0; i--) {
      L.age[i] += dt;
      if (L.age[i] >= L.life[i]) L.kill(i);
    }
    const pa = L.aPos.array;
    const ax = L.aAxis.array;
    const sz = L.aSize.array;
    const ca = L.aColor.array;
    const ce = L.aCell.array;
    for (let i = 0; i < L.n; i++) {
      const d = types[L.type[i]];
      const i3 = i * 3;
      const k = L.age[i] / L.life[i];
      // Motion.
      const drag = Math.exp(-d.drag * dt);
      let vx = L.vel[i3] * drag;
      let vy = L.vel[i3 + 1] * drag + (d.rise - d.gravity) * dt;
      let vz = L.vel[i3 + 2] * drag;
      let x = L.pos[i3] + vx * dt;
      let y = L.pos[i3 + 1] + vy * dt;
      let z = L.pos[i3 + 2] + vz * dt;
      if (y < L.floor[i] && d.mode !== 1) {
        y = L.floor[i];
        if (d.bounce > 0 && vy < -1) {
          vy = -vy * d.bounce;
          vx *= 0.7;
          vz *= 0.7;
          L.spin[i] *= 0.6;
        } else {
          vy = 0;
          vx *= 0.85;
          vz *= 0.85;
          L.spin[i] *= 0.85;
        }
      }
      L.vel[i3] = vx;
      L.vel[i3 + 1] = vy;
      L.vel[i3 + 2] = vz;
      L.pos[i3] = x;
      L.pos[i3 + 1] = y;
      L.pos[i3 + 2] = z;
      L.rot[i] += L.spin[i] * dt;
      // Look: size eases from size0 to size1 (grow = how early it gets there).
      const g = d.grow > 0 ? Math.min(1, k / d.grow) : k;
      const ge = d.grow > 0 ? 1 - (1 - g) * (1 - g) : g;
      let s = L.size0[i] + (L.size1[i] - L.size0[i]) * ge;
      const fadeOut = d.mode === 1 ? Math.min(1, (1 - k) / 0.4) : Math.min(1, (1 - k) / 0.35);
      const a = d.alpha * Math.min(1, k / Math.max(1e-3, d.fadeIn)) * fadeOut;
      pa[i3] = x;
      pa[i3 + 1] = d.mode === 1 ? L.floor[i] + 0.02 + (L.type[i] % 4) * 0.003 : y;
      pa[i3 + 2] = z;
      let w = s;
      let len = s;
      if (d.mode === 2) {
        const sp = Math.hypot(vx, vy, vz);
        len = Math.max(s * 2, sp * d.stretch);
        ax[i3] = vx;
        ax[i3 + 1] = vy;
        ax[i3 + 2] = vz;
      }
      if (d.flip) w *= 0.25 + 0.75 * Math.abs(Math.cos(L.rot[i] * 1.7));
      sz[i3] = w;
      sz[i3 + 1] = len;
      sz[i3 + 2] = d.mode === 2 ? 0 : L.rot[i];
      const i4 = i * 4;
      ca[i4] = L.rgb[i3];
      ca[i4 + 1] = L.rgb[i3 + 1];
      ca[i4 + 2] = L.rgb[i3 + 2];
      ca[i4 + 3] = a;
      ce[i * 2] = d.cellIndex;
      ce[i * 2 + 1] = d.mode;
    }
    L.geometry.instanceCount = L.n;
    if (L.n > 0 || L.dirty) {
      for (let a = 0; a < L.attrs.length; a++) {
        const [attr, size] = L.attrs[a];
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, Math.max(1, L.n) * size);
        attr.needsUpdate = true;
      }
    }
    L.dirty = L.n > 0;
    L.mesh.visible = L.n > 0;
  }

  reset() {
    for (const L of Object.values(this.layers)) {
      L.n = 0;
      L.geometry.instanceCount = 0;
      L.mesh.visible = false;
    }
    this.rng.seed(0x9e3779b1);
  }

  dispose() {
    for (const L of Object.values(this.layers)) L.dispose();
    this.atlas.dispose();
  }
}

const EMPTY = {};
