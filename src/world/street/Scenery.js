// Scenery: puts the street plan into the world. Buildings, yards, park
// strips, back yards, the far row, cross streets and the rail corridor are all
// instances in the Batcher's few BatchedMeshes; nothing here is a draw call of
// its own.
//
// Frames. A slot frame sits on the lot line at a world z, +Z toward the road,
// +X along the street (world +Z on the +X side, world -Z on the -X side), so
// world z = frame z + side * local x. Each parcel of the plan is placed in the
// slot frame at its building's origin (or at its middle for gaps); building
// frames are that moved back by the setback and turned by a small yaw. The
// park strip, far row and cross streets are dressed per 15 m row in the slot
// frame at the row's z.
// Slot-local z: road edge +2.0, kerb top +1.8..2.0, park strip +1.0..+1.8
// (STRIP_X = +1.4), sidewalk 0..+1, lot line 0, back fence -16 (or behind a
// deep-set house), far row -23..-40.
//
// S1b: the dressing lives in ./dress/: who lives on each parcel
// (households.js), how the lot is dressed (yard.js), the public street — poles
// and wires, lights, signs, city furniture (public.js) — and the trees
// (trees.js). Variant parts (`var_*`) are split out of each model and shown
// per parcel; small clutter is culled by distance (shorter on lower tiers).
import * as THREE from 'three';
import { Batcher } from './Batcher.js';
import { deckBox, extract, measure, mirrorGeometry, proceduralKit } from './kit.js';
import { DISTRICTS, LANDING_Y, LANDING_Z, RAIL_HALF, STYLES } from './plan.js';
import { Rng } from '../../core/Rng.js';
import { detectTier } from '../../core/Quality.js';
import { KERB_H, LOD_NEAR, LOT_LINE, SEGMENT } from '../layout.js';
import { paletteColor } from '../../render/MaterialLibrary.js';
import { streetLights } from '../../render/StreetLights.js'; // B3: light pools
import { household, chooseVariants, districtClass } from './dress/households.js';
import { dressBuilding } from './dress/yard.js';
import { Poles, dressStrip, dressCorner, busStop, spansAround, wireMatrix, sagIndex } from './dress/public.js';
import { blockTrees, streetTree, treeFor } from './dress/trees.js';
import { hash, mix } from './dress/util.js';

export const pick = (list, t) => list[Math.min(list.length - 1, Math.floor(t * list.length))];

// Warm lit window glass for evening and night moods (shared).
let lit = null;
export function litGlass() {
  if (!lit) {
    lit = new THREE.MeshStandardMaterial({ color: '#2a2418', emissive: paletteColor('glass.lit'), emissiveIntensity: 1.6, roughness: 0.4 });
    lit.userData.gbShared = true;
  }
  return lit;
}

const HALF = SEGMENT / 2; // 7.5
const STRIP = 1.4; // slot-local z of the park strip centre (world |x| = STRIP_X)
const BACK = -16; // back fence line
const LOD_BACK = 45;
const RAIL_FENCE = 4.6; // the corridor's fences, either side of the tracks
const FLAG_T = 0.35; // s for a mailbox flag to swing up
const FAR = ['far_house_a', 'far_house_b', 'far_apt_a', 'far_tree_clump'];
// Models the street never places (riders, trains, hazards' own, gameplay props).
const SKIP = /^(veh_(ebike|euni|moped|train_\w+|van_parcel|cyber)|prop_(crossing_signal|rail_segment|pothole|speedbump|package_\w+|ringcam_post))$/;
// Small-clutter distance (m ahead) per quality tier; 0 = not placed at all.
const CLUTTER = { high: 55, medium: 42, low: 0 };
const SMALL = { high: LOD_NEAR, medium: 62, low: 48 };
const SET = [
  { porch: 'porch', mailbox: 'mailbox', window: 'window', driveway: 'driveway', porchlight: 'porchlight', pane: 'window_pane' },
  { porch: 'porch_2', mailbox: 'mailbox_2', window: 'window_2', driveway: 'driveway_2', porchlight: 'porchlight_2', pane: 'window_pane_2' },
];

const colors = new Map();
const pc = (key) => {
  if (!colors.has(key)) colors.set(key, paletteColor(key));
  return colors.get(key);
};

const Y = new THREE.Vector3(0, 1, 0);
const _t = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _fm = new THREE.Matrix4();
const _fr = new THREE.Matrix4();
const _pm = new THREE.Matrix4();
// S1b: what the neighbourhood can use (people sit, wait, play, come out of).
// model name -> [kind, anchors to publish ({ name: [anchor in the model, else fallback local point] })]
const PLACE = {
  prop_bench: ['bench', { seat: [[-0.45, 0.45, 0.05], [0.45, 0.45, 0.05]] }],
  prop_bus_stop: ['bus_stop', { seat: [[0, 0.45, -0.35]], wait: [[0.6, 0, 0.9]] }],
  prop_sprinkler: ['sprinkler', {}],
  prop_doghouse: ['doghouse', { door: [[0, 0, 0.8]] }],
  prop_porch_swing: ['porch_swing', { seat: [[-0.4, 0.5, 0.1], [0.4, 0.5, 0.1]] }],
  prop_lawn_chair: ['lawn_chair', { seat: [[0, 0.4, 0.05]] }],
  prop_picnic_table: ['bench', { seat: [[0, 0.45, 0.62], [0, 0.45, -0.62]] }],
  prop_garage_a: ['garage_door', { door: [[0, 0, 3.6]] }],
};
const _pv = new THREE.Vector3();
const _pq = new THREE.Vector3();
const _wm = new THREE.Matrix4();
const _lp = new THREE.Vector3(); // B3
const LAMP_OFF = { M_Emit: new THREE.Color(0.05, 0.05, 0.06) }; // B3: a dead streetlight's bulb

/** out = base * T(x, y, z) * Ry(ry) * S(sx, sy, sz) */
function local(out, base, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) {
  _q.setFromAxisAngle(Y, ry);
  _t.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
  return out.multiplyMatrices(base, _t);
}

/** The slot frame of side `side` at world z. */
export function slotMatrix(out, side, z) {
  _q.setFromAxisAngle(Y, side > 0 ? -Math.PI / 2 : Math.PI / 2);
  return out.compose(_p.set(side * LOT_LINE, KERB_H, z), _q, _s.set(1, 1, 1));
}

const bake = (g, m) => {
  const c = g.clone();
  c.applyMatrix4(m);
  c.userData.gbShared = true;
  return c;
};
const mapParts = (parts, fn) => Object.fromEntries(Object.entries(parts).map(([k, g]) => [k, fn(g)]));

// StreetLights' porch hash (B3), mirrored so a customer's porch light can be
// nudged to one that is on. If StreetLights changes, the nudge simply misses.
const lampHash = (x, y, z) => {
  const s = Math.sin(x * 12.9898 + y * 3.1 * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

export class Scenery {
  constructor(root, assets) {
    this.root = root;
    this.assets = assets;
    this.batcher = new Batcher(root, litGlass());
    this.models = new Map(); // name -> { span, anchors, box, lod1, nodes, nodeMats, vars, size, glow }
    this.ready = false;
    this._liveRows = new Set(); // S1b: rows whose places are published
    this.pz = 0;
    this.emit = 0;
    this.twoSided = false;
    this._flags = [];
    this._m = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
    this.SET = SET;
    this.poles = new Poles(this);
    this.tier = 'high';
    this.clutter = CLUTTER.high;
    this.smallDist = SMALL.high;
    this._show = null;
  }

  /** Building names the plan may use (loaded GLBs with a porch). */
  buildings() {
    this.prepare();
    this._buildings ??= [...this.models.keys()].filter((n) => /^(house_|apt_|shop_|bldg_)/.test(n) && this.models.get(n).anchors.porch);
    return this._buildings;
  }

  /** One-slot buildings (the far row borrows them at lod1). */
  /** A house of `district` for far rows / side streets: the plan's district weights over the single-lot houses. */
  districtHouse(district, t) {
    const heroes = this.heroes();
    const w = DISTRICTS?.[district];
    if (!w) return pick(heroes, t);
    let total = 0;
    for (const [n, v] of Object.entries(w)) if (heroes.includes(n)) total += v;
    if (!total) return pick(heroes, t);
    let x = t * total;
    for (const [n, v] of Object.entries(w)) if (heroes.includes(n) && (x -= v) < 0) return n;
    return pick(heroes, t);
  }

  heroes() {
    this._heroes ??= this.buildings().filter((n) => this.lotsOf(n) === 1 && /^house_/.test(n));
    return this._heroes;
  }

  lotsOf(name) {
    return this.models.get(name)?.span ?? 1;
  }

  /** Catalogue size [w, h, d] of a model (metres; 1 m cube if unknown). */
  size(name) {
    return this.models.get(name)?.size ?? [1, 1, 1];
  }

  // Register every model and procedural piece with the batcher, once.
  prepare() {
    if (this.ready) return;
    this.ready = true;
    const A = this.assets;
    const b = this.batcher;
    const defineModel = (name, mirror) => {
      const info = A.info(name);
      const rec = { span: info?.lots ?? 1, anchors: {}, box: null, lod1: false, nodes: [[], []], nodeMats: {}, vars: [], size: info?.size ?? [1, 1, 1], glow: [] };
      const glass = /^(house_|apt_|shop_|bldg_|far_)/.test(name); // B3: windows light up at night
      for (const lod of [0, 1]) {
        const ex = extract(A, name, lod);
        if (!ex) continue;
        if (lod === 1) rec.lod1 = true;
        const baked = {};
        for (const [node, { matrix, parts }] of Object.entries(ex.nodes)) {
          baked[node] = mapParts(parts, (g) => bake(g, matrix));
          if (lod === 0) rec.nodeMats[node] = matrix.clone();
          if (lod === 0 && node.startsWith('var_')) rec.vars.push(node);
        }
        if (lod === 0) {
          // the footprint and decks are measured with every part shown (as the plan always saw them)
          const all = { ...ex.body };
          let n = 0;
          for (const parts of Object.values(baked)) for (const [k, g] of Object.entries(parts)) all[`${k}_${n++}`] = g;
          rec.box = measure(all);
          rec.all0 = all;
        }
        for (const v of mirror ? ['n', 'm'] : ['n']) {
          const fix = v === 'm' ? mirrorGeometry : (g) => g;
          b.define(`${name}|${lod}|${v}`, mapParts(ex.body, fix), { glass });
          for (const [node, parts] of Object.entries(baked)) {
            b.define(`${name}|${lod}|${v}|${node}`, mapParts(parts, fix), { lit: node.startsWith('window_pane'), glass });
            if (v === 'n') rec.nodes[lod].push(node);
          }
        }
      }
      if (!rec.box) return;
      const inst = A.instance(name);
      rec.anchors = inst.userData.gb.anchors;
      // B3/S1b: glowing sign / lamp nodes, for night lights
      inst.updateMatrixWorld(true);
      for (const [k, o] of Object.entries(inst.userData.gb.nodes ?? {})) if (k.startsWith('glow_') && o?.getWorldPosition) rec.glow.push(o.getWorldPosition(new THREE.Vector3()));
      rec.decks = {};
      for (const k of ['porch', 'porch_2']) if (rec.anchors[k]) rec.decks[k] = deckBox(rec.all0, rec.anchors[k]);
      delete rec.all0;
      this.models.set(name, rec);
    };
    for (const n of [...A.list('house_'), ...A.list('apt_'), ...A.list('shop_'), ...A.list('bldg_')]) defineModel(n, true);
    for (const n of [...FAR, ...A.list('prop_'), ...A.list('tree_'), ...A.list('veh_')]) if (A.has(n) && !SKIP.test(n) && !this.models.has(n)) defineModel(n, false);
    for (const [name, def] of Object.entries(proceduralKit())) {
      const { flat, ...parts } = def;
      b.define(`p:${name}`, parts, { flat: !!flat });
    }
    b.build();
  }

  /** S1b diagnostics: per district, what the dressing placed and what it had to throw away (and why). */
  dressStat(d = '?') {
    const all = (this.dressStats ??= {});
    return (all[d] ??= { lots: 0, placed: 0, fill: 0, rej: {}, tells: { ok: 0, fail: 0 }, failed: {}, kinds: {}, shown: [0, 0, 0, 0, 0] });
  }

  begin(emit, { twoSided = false } = {}) {
    streetLights.clear(); // B3
    this.emit = emit;
    this.twoSided = twoSided;
    this._flags.length = 0;
    // The quality tier decides how much small clutter is placed and how far:
    // the Quality given by setQuality() (Game), else the harness's
    // window.__game (debug builds only), else detected.
    const q = this._quality ?? globalThis.__game?.quality ?? null;
    let tier = 'high';
    try {
      tier = q?.tier ?? detectTier();
    } catch {
      tier = 'high';
    }
    this._setTier(tier);
    this._follow(q);
  }

  /** Z2: the game's Quality (tier, onChange): Settings and the runtime step-down reach the street clutter. */
  setQuality(q) {
    this._quality = q ?? null;
    if (q?.tier) this._setTier(q.tier);
    this._follow(q);
  }

  // follow the tier when it steps down (or back up) mid-ride
  _follow(q) {
    if (!q?.onChange || this._q === q) return;
    this._offQ?.();
    this._q = q;
    const off = q.onChange(() => this._setTier(q.tier));
    this._offQ = typeof off === 'function' ? off : null;
  }

  _setTier(tier) {
    this.tier = CLUTTER[tier] != null ? tier : 'high';
    this.clutter = CLUTTER[this.tier];
    this.smallDist = SMALL[this.tier];
  }

  // ---------------------------------------------------------------- placing

  _track(row, item, { small = false, z = 0, near } = {}) {
    if (!item) return null;
    row.items.push(item);
    if (small) this._trackSmall(row, item, z, near);
    return item;
  }

  /** A procedural piece or a single-lod prop. opts: paint, tint, small, near (cull distance) */
  put(row, key, M, { paint = null, tint = null, small = false, near } = {}) {
    if (near === 0) return null;
    return this._track(row, this.batcher.add(key, M, paint, tint), { small, z: M.elements[14], near });
  }

  /**
   * A model with lod0/lod1 swapped at `dist` metres ahead of the rider.
   * opts: paint, tint, mirror, lit (feature window glows), lod: 0|1 forced, dist,
   * small (hide beyond `near` m, default the tier's small distance),
   * vars (Set of `var_*` parts to show; none by default),
   * pose ({ [node]: { sy, ry, ty } } moves a split node about its pivot).
   */
  model(row, name, M, { paint = null, tint = null, mirror = false, lit = false, lod = null, dist = LOD_NEAR, small = false, near, vars = null, pose = null } = {}) {
    const rec = this.models.get(name);
    if (!rec || near === 0) return null;
    const v = mirror ? 'm' : 'n';
    const make = (l) => {
      const out = [];
      const add = (key, Mx = M) => {
        const it = this.batcher.add(key, Mx, paint, tint);
        if (it) {
          row.items.push(it);
          out.push(it);
        }
      };
      add(`${name}|${l}|${v}`);
      for (const node of rec.nodes[l]) {
        if (node.startsWith('var_') && !vars?.has(node)) continue;
        const ps = pose?.[node];
        add(`${name}|${l}|${v}|${node}${lit && node.startsWith('window_pane') ? '#lit' : ''}`, ps ? this._posed(M, rec.nodeMats[node], ps) : M);
      }
      return out;
    };
    const z = M.elements[14];
    if (PLACE[name] && row.places) this._place(row, PLACE[name], M, rec, pose);
    if (lod != null || !rec.lod1) {
      const items = make(rec.lod1 ? lod : 0);
      if (small) for (const it of items) this._trackSmall(row, it, z, near);
      return items;
    }
    const entry = { z, dist: small ? Math.min(dist, near ?? this.smallDist) : dist, near: make(0), far: make(1), isNear: true };
    row.lods.push(entry);
    this._applyLod(entry, this.pz - z < entry.dist);
    return entry.near;
  }

  /**
   * Publish a placed thing for the neighbourhood (S1b places): world position,
   * yaw (the model's +z, its front, as atan2(x, z) in world), side, the plan
   * parcel it stands on (match a lot by lot.parcel), and world anchors.
   */
  _place(row, [kind, anchors], M, rec, pose) {
    const e = M.elements;
    const place = { kind, position: new THREE.Vector3(e[12], e[13], e[14]), yaw: Math.atan2(e[8], e[10]), side: Math.sign(e[12]) || 1, parcel: this._curParcel ?? null, open: pose?.door_roll ? +(1 - pose.door_roll.sy).toFixed(2) : undefined };
    for (const [a, fallback] of Object.entries(anchors)) {
      const own = rec.anchors?.[a];
      const pts = own ? [[own.x, own.y, own.z]] : fallback;
      place[a] = pts.map((p) => _pv.set(p[0], p[1], p[2]).applyMatrix4(M).clone());
    }
    row.places.push(place);
  }

  /** Everything published by the rows that are live now (see _place; doors from _lot). */
  get places() {
    const out = [];
    for (const r of this._liveRows) out.push(...r.places);
    return out;
  }

  /** M * N * pose * N^-1: a split node moved about its pivot N (model frame). */
  _posed(M, N, ps) {
    if (!N) return M;
    _pm.identity();
    if (ps.ry) _pm.makeRotationY(ps.ry);
    if (ps.sy != null) _pm.scale(_s.set(1, ps.sy, 1));
    if (ps.ty) _pm.setPosition(0, ps.ty, 0);
    _fm.multiplyMatrices(M, N).multiply(_pm);
    _fr.copy(N).invert();
    return _fm.multiply(_fr);
  }

  _trackSmall(row, item, z, near) {
    const d = near ?? this.smallDist;
    row.small.push({ z, item, d });
    if (this.pz - z >= d) this.batcher.setVisible(item, false);
  }

  _applyLod(e, isNear) {
    e.isNear = isNear;
    for (const it of e.near) this.batcher.setVisible(it, isNear);
    for (const it of e.far) this.batcher.setVisible(it, !isNear);
  }

  /** Swap lods / hide small dressing as the rider moves. */
  updateLod(rows, pz) {
    this.pz = pz;
    const b = this.batcher;
    for (const row of rows) {
      for (const e of row.lods) {
        const isNear = pz - e.z < e.dist;
        if (isNear !== e.isNear) this._applyLod(e, isNear);
      }
      for (const s of row.small) {
        const v = pz - s.z < s.d;
        if (v !== s.item.visible) b.setVisible(s.item, v);
      }
    }
  }

  /** A wire (power line, cable, service drop) from world a to world b, sagging `k` x its length. */
  wire(row, key, a, b, k) {
    const len = a.distanceTo(b);
    if (len < 0.5) return null;
    return this.put(row, `p:${key}_${sagIndex(len * k)}`, wireMatrix(_wm, a, b));
  }

  /** Where a service drop meets building parcel p (world), or null. */
  dropPoint(p, poleZ) {
    const L = this.layout(p);
    if (!L.m?.box) return null;
    const box = L.m.box;
    const footMin = L.mir > 0 ? box.minX : -box.maxX;
    const footMax = L.mir > 0 ? box.maxX : -box.minX;
    // toward the pole along the street, inside the footprint
    const toPole = (poleZ - p.originZ) * p.side;
    const x = Math.min(footMax - 0.8, Math.max(footMin + 0.8, toPole));
    const f = box.front((x - 0.3) * L.mir, (x + 0.3) * L.mir);
    if (f === -Infinity) return null;
    const y = Math.min(5.4, Math.max(3.0, (box.h ?? 6) * 0.5));
    const PF = slotMatrix(this._m[3], p.side, p.originZ);
    return new THREE.Vector3(x, y, f - L.setback - 1.8).applyMatrix4(PF);
  }

  /** Throw-protection zones (world z, max height) around a parcel. */
  throwSpans(ctx) {
    const { plan, p } = ctx;
    return spansAround(plan, p.side, Math.max(p.z0, p.originZ ?? p.z0) + 10, Math.min(p.z1, p.originZ ?? p.z1) - 10).zones;
  }

  // Mailbox flags raised on a bullseye: a quarter turn about the flag's pivot
  // with an overshoot, on the batched instance.
  _raiseFlag(f) {
    if (!f.item.entries.length) return null;
    if (!f.raised) {
      f.raised = true;
      f.t = 0;
      this._flags.push(f);
    }
    const slot = this.models.get(f.name)?.anchors?.slot;
    return slot ? slot.clone().applyMatrix4(f.M) : new THREE.Vector3(0, 1.1, 0).applyMatrix4(f.M);
  }

  /** Animate raised flags (dt in seconds). */
  tick(dt) {
    if (!this._flags.length) return;
    for (let i = this._flags.length - 1; i >= 0; i--) {
      const f = this._flags[i];
      const N = this.models.get(f.name)?.nodeMats?.flag;
      f.t += dt;
      const k = Math.min(1, f.t / FLAG_T);
      const e = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
      if (f.item.entries.length && N) {
        _fr.makeRotationX((-Math.PI / 2) * e);
        _fm.multiplyMatrices(f.M, N).multiply(_fr);
        _fr.copy(N).invert();
        _fm.multiply(_fr);
        this.batcher.setMatrix(f.item, _fm);
      }
      if (k >= 1 || !f.item.entries.length) this._flags.splice(i, 1);
    }
  }

  release(row) {
    this._liveRows.delete(row);
    if (row.places) row.places.length = 0;
    for (const it of row.items) this.batcher.remove(it);
    row.items.length = 0;
    row.lods.length = 0;
    row.small.length = 0;
  }

  reset() {
    this._liveRows.clear();
    this.batcher.reset();
    this._flags.length = 0;
    this._show = null;
  }

  dispose() {
    this._offQ?.();
    this._offQ = null;
    this._q = null;
    this.batcher.dispose();
  }

  // ---------------------------------------------------------------- layout

  /** How a building parcel's model sits in its parcel frame (cached on the parcel). */
  layout(p) {
    if (p._L) return p._L;
    const m = this.models.get(p.model);
    const mir = p.mirror ? -1 : 1;
    const Bs = local(new THREE.Matrix4(), new THREE.Matrix4(), 0, 0, -p.setback, p.yaw);
    p._L = { p, m, mir, Bs, setback: p.setback };
    return p._L;
  }

  /** Anchor `name` of the building in its parcel frame (Vector3, new), or null. */
  anchorIn(L, name) {
    const a = L.m.anchors[name];
    if (!a) return null;
    return new THREE.Vector3(a.x * L.mir, a.y, a.z).applyMatrix4(L.Bs);
  }

  // ---------------------------------------------------------------- rows

  /**
   * Realise row i of the plan into `row` ({ items, lods, small, cullZ }).
   * Returns lot descriptors for Lots: [{ side, z, deliverable, porch, mailbox, window, frame, ... }].
   */
  realize(plan, i, row, session) {
    if (this.poles.plan !== plan) this.poles.begin(plan);
    row.places ??= [];
    this._liveRows.add(row);
    const out = [];
    const pr = plan.row(i);
    for (const side of [-1, 1]) {
      const SL = slotMatrix(new THREE.Matrix4(), side, pr.z);
      const R = new Rng(((plan.seed ?? 1) + i * 7919) ^ (side > 0 ? 0x5bd1e995 : 0x27d4eb2d));
      const ctx = { plan, i, side, SL, R, row, pr };
      if (pr.rail) {
        this._rail(ctx);
        continue;
      }
      const cross = pr.cross === 'both' || pr.cross === side;
      if (cross) this._cross(ctx);
      for (const p of pr.parcels[side]) {
        if (p._placed === session) continue;
        p._placed = session;
        const PF = slotMatrix(new THREE.Matrix4(), side, p.kind === 'building' ? p.originZ : (p.z0 + p.z1) / 2);
        const pctx = { ...ctx, p, SL: PF, R: new Rng(p.seed ^ 0x2545f491) };
        row.cullZ = Math.min(row.cullZ, p.z1);
        this._curParcel = p;
        if (p.kind === 'building') {
          const L = this.layout(p);
          if (!L.m) continue;
          const hh = (p._hh ??= household(p));
          p._vars ??= chooseVariants(p.model, L.m.vars, hh, p.seed ^ 0x3c6ef372);
          this._building(pctx, L, hh);
          for (const u of p.units) out.push(this._lot(pctx, L, u, hh));
          dressBuilding(this, pctx, L, hh);
        } else if (p.kind === 'park') this._park(pctx);
        else if (p.kind === 'empty') this._empty(pctx);
        else if (p.kind === 'alley') this._alley(pctx);
        else this._garden(pctx);
        this._curParcel = null;
      }
      this.poles.realize(ctx);
      if (!cross) {
        dressStrip(this, ctx, this.poles);
        this._backRow(ctx);
      }
    }
    return out;
  }

  _paint(s) {
    const [A, B] = s.scheme;
    return { A: pc(A), B: pc(B), C: pc(s.roof) };
  }

  /** A parcel's extent along the street in its own frame: [lo, hi] local x. */
  _extent(p, frameZ) {
    const a = (p.z0 - frameZ) * p.side;
    const b = (p.z1 - frameZ) * p.side;
    return [Math.min(a, b), Math.max(a, b)];
  }

  _building(ctx, L, hh) {
    const { row, SL, R, p } = ctx;
    const M = this._m[0];
    M.multiplyMatrices(SL, L.Bs);
    // Z2: the mirror world (L6): now and then a house leans, back off the
    // street and sideways like a drunk, its foot on the ground (a shear: the
    // lot, porch target and anchors do not move)
    if (ctx.plan?.bizarro && hash(p.seed >>> 0, 0xb12) < 0.3 && p.span !== 2) {
      const h = hash(p.seed >>> 0, 0xb13);
      _fr.makeShear(0, 0, (h < 0.5 ? -1 : 1) * (0.05 + (h % 0.5) * 0.08), -(0.02 + (h % 0.25) * 0.12), 0, 0);
      M.multiply(_fr);
    }
    const lit = this.emit > 0.5 && !hh.night.dark && R.random() < 0.65;
    this.model(row, p.model, M, { paint: this._paint(p), mirror: L.mir < 0, lit, vars: p._vars });
    // shop signs and lamps that glow at night light the pavement too
    if (this.emit > 0.3 && L.m.glow.length && !hh.night.dark) {
      for (const g of L.m.glow.slice(0, 2)) {
        _lp.set(g.x * L.mir, g.y, g.z).applyMatrix4(M);
        streetLights.add('porch', _lp.x, _lp.y, _lp.z);
      }
    }
  }

  // One entrance of a building: its order target (the porch, or the front
  // landing of a deep-set house), mailbox, window and porch light.
  _lot(ctx, L, u, hh) {
    const { side, SL, p, row } = ctx;
    const set = SET[u.set];
    const world = (v) => (v ? v.clone().applyMatrix4(SL) : null);
    const house = this.anchorIn(L, set.porch);
    const target = p.deep ? new THREE.Vector3(house.x, LANDING_Y, LANDING_Z) : house;
    const win = this.anchorIn(L, set.window) ?? target;
    const mb = this.anchorIn(L, set.mailbox);
    const deliverable = !!u.order;
    let mailbox = null;
    let raiseFlag;
    // (Z2: a shop or a garage has its letter slot in the door, no suburban
    // post mailbox on a commercial sidewalk)
    if (p.deliverable && mb && !/^(shop_|bldg_garage)/.test(p.model)) {
      // The mailbox post stands in the park strip whatever the setback; the
      // household's own kind (post, brick pillar, letterbox), its trim colour.
      let name = `prop_mailbox_${hh?.mailbox ?? 'a'}`;
      if (!this.models.has(name)) name = 'prop_mailbox_a';
      const M = local(new THREE.Matrix4(), SL, mb.x, 0, STRIP);
      const paint = { B: pc(p.scheme[1]) };
      this.put(row, `${name}|0|n`, M, { paint });
      const flag = this.put(row, `${name}|0|n|flag`, M, { paint });
      if (deliverable) {
        mailbox = new THREE.Vector3(mb.x, 0, STRIP).applyMatrix4(SL);
        if (flag) {
          const f = { item: flag, M, raised: false, t: 0, name };
          raiseFlag = () => this._raiseFlag(f);
        }
      }
    }
    if (this.emit > 0.3 && !hh?.night.dark) {
      const pl = this.anchorIn(L, set.porchlight);
      if (pl) this._porchLamp(row, local(this._m[1], SL, pl.x, pl.y, pl.z), deliverable); // B3; a customer leaves it on
    }
    // The deck around the target, as world half-extents (+ centre).
    let porchHalf = null;
    let porchCenter = null;
    if (deliverable) {
      if (p.deep) {
        porchHalf = { x: 0.5, z: 0.95 };
        porchCenter = world(new THREE.Vector3(house.x, LANDING_Y, -0.91));
      } else {
        const deck = L.m.decks?.[set.porch];
        if (deck) {
          porchHalf = { x: +((deck.maxZ - deck.minZ) / 2).toFixed(2), z: +((deck.maxX - deck.minX) / 2).toFixed(2) };
          porchCenter = world(new THREE.Vector3(((deck.minX + deck.maxX) / 2) * L.mir, house.y, (deck.minZ + deck.maxZ) / 2).applyMatrix4(L.Bs));
        }
      }
    }
    const porchW = world(target);
    // S1b place: the entrance (someone comes out to the customer's porch)
    if (row.places) {
      const e = SL.elements;
      row.places.push({ kind: 'door', position: world(house), yaw: Math.atan2(e[8], e[10]), side, parcel: p, unit: u, deliverable });
    }
    return {
      side,
      z: porchW.z,
      deliverable,
      porchHalf,
      porchCenter,
      porch: deliverable ? porchW : null,
      mailbox,
      window: world(win),
      frame: slotMatrix(new THREE.Matrix4(), side, porchW.z),
      model: p.model,
      span: p.span,
      raiseFlag,
      parcel: p, // S1b: the plan parcel and unit this lot is (no need to match by position)
      unit: u,
    };
  }

  /**
   * A tree. kind: model name (default: a yard species); scale; dist (lod1
   * beyond); grate (a city tree pit). Each tree gets a slight tint of its own.
   */
  _tree(ctx, x, z, { dist = LOD_NEAR, scale = 1, kind = null, grate = false } = {}) {
    const { row, SL, R } = ctx;
    if (grate) this.put(row, 'p:grate', local(this._m[2], SL, x, 0, z, 0), { small: true });
    const name = kind && this.models.has(kind) ? kind : treeFor(null, R.random(), 'yard');
    if (!this.models.has(name)) return;
    const t = R.random();
    let tint = t < 0.12 ? TREE_TINTS.autumn : t < 0.4 ? TREE_TINTS.light : t < 0.6 ? TREE_TINTS.dark : null;
    // Z2: in the mirror world some trees grow candy-coloured
    if (ctx.plan?.bizarro && t > 0.55) tint = t < 0.72 ? TREE_TINTS.lilac : t < 0.86 ? TREE_TINTS.pink : TREE_TINTS.teal;
    const lean = name === 'tree_stump' ? 0 : R.random() * 6.28;
    this.model(row, name, local(this._m[2], SL, x, 0, z, lean, scale), { dist: Math.min(dist, name === 'tree_stump' ? 50 : dist), tint });
  }

  // The far row: the next street's houses, their trees, beyond our back fences.
  _backRow(ctx) {
    const { plan, i, side, row, SL, R, pr } = ctx;
    const M = this._m[1];
    const edge = this._crossEdge(plan, i, side);
    const railNear = [i - 1, i + 1].some((j) => j >= 0 && plan.row(j).rail);
    // the deepest back fence of the parcels around this row
    let deepest = BACK;
    for (const p of plan.parcelsIn(side, pr.z + HALF, pr.z - HALF)) if (p.kind === 'building') deepest = Math.min(deepest, -(p.setback + p.depth) - 2.5);
    let flag = false;
    for (const p of plan.parcelsIn(side, pr.z + HALF, pr.z - HALF)) if (p.kind === 'alley' && p.flag) flag = true;
    // The next street's houses, backs to us: one every row (the district's
    // kind: apartments only behind city blocks), STYLES paint.
    const cls = districtClass(pr.district);
    const cityish = cls === 'city' || cls === 'urban';
    const farName = (u) => {
      if (cityish) return u < 0.4 ? 'far_apt_a' : u < 0.7 ? 'far_house_b' : this.districtHouse(pr.district, (u - 0.7) / 0.3);
      return u < 0.35 ? 'far_house_a' : u < 0.7 ? 'far_house_b' : this.districtHouse(pr.district, (u - 0.7) / 0.3);
    };
    const farPaint = (name) => {
      const st = STYLES[name] ?? STYLES.far_house_a;
      const [A, B] = pick(st.schemes, R.random());
      return { A: pc(A), B: pc(B), C: pc(`roof.${pick(st.roofs, R.random())}`) };
    };
    const farHouse = (name, x, z, lodAlways) => {
      if (!this.models.has(name)) name = 'far_house_a';
      this.model(row, name, local(M, SL, x, 0, z, Math.PI + (R.random() - 0.5) * 0.12), { paint: farPaint(name), mirror: R.random() < 0.5 && name.startsWith('house_'), lod: lodAlways ? 1 : null, dist: LOD_BACK });
      return this.models.get(name)?.size?.[2] ?? 9;
    };
    if (!edge && !railNear && !flag) {
      const name = farName(R.random());
      const z = Math.min(-24, deepest - 8) - R.random() * (name === 'far_apt_a' ? 3 : 6);
      const x = (R.random() - 0.5) * (name === 'far_apt_a' ? 1 : 3);
      const d = farHouse(name, x, z, true);
      // their back yards toward ours: a fence line, a shed or garage, a tree
      const theirBack = z + d / 2 + 0.5;
      const zf = (deepest + theirBack) / 2;
      if (theirBack - deepest < -3) {
        const kind = R.random();
        for (let fx = -HALF + 1; fx < HALF; fx += 2.0) {
          if (kind < 0.55) this.put(row, 'p:fence_privacy', local(M, SL, fx, 0, zf, 0), { small: true, near: LOD_BACK + 20 });
          else if (kind < 0.85) this.model(row, 'prop_fence_chainlink_2m', local(M, SL, fx + 0.02, 0, zf, 0), { small: true, near: LOD_BACK + 20 });
        }
        const sx = (R.random() < 0.5 ? -1 : 1) * (4.5 + R.random() * 2);
        if (R.random() < 0.45 && this.models.has('prop_shed_a')) this.model(row, 'prop_shed_a', local(M, SL, sx, 0, (zf + theirBack) / 2, Math.PI + (R.random() - 0.5) * 0.2), { small: true, near: LOD_BACK + 20, paint: { A: pc(pick(['siding.barn', 'siding.sage', 'siding.chalk', 'siding.olive', 'siding.greige'], R.random())), C: pc('roof.charcoal') } });
        else if (R.random() < 0.5 && this.models.has('prop_garage_a')) this.model(row, 'prop_garage_a', local(M, SL, sx, 0, (zf + theirBack) / 2 - 1, (R.random() - 0.5) * 0.1), { small: true, near: LOD_BACK + 20, paint: { A: pc(pick(['siding.chalk', 'siding.greige', 'siding.barn', 'siding.bone'], R.random())), C: pc('roof.charcoal') } });
        if (R.random() < 0.6) this._tree(ctx, -sx * (0.6 + R.random() * 0.4), zf - 1.5 - R.random() * 2, { dist: LOD_BACK, scale: 0.9 + R.random() * 0.4, kind: treeFor(null, R.random(), 'back') });
      }
      // and the street after that, where the fog starts to take it
      if (R.random() < 0.75) farHouse(farName(R.random()), (R.random() - 0.5) * 4, z - 24 - R.random() * 6, true);
    }
    // Tree clumps between and behind.
    if (this.models.has('far_tree_clump')) {
      this.model(row, 'far_tree_clump', local(M, SL, (R.random() - 0.5) * (railNear ? 4 : 10), 0, -44 - R.random() * 14, R.random() * 6.28, 0.9 + R.random() * 0.5));
      if (R.random() < 0.5 && !edge && !railNear) this.model(row, 'far_tree_clump', local(M, SL, (R.random() < 0.5 ? -1 : 1) * 7, 0, Math.min(-27, deepest - 9) - R.random() * 6, R.random() * 6.28, 0.7 + R.random() * 0.3));
    }
    if (edge) this._tree(ctx, -edge * 3, -26 - R.random() * 6, { dist: LOD_BACK, scale: 1.1, kind: R.random() < 0.5 ? 'tree_oak_b' : 'tree_cypress_a' });
  }

  // Which edge (+1/-1 in slot-local x) of row i borders a cross street on this side, or 0.
  _crossEdge(plan, i, side) {
    const nx = side > 0 ? -1 : 1; // sign of local x toward row i+1
    const c = (r) => r && (r.cross === 'both' || r.cross === side);
    if (c(plan.row(i + 1))) return nx;
    if (i > 0 && c(plan.row(i - 1))) return -nx;
    return 0;
  }

  // A pocket park: path, benches, trees, hedges, a bed and a sandbox.
  _park(ctx) {
    const { row, SL, R, p } = ctx;
    const M = this._m[1];
    const w = p.z0 - p.z1;
    const hw = w / 2;
    const cz = -8.5;
    this.put(row, 'p:slab_walk', local(M, SL, 0, 0, cz / 2, 0, 1.4, 1, -cz - 1.5));
    this.put(row, 'p:slab_walk', local(M, SL, 0, 0, cz - 0.5, 0, 4.5, 1, 4.5));
    const bench = this.models.has('prop_bench');
    for (const sgn of [-1, 1]) {
      if (bench) this.model(row, 'prop_bench', local(M, SL, sgn * 3.0, 0, cz - 0.5, -sgn * Math.PI / 2), { small: true });
      else this.put(row, 'p:bench', local(M, SL, sgn * 3.0, 0, cz - 0.5, -sgn * Math.PI / 2), { small: true });
      if (hw > 4.2) this._tree(ctx, sgn * Math.min(hw - 1, 4.2 + R.random() * 1.2), -3.5 - R.random() * 2, { scale: 1 + R.random() * 0.3, kind: pick(['tree_oak_b', 'tree_maple_a', 'tree_birch_a', 'tree_dogwood_a'], R.random()) });
      this._tree(ctx, sgn * (2.5 + R.random() * Math.max(0.5, hw - 3.5)), -13 - R.random() * 2, { dist: LOD_BACK, scale: 1.1 + R.random() * 0.3, kind: pick(['tree_oak_b', 'tree_oak_a', 'tree_pine_a', 'tree_maple_a'], R.random()) });
      for (let x = sgn * 1.9; Math.abs(x) < hw - 0.9; x += sgn * 2) this.model(row, 'prop_hedge_2m', local(M, SL, x, 0, -0.35, 0, 1, 0.65 + R.random() * 0.1, 1), { small: true });
    }
    this.put(row, `p:bed_${R.int(3)}`, local(M, SL, 0, 0, cz - 3.4, 0), { small: true });
    if (this.models.has('prop_trash_can_public')) this.model(row, 'prop_trash_can_public', local(M, SL, 1.3, 0, cz + 1.5, 0), { small: true });
    if (R.random() < 0.6 && hw > 5.5) this.put(row, 'p:sandbox', local(M, SL, (R.random() < 0.5 ? -1 : 1) * (hw - 2.4), 0, -11, 0.2), { small: true });
    this.put(row, `p:bare_${R.int(3)}`, local(M, SL, (R.random() - 0.5) * 3, 0.006, cz + 1.5, R.random() * 6, 1.2, 1, 0.8), { small: true });
    this._backYard(ctx, BACK, -hw, hw, 0);
  }

  // A vacant lot: dry grass, a broken fence, a sign, weeds, a stump.
  _empty(ctx) {
    const { row, SL, R, p } = ctx;
    const M = this._m[1];
    const w = p.z0 - p.z1;
    const hw = w / 2;
    this.put(row, 'p:patch_dry', local(M, SL, 0, 0.005, -7.5, 0, w - 0.8, 1, 14));
    for (let c = -hw + 1.05; c <= hw - 1; c += 2.04) {
      if (R.random() < 0.6) this.model(row, 'prop_fence_chainlink_2m', local(M, SL, c, 0, -0.12, (R.random() - 0.5) * 0.08), { small: true });
      else this.model(row, 'prop_fence_post', local(M, SL, c - 1.02, 0, -0.12, 0), { small: true });
    }
    if (this.models.has('prop_yard_sign')) this.model(row, 'prop_yard_sign', local(M, SL, (R.random() - 0.5) * (w - 6), 0, -1.6, (R.random() - 0.5) * 0.3), { small: true, paint: { A: pc(pick(['hazard.red', 'door.navy', 'trim.forest'], R.random())) } });
    else this.put(row, 'p:yard_sign', local(M, SL, (R.random() - 0.5) * (w - 6), 0, -1.6, (R.random() - 0.5) * 0.3), { small: true });
    for (let k = 0; k < 4; k++) this.model(row, pick(['prop_weeds_a', 'prop_bush_d', 'prop_weeds_a', 'prop_bush_b'], R.random()), local(M, SL, (R.random() - 0.5) * (w - 3), 0, -3 - R.random() * 10, R.random() * 6, 0.9 + R.random() * 0.6), { small: true });
    for (let k = 0; k < 3; k++) this.put(row, 'p:tufts', local(M, SL, (R.random() - 0.5) * (w - 3), 0, -2.5 - R.random() * 9, R.random() * 6, 0.8 + R.random() * 0.5), { small: true });
    if (R.random() < 0.5) this.put(row, 'p:dirt', local(M, SL, (R.random() - 0.5) * (w - 4), 0.008, -6 - R.random() * 4, R.random() * 6, 1.4, 1, 1.0), { small: true });
    if (R.random() < 0.7) this._tree(ctx, (R.random() - 0.5) * (w - 6), -11 - R.random() * 3, { dist: LOD_BACK, scale: 1.2, kind: R.random() < 0.4 ? 'tree_stump' : 'tree_oak_b' });
    if (R.random() < 0.4) this.model(row, 'prop_leaf_pile', local(M, SL, (R.random() - 0.5) * (w - 4), 0, -5 - R.random() * 5, R.random() * 6), { small: true });
    this._backYard(ctx, BACK, -hw, hw, 0);
  }

  // An alley: a gravel lane between two lots to the garages behind, a dumpster.
  _alley(ctx) {
    const { row, SL, R, p } = ctx;
    const M = this._m[1];
    const w = p.z0 - p.z1;
    const lane = Math.min(3.2, w - 0.6);
    this.put(row, 'p:apron', local(M, SL, 0, -KERB_H, 2.0, 0, lane, 1, 1));
    this.put(row, 'p:slab', local(M, SL, 0, 0, STRIP, 0, lane, 1, 0.8));
    const depth = p.lotDepth ?? 22;
    this.put(row, 'p:gravel', local(M, SL, 0, 0, p.flag ? -(depth - 6) / 2 : -9, 0, lane, 1, p.flag ? depth - 6 : 18));
    for (const sgn of [-1, 1]) for (let z = -2; z > -18; z -= 4) this.put(row, 'p:fence_rail', local(M, SL, sgn * (w / 2 - 0.1), 0, z, Math.PI / 2), { small: true });
    if (p.flag) {
      // a flag lot: the drive leads to a house standing behind the neighbours
      // (its own mailbox at the kerb, a car at the top of the drive)
      this._flagHouse(ctx, depth);
      this.model(row, 'prop_mailbox_a', local(M, SL, lane / 2 + 0.35, 0, STRIP, 0), { small: true, paint: { B: pc('trim.white') } });
      return;
    }
    if (this.models.has('prop_garage_a')) this.model(row, 'prop_garage_a', local(M, SL, 0, 0, -22, (R.random() - 0.5) * 0.06), { small: true, paint: { A: pc(pick(['siding.chalk', 'siding.barn', 'siding.greige', 'siding.olive', 'siding.cream'], R.random())), C: pc('roof.charcoal') }, pose: R.random() < 0.4 ? { door_roll: { sy: 0.3 } } : undefined });
    else this.put(row, `p:garage_${'abc'[R.int(3)]}`, local(M, SL, 0, 0, -21.5, (R.random() - 0.5) * 0.06), { small: true });
    if (R.random() < 0.55 && this.models.has('prop_dumpster') && w > 4.2) this.model(row, 'prop_dumpster', local(M, SL, (R.random() < 0.5 ? -1 : 1) * (lane / 2 - 0.75), 0, -7 - R.random() * 4, Math.PI / 2), { small: true, paint: { A: pc(pick(['trim.forest', 'door.navy', 'trim.grey'], R.random())) } });
    if (R.random() < 0.6) this.model(row, 'prop_bin_trash', local(M, SL, (R.random() < 0.5 ? -1 : 1) * (lane / 2 - 0.4), 0, -1.2, R.random()), { small: true });
    this.put(row, `p:oil_${R.int(3)}`, local(M, SL, (R.random() - 0.5) * 0.8, 0.03, -5 - R.random() * 6, R.random() * 6), { small: true });
  }

  // The house at the end of a flag-lot drive, `depth` behind the lot line:
  // a real house of the district (lod1 at a distance), STYLES paint.
  _flagHouse(ctx, depth) {
    const { row, SL, R, p } = ctx;
    const M = this._m[1];
    let name = this.districtHouse(p.district, hash(p.seed, 0xf1a9));
    if (!name || /rowhouse|shotgun|duplex/.test(name)) name = 'far_house_a';
    const st = STYLES[name] ?? STYLES.far_house_a;
    const [A, B] = pick(st.schemes, R.random());
    const paint = { A: pc(A), B: pc(B), C: pc(`roof.${pick(st.roofs, R.random())}`) };
    const rec = this.models.get(name);
    const front = rec?.box ? rec.box.maxZ : 4;
    const z = -depth + 4 + front * 0.2;
    this.model(row, name, local(M, SL, (R.random() - 0.5) * 2, 0, z - front, (R.random() - 0.5) * 0.1), { paint, mirror: R.random() < 0.5, dist: 45 });
    const car = pick(['veh_sedan', 'veh_wagon', 'veh_suv', 'veh_pickup_old', 'veh_compact'], R.random());
    if (this.models.has(car)) this.model(row, car, local(M, SL, 0, 0, z + 3.2, R.random() < 0.5 ? 0 : Math.PI), { small: true, paint: { A: pc(pick(['metal.aluminium', 'trim.navy', 'siding.oxblood', 'trim.grey', 'cloth.white'], R.random())) } });
  }

  // What is left beside a cross street or the rail corridor: a side garden.
  _garden(ctx) {
    const { row, SL, R, p } = ctx;
    const w = p.z0 - p.z1;
    if (w < 1.5) return;
    const hw = w / 2;
    const city = /main|city|downtown|commerc/.test(String(p.district));
    if (city && w > 4.5 && this.models.has('prop_bus_stop') && hash(p.seed, 0xb5) < 0.5) busStop(this, ctx, 0, -1.2);
    else if (w > 3.5 && R.random() < 0.8) this._tree(ctx, (R.random() - 0.5) * (w - 3), -2.5 - R.random() * 4, { scale: 0.85 + R.random() * 0.3, kind: pick(['tree_oak_b', 'tree_cypress_a', 'tree_maple_a', 'tree_birch_a', 'tree_dogwood_a'], R.random()) });
    for (let x = -hw + 1; x < hw - 0.6; x += 2.2) if (R.random() < 0.5) this.model(row, pick(['prop_bush_a', 'prop_bush_b', 'prop_bush_c', 'prop_bush_d'], R.random()), local(this._m[1], SL, x, 0, -0.9 - R.random(), R.random() * 6, 0.8 + R.random() * 0.4), { small: true });
    this._backYard(ctx, BACK, -hw, hw, 0);
  }

  // Back fence along [xa, xb] at `back`, a shed, back-yard trees (non-building parcels).
  _backYard(ctx, back, xa, xb, wall = -10) {
    const { row, SL, R } = ctx;
    const M = this._m[1];
    const t = R.random();
    if (t < 0.6) for (let x = xa + 1; x < xb; x += 2.0) this.put(row, 'p:fence_privacy', local(M, SL, x, 0, back, 0), { small: true });
    else if (t < 0.75) for (let x = xa + 1.04; x < xb; x += 2.07) this.model(row, 'prop_fence_picket_2m', local(M, SL, x, 0, back, Math.PI), { small: true });
    else if (t < 0.9) for (let x = xa + 1.02; x < xb - 0.2; x += 2.04) this.model(row, 'prop_fence_chainlink_2m', local(M, SL, x, 0, back, 0), { small: true });
    if (wall > back + 4.2 && xb - xa > 7 && R.random() < 0.45) {
      const x = R.random() < 0.5 ? xa + 2 + R.random() * 1.5 : xb - 2 - R.random() * 1.5;
      if (this.models.has('prop_shed_a')) this.model(row, 'prop_shed_a', local(M, SL, x, 0, back + 1.8, (R.random() - 0.5) * 0.2 + (R.random() < 0.5 ? 0 : Math.PI)), { small: true, paint: { A: pc(pick(['siding.barn', 'siding.sage', 'siding.chalk', 'siding.olive'], R.random())), C: pc('roof.charcoal') } });
      else this.put(row, `p:shed_${'abc'[R.int(3)]}`, local(M, SL, x, 0, back + 1.7, (R.random() - 0.5) * 0.2 + (R.random() < 0.5 ? 0 : Math.PI)), { small: true });
    }
    const n = Math.max(1, Math.round((xb - xa) / 9)) + (R.random() < 0.5 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const x = xa + 1 + R.random() * Math.max(0.5, xb - xa - 2);
      const z = wall > back + 5 && R.random() < 0.4 ? back + 3.5 - R.random() * 2 : back - 2 - R.random() * 4;
      this._tree(ctx, x, z, { dist: LOD_BACK, scale: 0.95 + R.random() * 0.45, kind: treeFor(null, R.random(), 'back') });
    }
  }

  // The rail corridor on one side: ballast is in the ground; here the
  // post-and-rail fences either side of the line, from the sidewalk back past
  // the far row, with scrub along them.
  _rail(ctx) {
    const { row, SL, R } = ctx;
    const M = this._m[1];
    for (const sgn of [-1, 1]) {
      const x = sgn * RAIL_FENCE;
      for (let z = -2.4; z > -62; z -= 4) this.put(row, 'p:fence_rail', local(M, SL, x, 0, z, Math.PI / 2));
      for (let z = -3 - R.random() * 4; z > -40; z -= 5 + R.random() * 7) {
        this.model(row, pick(['prop_bush_a', 'prop_bush_b', 'prop_bush_d', 'prop_weeds_a'], R.random()), local(M, SL, x + sgn * 0.7, 0, z, R.random() * 6, 0.9 + R.random() * 0.6), { small: true });
      }
      // a low hedge closes the fence line off at the sidewalk
      this.model(row, 'prop_hedge_2m', local(M, SL, x + sgn * 0.9, 0, -0.5, 0, 0.9, 0.7, 1), { small: true });
      this._tree(ctx, x + sgn * 2.2, -10 - R.random() * 18, { dist: LOD_BACK, scale: 1 + R.random() * 0.3, kind: pick(['tree_pine_a', 'tree_oak_b', 'tree_birch_a'], R.random()) });
    }
  }

  // B3: a streetlight, registered for its light pool (some are out: dark bulb, no pool).
  _streetlight(row, M, name = 'prop_streetlight') {
    if (!this.models.has(name)) name = 'prop_streetlight';
    const a = this.models.get(name)?.anchors?.lamp;
    _lp.set(a?.x ?? 0, a?.y ?? 4.7, a?.z ?? 1.1).applyMatrix4(M);
    const state = streetLights.add('street', _lp.x, _lp.y, _lp.z);
    return this.model(row, name, M, state === 'out' ? { tint: LAMP_OFF } : {});
  }

  // B3: a porch light (night moods), registered for its pool a little out from the wall; some houses leave it off.
  // S1b: `on` = a customer expecting an order keeps it on (nudged a few cm to a lamp the hash leaves on).
  _porchLamp(row, M, on = false) {
    const e = M.elements;
    const x = e[12] + e[8] * 0.7;
    const z = e[14] + e[10] * 0.7;
    let y = e[13];
    if (on) for (let k = 0; k < 12 && lampHash(x, y, z) < 0.22; k++) y += 0.013;
    if (streetLights.add('porch', x, y, z) === 'out') return null;
    return this.put(row, 'p:porch_lamp', M);
  }

  // S1b: a small lamp (bus shelter, call box) that lights the pavement at night.
  _lampAt(row, M) {
    const e = M.elements;
    streetLights.add('porch', e[12], e[13], e[14]);
  }

  // A cross street on this side: corner furniture and houses lining it, into the fog.
  _cross(ctx) {
    const { plan, row, SL, R, pr, side } = ctx;
    const M = this._m[1];
    dressCorner(this, ctx);
    this._streetlight(row, local(M, SL, 5.4, 0, STRIP, 0), side === this.poles.side ? 'prop_streetlight_b' : 'prop_streetlight'); // B3
    this.model(row, 'prop_hydrant', local(M, SL, -5.5, 0, STRIP, 0.4), { small: true });
    // Trees and lamps along the side street, houses facing it.
    const bt = blockTrees(plan.seed, (pr.block ?? 0) + 101, side);
    for (const sgn of [-1, 1]) {
      for (let z = -5 - R.random() * 3; z > -150; z -= 8 + R.random() * 9) {
        if (R.random() > bt.density + 0.25) continue;
        this._tree(ctx, sgn * 4.6, z, { dist: LOD_BACK, scale: 0.8 + R.random() * 0.35, kind: streetTree(bt, R.random(), R.random()) });
      }
      for (let z = -27 - R.random() * 4, k = 0; z > -170; z -= 15 + R.random() * 5, k++) {
        let name = k < 2 && R.random() < 0.7 ? this.districtHouse(pr.district, R.random()) : R.random() < 0.5 ? 'far_house_a' : 'far_house_b';
        if (!this.models.has(name)) name = 'far_house_a';
        const st = STYLES[name] ?? STYLES.far_house_a;
        const [A, B] = pick(st.schemes, R.random());
        const paint = { A: pc(A), B: pc(B), C: pc(`roof.${pick(st.roofs, R.random())}`) };
        const setb = 1 + R.random() * 3;
        this.model(row, name, local(M, SL, sgn * (6 + setb), 0, z, -sgn * Math.PI / 2), { paint, mirror: R.random() < 0.5 && name.startsWith('house_'), lod: name.startsWith('house_') ? (k < 1 ? null : 1) : null, dist: LOD_BACK });
      }
      this._streetlight(row, local(M, SL, sgn * 4.6, 0, -22 - R.random() * 8, sgn > 0 ? Math.PI / 2 : -Math.PI / 2)); // B3
    }
  }

  // ------------------------------------------------------------- harness

  /**
   * Debug/harness: put building `name` on a test plot far off to the side of
   * the street, dressed like any parcel (household, variants, yard), and
   * return { z, side, household, x }. The previous showcase is removed.
   */
  showcase(name, plan) {
    const rec = this.models.get(name);
    if (!rec || !plan) return null;
    if (this._show) this.release(this._show);
    const row = (this._show = { items: [], lods: [], small: [], cullZ: 0 });
    const z = this.pz - 40;
    const side = 1;
    const OFF = 130; // metres off to the +x side, on open lawn
    const span = rec.span ?? 1;
    const lo = rec.box.minX - 3;
    const hi = rec.box.maxX + 3;
    const seed = Math.floor(hash(name.length * 977 + name.charCodeAt(5), 77) * 1e9);
    const st = STYLES[name];
    const p = {
      kind: 'building', model: name, span, mirror: false, side,
      scheme: st ? st.schemes[0] : ['siding.chalk', 'trim.white'], roof: st ? `roof.${st.roofs[0]}` : 'roof.charcoal',
      setback: 1.2, deep: false, fence: true, yaw: 0, originZ: z, depth: -rec.box.minZ,
      z0: z + hi * side, z1: z + lo * side, seed, deliverable: false, district: 'mixed', corner: false,
      units: [{ set: 0, porchZ: z, mailboxZ: null, driveZ: null, order: false }],
    };
    if (span === 2 && rec.anchors.porch_2) p.units.push({ set: 1, porchZ: z + 15, mailboxZ: null, driveZ: null, order: false });
    const fakePlan = { seed: plan.seed, parcelsIn: () => [p], row: () => ({ z, district: 'mixed' }) };
    const SL = new THREE.Matrix4().makeTranslation(OFF, 0, 0).multiply(slotMatrix(new THREE.Matrix4(), side, z));
    const ctx = { plan: fakePlan, i: 0, side, SL, R: new Rng(seed ^ 0x2545f491), row, pr: { z, district: 'mixed' }, p };
    const L = this.layout(p);
    const hh = (p._hh = household(p));
    p._vars = chooseVariants(name, rec.vars, hh, seed ^ 0x3c6ef372);
    this._building(ctx, L, hh);
    dressBuilding(this, ctx, L, hh);
    this.updateLod([row], this.pz);
    for (const s of row.small) this.batcher.setVisible(s.item, true);
    return { z, side, x: OFF + LOT_LINE, household: hh.kind, vars: [...p._vars] };
  }
}

const TREE_TINTS = {
  autumn: { M_Base: mix('white', 'foliage.autumn_a', 0.25) },
  light: { M_Base: mix('white', 'foliage.lime', 0.25) },
  dark: { M_Base: mix('white', 'trim.grey', 0.125) },
  lilac: { M_Base: mix('white', 'siding.lavender', 0.75) },
  pink: { M_Base: mix('white', 'flower.pink', 0.6) },
  teal: { M_Base: mix('white', 'siding.teal', 0.6) },
};
