// Street kit: turns loaded models into batchable geometry, measures them, and
// builds the small procedural pieces (slabs, beds, sheds, signs) the street
// generator dresses lots with. Everything here is computed once per page and
// shared; nothing is per shift.
//
// Geometry format (what Batcher accepts): non-indexed attributes position,
// normal, color (vec3, linear) + a Uint32 index, in the asset's local frame.
import * as THREE from 'three';
import { paletteColor } from '../../render/MaterialLibrary.js';

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _m3 = new THREE.Matrix3();

// Nodes split out of a model into their own geometry, so they stay
// addressable when the rest is batched (breakable window, mailbox flag), can
// be shown per instance (S1b: `var_*` variant parts) or posed (roll-up
// garage doors, a garden gate).
const SPLIT = /^(window_pane(_2)?|flag|var_\w+|door_roll|door_gate)$/;

function hiddenUnder(o, root) {
  for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return true;
  return false;
}
function splitNode(o, root) {
  for (let p = o; p && p !== root; p = p.parent) if (SPLIT.test(p.name)) return p;
  return null;
}

class Acc {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.idx = [];
  }
  get count() {
    return this.pos.length / 3;
  }
  geometry() {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    g.userData.gbShared = true;
    return g;
  }
}

/**
 * Static geometry of asset `name` at `lod`, merged per material.
 * Returns { body: { [materialKey]: BufferGeometry }, nodes: { [nodeName]: { matrix, parts: { [materialKey]: BufferGeometry } } } }
 * or null when the asset is not a loaded GLB (or has no such lod).
 */
export function extract(assets, name, lod = 0) {
  if (!assets.has(name)) return null;
  const obj = assets.instance(name, { lod });
  const nodes = obj.userData.gb.nodes;
  if (lod === 1 && !nodes.lod1) return null;
  obj.updateMatrixWorld(true);
  const body = new Map();
  const split = new Map(); // node -> Map(mat -> Acc)
  const inv = new THREE.Matrix4();
  const rel = new THREE.Matrix4();
  obj.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || hiddenUnder(o, obj)) return;
    const mat = o.material?.userData?.gbName ?? o.userData.gbMat ?? 'M_Base';
    const node = splitNode(o, obj);
    let bucket = body;
    rel.copy(o.matrixWorld);
    if (node) {
      if (!split.has(node)) split.set(node, new Map());
      bucket = split.get(node);
      inv.copy(node.matrixWorld).invert();
      rel.premultiply(inv);
    }
    if (!bucket.has(mat)) bucket.set(mat, new Acc());
    appendMesh(bucket.get(mat), o.geometry, rel);
  });
  const done = (m) => {
    const out = {};
    for (const [k, acc] of m) {
      const g = acc.geometry();
      if (g) out[k] = g;
    }
    return out;
  };
  const outNodes = {};
  for (const [node, m] of split) outNodes[node.name] = { matrix: node.matrixWorld.clone(), parts: done(m) };
  return { body: done(body), nodes: outNodes };
}

function appendMesh(acc, geo, matrix) {
  const P = geo.attributes.position;
  const N = geo.attributes.normal;
  const C = geo.attributes.color;
  _m3.getNormalMatrix(matrix);
  const base = acc.count;
  for (let i = 0; i < P.count; i++) {
    _v.fromBufferAttribute(P, i).applyMatrix4(matrix);
    acc.pos.push(_v.x, _v.y, _v.z);
    if (N) _n.fromBufferAttribute(N, i).applyMatrix3(_m3).normalize();
    else _n.set(0, 1, 0);
    acc.nor.push(_n.x, _n.y, _n.z);
    if (C) acc.col.push(C.getX(i), C.getY(i), C.getZ(i));
    else acc.col.push(1, 1, 1);
  }
  if (geo.index) for (let i = 0; i < geo.index.count; i++) acc.idx.push(base + geo.index.getX(i));
  else for (let i = 0; i < P.count; i++) acc.idx.push(base + i);
}

/** A mirrored copy (x -> -x) with the winding flipped, so a batch can draw it with a positive-determinant matrix. */
export function mirrorGeometry(g) {
  const m = g.clone();
  const p = m.attributes.position.array;
  const n = m.attributes.normal.array;
  for (let i = 0; i < p.length; i += 3) {
    p[i] = -p[i];
    n[i] = -n[i];
  }
  const idx = m.index.array;
  for (let i = 0; i < idx.length; i += 3) {
    const t = idx[i + 1];
    idx[i + 1] = idx[i + 2];
    idx[i + 2] = t;
  }
  m.computeBoundingSphere();
  m.computeBoundingBox();
  m.userData.gbShared = true;
  return m;
}

/**
 * Where a building's street face is: for 0.5 m bins along local x, the
 * front-most z of anything between 0.1 and 2.6 m high (porches, bays,
 * stoops). Also the overall footprint below 3 m. Used to tuck beds and bushes
 * against the facade and to keep side-yard dressing out of the walls.
 */
export function measure(parts) {
  const BIN = 0.5;
  const X0 = -16;
  const bins = new Float32Array(Math.ceil(48 / BIN)).fill(-Infinity);
  const box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, h: 0 };
  for (const g of Object.values(parts)) {
    const p = g.attributes.position.array;
    const idx = g.index.array;
    for (let i = 0; i < p.length; i += 3) box.h = Math.max(box.h, p[i + 1]);
    for (let t = 0; t < idx.length; t += 3) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z1 = -Infinity, z0 = Infinity;
      for (let k = 0; k < 3; k++) {
        const j = idx[t + k] * 3;
        x0 = Math.min(x0, p[j]);
        x1 = Math.max(x1, p[j]);
        y0 = Math.min(y0, p[j + 1]);
        y1 = Math.max(y1, p[j + 1]);
        z0 = Math.min(z0, p[j + 2]);
        z1 = Math.max(z1, p[j + 2]);
      }
      // S1b: the upper walls' extent along x (end walls for painted signs)
      if (y0 > 3.2 && y1 - y0 > 0.8 && x1 - x0 < 0.05) {
        box.hiMinX = Math.min(box.hiMinX ?? Infinity, x0);
        box.hiMaxX = Math.max(box.hiMaxX ?? -Infinity, x1);
      }
      if (y0 > 3 || y1 < 0.05) continue;
      box.minX = Math.min(box.minX, x0);
      box.maxX = Math.max(box.maxX, x1);
      box.minZ = Math.min(box.minZ, z0);
      box.maxZ = Math.max(box.maxZ, z1);
      if (y1 < 0.1 || y0 > 2.6) continue;
      const b0 = Math.max(0, Math.floor((x0 - X0) / BIN));
      const b1 = Math.min(bins.length - 1, Math.floor((x1 - X0) / BIN));
      for (let b = b0; b <= b1; b++) bins[b] = Math.max(bins[b], z1);
    }
  }
  return {
    ...box,
    /** front-most z over [xa, xb] (local x), -Infinity if nothing stands there */
    front(xa, xb) {
      let z = -Infinity;
      const a = Math.max(0, Math.floor((Math.min(xa, xb) - X0) / BIN));
      const b = Math.min(bins.length - 1, Math.floor((Math.max(xa, xb) - X0) / BIN));
      for (let i = a; i <= b; i++) z = Math.max(z, bins[i]);
      return z;
    },
  };
}

// ---------------------------------------------------------------------------
// Procedural pieces. Coloured with palette keys through vertex colour, drawn
// by the M_Base (or M_Wood) batch, so they cost no draw calls of their own.

const colCache = new Map();
const pc = (key) => {
  if (typeof key !== 'string') return key;
  if (!colCache.has(key)) colCache.set(key, paletteColor(key));
  return colCache.get(key);
};

/** Tiny mesh builder: boxes, prisms, quads with flat vertex colour. */
export class Shape {
  constructor() {
    this.acc = new Acc();
  }
  _quad(a, b, c, d, n, col) {
    const acc = this.acc;
    const base = acc.count;
    for (const p of [a, b, c, d]) {
      acc.pos.push(p[0], p[1], p[2]);
      acc.nor.push(n[0], n[1], n[2]);
      acc.col.push(col.r, col.g, col.b);
    }
    acc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  _tri(a, b, c, n, col) {
    const acc = this.acc;
    const base = acc.count;
    for (const p of [a, b, c]) {
      acc.pos.push(p[0], p[1], p[2]);
      acc.nor.push(n[0], n[1], n[2]);
      acc.col.push(col.r, col.g, col.b);
    }
    acc.idx.push(base, base + 1, base + 2);
  }
  /** Axis box centred at (x, y0 + h/2, z); `ry` rotates it about Y; `top` overrides the top colour. */
  box(x, y0, z, w, h, d, key, { ry = 0, top = null, bottom = false } = {}) {
    const col = pc(key);
    const tcol = top ? pc(top) : col;
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const P = (px, py, pz) => [x + px * c + pz * s, y0 + py, z - px * s + pz * c];
    const N = (nx, ny, nz) => [nx * c + nz * s, ny, -nx * s + nz * c];
    const hw = w / 2;
    const hd = d / 2;
    this._quad(P(-hw, h, hd), P(hw, h, hd), P(hw, h, -hd), P(-hw, h, -hd), [0, 1, 0], tcol);
    this._quad(P(-hw, 0, hd), P(hw, 0, hd), P(hw, h, hd), P(-hw, h, hd), N(0, 0, 1), col);
    this._quad(P(hw, 0, -hd), P(-hw, 0, -hd), P(-hw, h, -hd), P(hw, h, -hd), N(0, 0, -1), col);
    this._quad(P(hw, 0, hd), P(hw, 0, -hd), P(hw, h, -hd), P(hw, h, hd), N(1, 0, 0), col);
    this._quad(P(-hw, 0, -hd), P(-hw, 0, hd), P(-hw, h, hd), P(-hw, h, -hd), N(-1, 0, 0), col);
    if (bottom) this._quad(P(-hw, 0, -hd), P(hw, 0, -hd), P(hw, 0, hd), P(-hw, 0, hd), [0, -1, 0], col);
    return this;
  }
  /** Flat quad on the ground (y), centred at x,z, w along x, d along z. */
  flat(x, y, z, w, d, key, ry = 0) {
    const col = pc(key);
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const P = (px, pz) => [x + px * c + pz * s, y, z - px * s + pz * c];
    this._quad(P(-w / 2, d / 2), P(w / 2, d / 2), P(w / 2, -d / 2), P(-w / 2, -d / 2), [0, 1, 0], col);
    return this;
  }
  /** Gable roof along x over a w x d footprint, eaves at y0, ridge at y0 + rise, overhang o. */
  gable(x, y0, z, w, d, rise, key, o = 0.15) {
    const col = pc(key);
    const hw = w / 2 + o;
    const hd = d / 2 + o;
    const top = y0 + rise;
    const nz = rise / Math.hypot(rise, hd);
    const ny = hd / Math.hypot(rise, hd);
    this._quad([x - hw, y0, z + hd], [x + hw, y0, z + hd], [x + hw, top, z], [x - hw, top, z], [0, ny, nz], col);
    this._quad([x + hw, y0, z - hd], [x - hw, y0, z - hd], [x - hw, top, z], [x + hw, top, z], [0, ny, -nz], col);
    return this;
  }
  /** Gable end triangles (walls under a gable roof). */
  gableEnds(x, y0, z, w, d, rise, key) {
    const col = pc(key);
    const hw = w / 2;
    const hd = d / 2;
    this._tri([x + hw, y0, z + hd], [x + hw, y0, z - hd], [x + hw, y0 + rise, z], [1, 0, 0], col);
    this._tri([x - hw, y0, z - hd], [x - hw, y0, z + hd], [x - hw, y0 + rise, z], [-1, 0, 0], col);
    return this;
  }
  /** n-sided vertical prism (posts, sign faces turned to +z when `face`). */
  prism(x, y0, z, r, h, n, key, { face = false, ry = 0 } = {}) {
    const col = pc(key);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.PI / n;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    if (face) {
      // a flat plate in the x/y plane, thickness h along z
      const P = (px, py, pz) => [x + px * c + pz * s, y0 + py, z - px * s + pz * c];
      for (let i = 0; i < n; i++) {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[(i + 1) % n];
        this._tri(P(0, 0, h / 2), P(ax, ay, h / 2), P(bx, by, h / 2), [s, 0, c], col);
        this._tri(P(0, 0, -h / 2), P(bx, by, -h / 2), P(ax, ay, -h / 2), [-s, 0, -c], col);
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2;
        const l = Math.hypot(mx, my);
        this._quad(P(ax, ay, h / 2), P(ax, ay, -h / 2), P(bx, by, -h / 2), P(bx, by, h / 2), [(mx / l) * c, my / l, -(mx / l) * s], col);
      }
      return this;
    }
    for (let i = 0; i < n; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[(i + 1) % n];
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      const l = Math.hypot(mx, mz);
      this._quad([x + bx, y0, z + bz], [x + ax, y0, z + az], [x + ax, y0 + h, z + az], [x + bx, y0 + h, z + bz], [mx / l, 0, mz / l], col);
      this._tri([x, y0 + h, z], [x + bx, y0 + h, z + bz], [x + ax, y0 + h, z + az], [0, 1, 0], col);
    }
    return this;
  }
  /** Low dome-ish blob (bush / flower clump): an octagonal frustum. */
  blob(x, y0, z, r, h, key) {
    const col = pc(key);
    const n = 6;
    const top = [];
    const bot = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      bot.push([x + Math.cos(a) * r, y0, z + Math.sin(a) * r]);
      top.push([x + Math.cos(a) * r * 0.55, y0 + h, z + Math.sin(a) * r * 0.55]);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = ((i + 0.5) / n) * Math.PI * 2;
      this._quad(bot[i], top[i], top[j], bot[j], [Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8], col);
      this._tri([x, y0 + h, z], top[j], top[i], [0, 1, 0], col);
    }
    return this;
  }
  geometry() {
    return this.acc.geometry();
  }
}

// Deterministic hash for the procedural variants (not gameplay randomness).
const h = (n) => {
  const x = Math.sin(n * 91.345 + 7.13) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * The procedural catalogue: name -> { M_Base?: geometry, M_Wood?: geometry, flat?: bool }.
 * Local frames follow the building convention: +Z faces the street.
 */
export function proceduralKit() {
  const kit = {};
  const one = (shape) => shape.geometry();

  // Concrete slab 1 x 1 (scaled per use): front walks, driveway panels.
  kit.slab = { flat: true, M_Base: one(new Shape().box(0, 0, 0, 1, 0.035, 1, 'concrete.driveway')) };
  kit.slab_walk = { flat: true, M_Base: one(new Shape().box(0, 0, 0, 1, 0.04, 1, 'concrete.sidewalk')) };
  kit.joint = { flat: true, M_Base: one(new Shape().box(0, 0, 0, 1, 0.037, 1, 'concrete.foundation')) };
  // Kerb cut: a ramp from the gutter up to the kerb top, 1 m wide along x,
  // running from z = +0.55 (road side, y 0) to z = 0 (kerb top, y KERB_H) and on over the kerb.
  {
    const s = new Shape();
    const col = pc('concrete.driveway');
    const y1 = 0.15;
    s._quad([-0.5, 0.005, 0.6], [0.5, 0.005, 0.6], [0.5, y1, 0], [-0.5, y1, 0], [0, 0.97, 0.24], col);
    s._quad([-0.5, y1, 0], [0.5, y1, 0], [0.5, y1, -0.22], [-0.5, y1, -0.22], [0, 1, 0], col);
    s._tri([0.5, 0.005, 0.6], [0.5, 0.005, 0], [0.5, y1, 0], [1, 0, 0], col);
    s._tri([-0.5, 0.005, 0], [-0.5, 0.005, 0.6], [-0.5, y1, 0], [-1, 0, 0], col);
    kit.apron = { flat: true, M_Base: s.geometry() };
  }
  // Mulch flower beds with blooms (three colour mixes), 1 m along x, 0.8 deep.
  const blooms = [
    ['flower.pink', 'flower.white', 'flower.purple'],
    ['flower.yellow', 'flower.red', 'flower.white'],
    ['flower.purple', 'flower.pink', 'flower.yellow'],
  ];
  blooms.forEach((mix, k) => {
    const s = new Shape().box(0, 0, 0, 2.2, 0.1, 0.8, 'foliage.mulch');
    s.box(0, 0, 0.42, 2.3, 0.14, 0.08, 'concrete.foundation');
    for (let i = 0; i < 9; i++) {
      const x = -0.95 + (i / 8) * 1.9 + (h(i + k * 17) - 0.5) * 0.12;
      const z = (h(i * 3 + k) - 0.5) * 0.45;
      s.blob(x, 0.08, z, 0.17 + h(i + 5) * 0.06, 0.22 + h(i + 9) * 0.12, 'foliage.lime');
      s.blob(x + 0.04, 0.22, z + 0.03, 0.09, 0.12, mix[(i + k) % 3]);
    }
    kit[`bed_${k}`] = { M_Base: s.geometry() };
  });
  // Low round shrubs in a row (foundation planting), 2 m along x.
  {
    const s = new Shape();
    for (let i = 0; i < 4; i++) s.blob(-0.75 + i * 0.5, 0, (h(i + 40) - 0.5) * 0.15, 0.32, 0.55 + h(i + 41) * 0.2, i % 2 ? 'foliage.hedge' : 'foliage.oak');
    kit.shrubs = { M_Base: s.geometry() };
  }
  // Garden shed: 2.4 x 2.0, walls in M_Base (painted barn / sage via vertex colour variants).
  for (const [k, wall] of [['a', 'siding.barn'], ['b', 'siding.sage'], ['c', 'wood.natural']]) {
    const s = new Shape().box(0, 0, 0, 2.4, 2.0, 2.0, wall);
    s.gableEnds(0, 2.0, 0, 2.4, 2.0, 0.7, wall);
    s.gable(0, 2.0, 0, 2.4, 2.0, 0.7, 'roof.charcoal', 0.18);
    s.box(0.3, 0, 1.01, 0.9, 1.75, 0.04, 'trim.white');
    s.box(0.3, 0, 1.03, 0.78, 1.65, 0.04, k === 'c' ? 'wood.deck' : 'trim.white');
    kit[`shed_${k}`] = { M_Base: s.geometry() };
  }
  // Privacy fence: 2 m panel, 1.7 tall, boards along x (M_Base, natural wood colour).
  {
    const s = new Shape();
    for (let i = 0; i < 13; i++) s.box(-0.93 + i * 0.155, 0, 0, 0.14, 1.65 + (i % 2) * 0.04, 0.03, i % 3 ? 'wood.natural' : 'wood.deck');
    s.box(0, 0.35, -0.04, 2.0, 0.08, 0.05, 'wood.deck');
    s.box(0, 1.3, -0.04, 2.0, 0.08, 0.05, 'wood.deck');
    s.box(-1.0, 0, -0.03, 0.1, 1.75, 0.1, 'wood.deck');
    kit.fence_privacy = { M_Base: s.geometry() };
  }
  // Stop sign with a street-name blade (post at the origin, face toward +z).
  {
    const s = new Shape();
    s.prism(0, 0, 0, 0.035, 2.6, 6, 'metal.steel');
    s.prism(0, 2.15, 0.05, 0.38, 0.03, 8, 'hazard.red', { face: true });
    s.prism(0, 2.15, 0.068, 0.33, 0.005, 8, 'trim.white', { face: true });
    s.prism(0, 2.15, 0.075, 0.3, 0.006, 8, 'hazard.red', { face: true });
    s.box(0, 2.15, 0.08, 0.36, 0.06, 0.008, 'trim.white');
    s.box(0, 2.62, 0, 0.9, 0.16, 0.025, 'trim.forest');
    s.box(0, 2.8, 0, 0.025, 0.16, 0.9, 'trim.forest');
    kit.stop_sign = { M_Base: s.geometry() };
  }
  // Park bench: slats + dark legs, 1.6 long along x, seat facing +z.
  {
    const s = new Shape();
    for (const x of [-0.65, 0.65]) {
      s.box(x, 0, 0.05, 0.08, 0.45, 0.5, 'metal.steel');
      s.box(x, 0.45, -0.2, 0.08, 0.45, 0.06, 'metal.steel');
    }
    for (let i = 0; i < 3; i++) s.box(0, 0.45, 0.22 - i * 0.16, 1.6, 0.04, 0.13, 'wood.deck');
    for (let i = 0; i < 2; i++) s.box(0, 0.6 + i * 0.16, -0.22, 1.6, 0.11, 0.035, 'wood.deck');
    kit.bench = { M_Base: s.geometry() };
  }
  // Path through a pocket park: gravel strip (scaled along z).
  kit.path = { flat: true, M_Base: one(new Shape().box(0, 0, 0, 1, 0.03, 1, 'concrete.foundation')) };
  // Dry, unkempt grass patch for an empty lot (1 x 1, scaled).
  {
    const s = new Shape().box(0, 0, 0, 1, 0.02, 1, 'grass.dry');
    kit.patch_dry = { flat: true, M_Base: s.geometry() };
  }
  // A darker band of grass (shade under fences / along foundations), 1 x 1.
  kit.patch_shade = { flat: true, M_Base: one(new Shape().box(0, 0, 0, 1, 0.012, 1, 'grass.shade')) };
  // "For sale" style yard sign (generic, no text).
  {
    const s = new Shape();
    s.box(-0.3, 0, 0, 0.05, 1.0, 0.05, 'wood.fence');
    s.box(0.3, 0, 0, 0.05, 1.0, 0.05, 'wood.fence');
    s.box(0, 0.55, 0.03, 0.8, 0.45, 0.03, 'trim.white');
    s.box(0, 0.6, 0.05, 0.7, 0.14, 0.01, 'hazard.red');
    kit.yard_sign = { M_Base: s.geometry() };
  }
  // Porch light glow (a small lantern), drawn by the emissive batch.
  kit.porch_lamp = { M_Emit: one(new Shape().box(0, -0.12, 0, 0.16, 0.24, 0.16, 'emit.lamp')) };
  // A sandbox / play corner for parks.
  {
    const s = new Shape();
    s.box(0, 0, 0, 2.2, 0.25, 2.2, 'wood.deck');
    s.box(0, 0, 0, 1.9, 0.27, 1.9, 'concrete.sidewalk');
    kit.sandbox = { M_Base: s.geometry() };
  }
  // Front landing: where a house set well back from the street takes its
  // parcels. A brick stoop at the lot line (one step up from the sidewalk, a
  // doormat on top) between two gate piers, the garden gate swung open, the
  // front walk running on from behind it to the door. The order target sits
  // on the mat (LANDING_Z / LANDING_Y in plan.js). Origin: the lot line at the
  // middle of the walk, +z toward the street.
  {
    const s = new Shape();
    s.box(0, 0, -0.23, 1.9, 0.15, 0.36, 'masonry.brick', { top: 'concrete.foundation' });
    s.box(0, 0, -0.91, 1.9, 0.3, 1.0, 'masonry.brick', { top: 'concrete.sidewalk' });
    s.box(0, 0.3, -0.88, 1.0, 0.025, 0.66, 'wood.deck');
    s.box(0, 0.3, -0.88, 0.84, 0.03, 0.5, 'door.red');
    for (const x of [-1.15, 1.15]) {
      s.box(x, 0, -1.2, 0.42, 1.18, 0.42, 'masonry.brick');
      s.box(x, 1.18, -1.2, 0.52, 0.09, 0.52, 'concrete.foundation');
    }
    s.box(1.15, 0.78, -0.975, 0.24, 0.17, 0.02, 'trim.white'); // house number
    // The gate, hinged on the left pier and swung into the garden.
    const a = 1.15;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    const at = (d) => [-0.93 + d * c, -1.24 - d * sn];
    for (const [y, hh] of [[0.22, 0.07], [0.7, 0.07]]) {
      const [x, z] = at(0.45);
      s.box(x, y, z, 0.9, hh, 0.045, 'trim.white', { ry: a });
    }
    for (let k = 0; k < 5; k++) {
      const [x, z] = at(0.08 + k * 0.185);
      s.box(x, 0.08, z, 0.085, 0.86 + (k % 2) * 0.04, 0.03, 'trim.white', { ry: a });
    }
    kit.landing = { M_Base: s.geometry() };
  }
  // Post-and-rail fence, 4 m along x (rail corridors, alleys).
  {
    const s = new Shape();
    for (const x of [-2, 0, 2]) s.box(x, 0, 0, 0.13, 1.2, 0.13, 'wood.fence');
    for (const y of [0.32, 0.68, 1.02]) s.box(0, y, 0.08, 4.0, 0.1, 0.05, 'wood.natural');
    kit.fence_rail = { M_Base: s.geometry() };
  }
  // Gravel (alleys, the rail verge), 1 x 1 scaled.
  kit.gravel = { flat: true, M_Base: one(new Shape().box(0, 0, 0, 1, 0.025, 1, 'concrete.foundation')) };
  // A garage at the back of an alley, door toward +z.
  for (const [k, wall] of [['a', 'siding.cream'], ['b', 'siding.barn'], ['c', 'siding.sage']]) {
    // Built with the ridge along x, then turned a quarter so the gable end faces the street.
    const s = new Shape().box(0, 0, 0, 5.8, 2.5, 3.4, wall);
    s.gableEnds(0, 2.5, 0, 5.8, 3.4, 0.9, wall);
    s.gable(0, 2.5, 0, 5.8, 3.4, 0.9, 'roof.charcoal', 0.2);
    const P = s.acc.pos;
    const N = s.acc.nor;
    for (let i = 0; i < P.length; i += 3) {
      [P[i], P[i + 2]] = [P[i + 2], -P[i]];
      [N[i], N[i + 2]] = [N[i + 2], -N[i]];
    }
    s.box(0, 0, 2.91, 2.6, 2.1, 0.04, 'trim.white');
    for (let y = 0.45; y < 2.1; y += 0.5) s.box(0, y, 2.94, 2.5, 0.03, 0.02, 'concrete.foundation');
    kit[`garage_${k}`] = { M_Base: s.geometry() };
  }
  Object.assign(kit, dressKit());
  return kit;
}

// ---------------------------------------------------------------------------
// S1b: pieces for the dressed street — wires, worn ground, driveway surfaces,
// lawn upkeep, rooftop clutter, painted gable signs.

/** A flat irregular blob (n-gon fan, jittered radius) of radius ~1 at y, for stains and bare patches. */
function flatBlob(s, x, y, z, r, key, seed, n = 9) {
  const col = pc(key);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.62 + h(seed * 13 + i) * 0.5);
    pts.push([x + Math.cos(a) * rr, y, z + Math.sin(a) * rr]);
  }
  for (let i = 0; i < n; i++) s._tri([x, y, z], pts[(i + 1) % n], pts[i], [0, 1, 0], col);
}

/**
 * A wire from (0,0,0) to (0,0,1) sagging `sag` metres at mid-span, as a thin
 * three-sided tube. Placed with a matrix whose z column is the span vector
 * (from -> to) and whose x / y columns are unit horizontal-perpendicular / up,
 * so the cross-section and the sag stay in metres whatever the length.
 */
function wire(sag, r = 0.028, key = 'ink', segs = 14) {
  const s = new Shape();
  const col = pc(key);
  const ring = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 2;
    ring.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const y0 = -4 * sag * t0 * (1 - t0);
    const y1 = -4 * sag * t1 * (1 - t1);
    for (let k = 0; k < 3; k++) {
      const [ax, ay] = ring[k];
      const [bx, by] = ring[(k + 1) % 3];
      const nx = (ax + bx) / 2;
      const ny = (ay + by) / 2;
      const l = Math.hypot(nx, ny);
      s._quad([ax, y0 + ay, t0], [bx, y0 + by, t0], [bx, y1 + by, t1], [ax, y1 + ay, t1], [nx / l, ny / l, 0], col);
    }
  }
  return s.geometry();
}

export const WIRE_SAGS = [0.12, 0.3, 0.55, 0.85, 1.2];

function dressKit() {
  const kit = {};
  // Wires (power lines, comms cable, service drops): one piece per sag.
  WIRE_SAGS.forEach((sag, k) => {
    kit[`wire_${k}`] = { M_Base: wire(sag) };
    kit[`cable_${k}`] = { M_Base: wire(sag, 0.04, 'rubber') };
  });
  // Oil stains (driveways, under parked cars), three shapes.
  for (let k = 0; k < 3; k++) {
    const s = new Shape();
    flatBlob(s, 0, 0, 0, 0.55, 'asphalt.gutter', k + 1);
    if (k) flatBlob(s, 0.35 * (k - 1.5), 0.001, 0.6, 0.28, 'asphalt.patch', k + 7, 7);
    kit[`oil_${k}`] = { flat: true, M_Base: s.geometry() };
  }
  // Bare / worn ground: dry grass and dirt blobs (lawns, park strips, corners).
  for (let k = 0; k < 3; k++) {
    const s = new Shape();
    flatBlob(s, 0, 0, 0, 1, 'grass.dry', k + 20, 11);
    flatBlob(s, 0.15, 0.002, -0.1, 0.55, k === 2 ? 'foliage.mulch' : 'grass.shade', k + 31, 8);
    kit[`bare_${k}`] = { flat: true, M_Base: s.geometry() };
  }
  {
    const s = new Shape();
    flatBlob(s, 0, 0, 0, 1, 'foliage.mulch', 41, 10);
    flatBlob(s, -0.3, 0.002, 0.2, 0.5, 'concrete.foundation', 43, 7);
    kit.dirt = { flat: true, M_Base: s.geometry() };
  }
  // Mower stripes over a kept lawn: 1 x 1, six bands across x (scaled to the yard).
  {
    const s = new Shape();
    for (let i = 0; i < 6; i += 2) s.flat(-0.5 + (i + 0.5) / 6, 0, 0, 1 / 6, 1, 'grass.strip');
    kit.stripes = { flat: true, M_Base: s.geometry() };
  }
  // Long grass and weeds: tufts over ~2 x 2 m.
  {
    const s = new Shape();
    for (let i = 0; i < 14; i++) {
      const x = (h(i + 300) - 0.5) * 2;
      const z = (h(i + 400) - 0.5) * 2;
      s.blob(x, 0, z, 0.14 + h(i + 500) * 0.12, 0.22 + h(i + 600) * 0.25, i % 3 ? 'grass.dry' : 'foliage.lime');
    }
    kit.tufts = { M_Base: s.geometry() };
  }
  // Driveway surfaces (1 x 1, scaled): asphalt, brick pavers, the grass strip of a two-track drive.
  kit.slab_asphalt = { flat: true, M_Base: one(new Shape().box(0, 0, 0, 1, 0.034, 1, 'asphalt.patch')) };
  {
    const s = new Shape().box(0, 0, 0, 1, 0.034, 1, 'masonry.brick');
    for (let i = 0; i < 4; i++) s.box(0, 0.034, -0.5 + (i + 0.5) / 4, 1, 0.002, 0.02, 'concrete.foundation');
    kit.pavers = { flat: true, M_Base: s.geometry() };
  }
  kit.grass_track = { flat: true, M_Base: one(new Shape().box(0, 0, 0, 1, 0.036, 1, 'grass.strip')) };
  // Rooftop clutter for flat roofs: an HVAC unit with a fan, a vent stack.
  {
    const s = new Shape();
    s.box(0, 0, 0, 1.6, 1.0, 1.1, 'metal.aluminium');
    s.prism(0.3, 1.0, 0, 0.36, 0.06, 8, 'metal.steel');
    s.box(-0.5, 1.0, 0.2, 0.3, 0.12, 0.3, 'concrete.foundation');
    s.prism(-1.4, 0, -0.4, 0.12, 1.4, 6, 'metal.steel');
    s.box(-1.4, 1.4, -0.4, 0.34, 0.08, 0.34, 'metal.steel');
    kit.hvac = { M_Base: s.geometry() };
  }
  // Painted gable signs for blank end walls: a weathered panel with bands of
  // lettering-colour (no text). Faces +z (the wall's outward normal).
  [['siding.oxblood', 'siding.bone', 'siding.wheat'], ['trim.blackgreen', 'siding.chalk', 'siding.mustard'], ['siding.denim', 'siding.chalk', 'siding.coral']].forEach(([bg, fg, ac], k) => {
    const s = new Shape();
    s.box(0, 0, 0, 4.2, 3.0, 0.04, bg);
    s.box(0, 2.15, 0.03, 3.6, 0.45, 0.02, fg);
    s.box(-0.3, 1.35, 0.03, 3.0, 0.5, 0.02, ac);
    s.box(0.2, 0.55, 0.03, 3.2, 0.32, 0.02, fg);
    kit[`ghost_sign_${k}`] = { M_Base: s.geometry() };
  });
  // Road works on the sidewalk / strip: a dug, back-filled trench.
  {
    const s = new Shape();
    s.box(0, 0, 0, 1, 0.03, 1, 'foliage.mulch');
    s.box(0, 0.03, 0, 0.8, 0.012, 0.6, 'concrete.foundation');
    kit.trench = { flat: true, M_Base: s.geometry() };
  }
  // A tipped-over bin's spill.
  {
    const s = new Shape();
    for (let i = 0; i < 5; i++) s.box((h(i + 700) - 0.5) * 0.9, 0, (h(i + 710) - 0.5) * 0.6, 0.18, 0.08, 0.14, i % 2 ? 'cloth.white' : 'concrete.foundation', { ry: h(i + 720) * 3 });
    kit.litter = { M_Base: s.geometry() };
  }
  // Pot plants by a stoop / on a side path: three pots, different sizes and flowers.
  {
    const s = new Shape();
    const fl = ['flower.red', 'flower.pink', 'flower.yellow', 'flower.white', 'flower.purple'];
    [[-0.3, 0.05, 0.17, 0.26], [0.05, -0.08, 0.13, 0.2], [0.32, 0.08, 0.1, 0.16]].forEach(([x, z, r, hh], i) => {
      s.prism(x, 0, z, r, hh, 8, 'flower.pot');
      s.blob(x, hh - 0.02, z, r * 1.15, r * 1.3, i === 1 ? 'foliage.hedge' : 'foliage.lime');
      if (i !== 1) s.blob(x + r * 0.3, hh + r * 0.5, z + r * 0.2, r * 0.5, r * 0.5, fl[(i * 2) % fl.length]);
    });
    kit.pots = { M_Base: s.geometry() };
  }
  // Wooden crates stacked by a shop's side door, a milk crate on top.
  {
    const s = new Shape();
    s.box(-0.25, 0, 0, 0.55, 0.42, 0.5, 'wood.natural');
    s.box(0.32, 0, 0.04, 0.55, 0.42, 0.5, 'wood.fence', { ry: 0.12 });
    s.box(-0.2, 0.42, 0.02, 0.55, 0.42, 0.5, 'wood.deck', { ry: -0.08 });
    s.box(-0.22, 0.84, 0, 0.36, 0.26, 0.36, 'cloth.red');
    kit.crates = { M_Base: s.geometry() };
  }
  // A pallet with sacks / a tarp-wrapped load (behind shops, in yards being worked on).
  {
    const s = new Shape();
    s.box(0, 0, 0, 1.2, 0.14, 1.0, 'wood.fence');
    s.blob(-0.25, 0.14, 0.1, 0.32, 0.26, 'cloth.khaki');
    s.blob(0.25, 0.14, -0.1, 0.32, 0.24, 'cloth.khaki');
    s.blob(0.0, 0.34, 0.0, 0.3, 0.22, 'concrete.foundation');
    kit.pallet = { M_Base: s.geometry() };
  }
  // A tree grate set in paving (main street trees).
  {
    const s = new Shape();
    s.box(0, 0, 0, 1.3, 0.02, 1.3, 'metal.steel');
    for (let i = 0; i < 5; i++) s.box(-0.5 + i * 0.25, 0.02, 0, 0.05, 0.006, 1.1, 'ink');
    s.box(0, 0.026, 0, 0.42, 0.006, 0.42, 'foliage.mulch');
    kit.grate = { flat: true, M_Base: s.geometry() };
  }
  // Paving (main street frontage and service yards): 1 x 1 with flag joints
  // every ~0.15 (1.5 m on a 10 m scale), scaled to the area.
  {
    const s = new Shape().box(0, 0, 0, 1, 0.022, 1, 'concrete.sidewalk');
    for (let i = 1; i < 7; i++) s.box(-0.5 + i / 7, 0.022, 0, 0.004, 0.002, 1, 'concrete.curb');
    for (let i = 1; i < 7; i++) s.box(0, 0.022, -0.5 + i / 7, 1, 0.002, 0.004, 'concrete.curb');
    kit.paving = { flat: true, M_Base: s.geometry() };
  }
  // Car on blocks: four cinder blocks.
  {
    const s = new Shape();
    for (const [x, z] of [[-0.75, 1.3], [0.75, 1.3], [-0.75, -1.3], [0.75, -1.3]]) s.box(x, 0, z, 0.4, 0.2, 0.2, 'concrete.foundation');
    kit.blocks = { M_Base: s.geometry() };
  }
  return kit;
}

const one = (shape) => shape.geometry();

/**
 * The porch / stoop deck under anchor `a` (building-local): the box of the
 * up-facing surfaces at the anchor's height that connect to it. Returns
 * { minX, maxX, minZ, maxZ } or null.
 */
export function deckBox(parts, a) {
  const tris = [];
  for (const g of Object.values(parts)) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const idx = g.index.array;
    for (let t = 0; t < idx.length; t += 3) {
      const i0 = idx[t] * 3;
      const i1 = idx[t + 1] * 3;
      const i2 = idx[t + 2] * 3;
      if (n[i0 + 1] < 0.9 || n[i1 + 1] < 0.9 || n[i2 + 1] < 0.9) continue;
      const y = (p[i0 + 1] + p[i1 + 1] + p[i2 + 1]) / 3;
      if (Math.abs(y - a.y) > 0.06) continue;
      const xs = [p[i0], p[i1], p[i2]];
      const zs = [p[i0 + 2], p[i1 + 2], p[i2 + 2]];
      const b = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
      if (Math.abs(b.minX + b.maxX - 2 * a.x) > 12 || b.minZ < a.z - 6) continue;
      tris.push(b);
    }
  }
  const box = { minX: a.x - 0.3, maxX: a.x + 0.3, minZ: a.z - 0.3, maxZ: a.z + 0.3 };
  const touch = (b) => b.minX <= box.maxX + 0.05 && b.maxX >= box.minX - 0.05 && b.minZ <= box.maxZ + 0.05 && b.maxZ >= box.minZ - 0.05;
  let grew = true;
  let found = false;
  const used = new Set();
  while (grew) {
    grew = false;
    tris.forEach((b, k) => {
      if (used.has(k) || !touch(b)) return;
      used.add(k);
      found = true;
      grew = true;
      box.minX = Math.min(box.minX, b.minX);
      box.maxX = Math.max(box.maxX, b.maxX);
      box.minZ = Math.min(box.minZ, b.minZ);
      box.maxZ = Math.max(box.maxZ, b.maxZ);
    });
  }
  if (!found) return null;
  // never wider than a generous porch, never thinner than the step
  const cx = (box.minX + box.maxX) / 2;
  const cz = (box.minZ + box.maxZ) / 2;
  const hx = Math.min(3.5, Math.max(0.5, (box.maxX - box.minX) / 2));
  const hz = Math.min(2.5, Math.max(0.4, (box.maxZ - box.minZ) / 2));
  return { minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz };
}
