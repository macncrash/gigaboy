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
import * as THREE from 'three';
import { Batcher } from './Batcher.js';
import { deckBox, extract, measure, mirrorGeometry, proceduralKit } from './kit.js';
import { LANDING_Y, LANDING_Z, RAIL_HALF, STYLES } from './plan.js';
import { Rng } from '../../core/Rng.js';
import { KERB_H, LOD_NEAR, LOT_LINE, SEGMENT } from '../layout.js';
import { paletteColor } from '../../render/MaterialLibrary.js';
import { streetLights } from '../../render/StreetLights.js'; // B3: light pools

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
const LOD_BACK = 45; // back-yard trees / far row switch to lod1 nearer than the street
const RAIL_FENCE = 4.6; // the corridor's fences, either side of the tracks
const FLAG_T = 0.35; // s for a mailbox flag to swing up
const PROPS = ['prop_fence_picket_2m', 'prop_fence_post', 'prop_hedge_2m', 'prop_bush_a', 'prop_bush_b', 'prop_bin_trash', 'prop_bin_recycle', 'prop_hydrant', 'prop_streetlight', 'prop_mailbox_a'];
const TREES = ['tree_oak_a', 'tree_maple_a', 'tree_pine_a'];
const FAR = ['far_house_a', 'far_house_b', 'far_apt_a', 'far_tree_clump'];
const CARS = ['veh_sedan', 'veh_prius', 'veh_minivan', 'veh_cyber'];
const CAR_PAINT = ['paint.sedan', 'paint.prius', 'paint.minivan', 'paint.cyber', 'trim.navy', 'trim.forest', 'siding.butter', 'metal.aluminium', 'cloth.white', 'cloth.red', 'siding.teal'];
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
const free = (x, list) => list.every(([a, b]) => x < a || x > b);

export class Scenery {
  constructor(root, assets) {
    this.root = root;
    this.assets = assets;
    this.batcher = new Batcher(root, litGlass());
    this.models = new Map(); // name -> { span, anchors, box, lod1, nodes, nodeMats }
    this.ready = false;
    this.pz = 0;
    this.emit = 0;
    this.twoSided = false;
    this._flags = [];
    this._m = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
  }

  /** Building names the plan may use (loaded GLBs with a porch). */
  buildings() {
    this.prepare();
    this._buildings ??= [...this.models.keys()].filter((n) => /^(house_|apt_|shop_|bldg_)/.test(n) && this.models.get(n).anchors.porch);
    return this._buildings;
  }

  /** One-slot buildings (the far row borrows them at lod1). */
  heroes() {
    this._heroes ??= this.buildings().filter((n) => this.lotsOf(n) === 1);
    return this._heroes;
  }

  lotsOf(name) {
    return this.models.get(name)?.span ?? 1;
  }

  // Register every model and procedural piece with the batcher, once.
  prepare() {
    if (this.ready) return;
    this.ready = true;
    const A = this.assets;
    const b = this.batcher;
    const defineModel = (name, mirror) => {
      const rec = { span: A.info(name)?.lots ?? 1, anchors: {}, box: null, lod1: false, nodes: [[], []], nodeMats: {} };
      const glass = /^(house_|apt_|shop_|bldg_|far_)/.test(name); // B3: windows light up at night
      for (const lod of [0, 1]) {
        const ex = extract(A, name, lod);
        if (!ex) continue;
        if (lod === 1) rec.lod1 = true;
        const baked = {};
        for (const [node, { matrix, parts }] of Object.entries(ex.nodes)) {
          baked[node] = mapParts(parts, (g) => bake(g, matrix));
          if (lod === 0) rec.nodeMats[node] = matrix.clone();
        }
        if (lod === 0) {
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
      rec.decks = {};
      for (const k of ['porch', 'porch_2']) if (rec.anchors[k]) rec.decks[k] = deckBox(rec.all0, rec.anchors[k]);
      delete rec.all0;
      this.models.set(name, rec);
    };
    for (const n of [...A.list('house_'), ...A.list('apt_'), ...A.list('shop_'), ...A.list('bldg_')]) defineModel(n, true);
    for (const n of [...FAR, ...PROPS, ...TREES, ...CARS]) if (A.has(n)) defineModel(n, false);
    for (const [name, def] of Object.entries(proceduralKit())) {
      const { flat, ...parts } = def;
      b.define(`p:${name}`, parts, { flat: !!flat });
    }
    b.build();
  }

  begin(emit, { twoSided = false } = {}) {
    streetLights.clear(); // B3
    this.emit = emit;
    this.twoSided = twoSided;
    this._flags.length = 0;
  }

  // ---------------------------------------------------------------- placing

  _track(row, item, { small = false, z = 0 } = {}) {
    if (!item) return null;
    row.items.push(item);
    if (small) {
      const near = this.pz - z < LOD_NEAR;
      row.small.push({ z, item });
      if (!near) this.batcher.setVisible(item, false);
    }
    return item;
  }

  /** A procedural piece or a single-lod prop. */
  put(row, key, M, { paint = null, tint = null, small = false } = {}) {
    return this._track(row, this.batcher.add(key, M, paint, tint), { small, z: M.elements[14] });
  }

  /**
   * A model with lod0/lod1 swapped at `dist` metres ahead of the rider.
   * opts: paint, mirror, lit (feature window glows), lod: 0|1 forced, dist, nodes (include split nodes)
   */
  model(row, name, M, { paint = null, tint = null, mirror = false, lit = false, lod = null, dist = LOD_NEAR, small = false } = {}) {
    const rec = this.models.get(name);
    if (!rec) return null;
    const v = mirror ? 'm' : 'n';
    const make = (l) => {
      const out = [];
      const add = (key) => {
        const it = this.batcher.add(key, M, paint, tint);
        if (it) {
          row.items.push(it);
          out.push(it);
        }
      };
      add(`${name}|${l}|${v}`);
      for (const node of rec.nodes[l]) add(`${name}|${l}|${v}|${node}${lit && node.startsWith('window_pane') ? '#lit' : ''}`);
      return out;
    };
    const z = M.elements[14];
    if (lod != null || !rec.lod1) {
      const items = make(rec.lod1 ? lod : 0);
      if (small) for (const it of items) this._trackSmall(row, it, z);
      return items;
    }
    const entry = { z, dist, near: make(0), far: make(1), isNear: true };
    row.lods.push(entry);
    this._applyLod(entry, this.pz - z < dist);
    return entry.near;
  }

  _trackSmall(row, item, z) {
    row.small.push({ z, item });
    if (this.pz - z >= LOD_NEAR) this.batcher.setVisible(item, false);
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
        const v = pz - s.z < LOD_NEAR;
        if (v !== s.item.visible) b.setVisible(s.item, v);
      }
    }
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
    const slot = this.models.get('prop_mailbox_a')?.anchors?.slot;
    return slot ? slot.clone().applyMatrix4(f.M) : new THREE.Vector3(0, 1.1, 0).applyMatrix4(f.M);
  }

  /** Animate raised flags (dt in seconds). */
  tick(dt) {
    if (!this._flags.length) return;
    const N = this.models.get('prop_mailbox_a')?.nodeMats?.flag;
    for (let i = this._flags.length - 1; i >= 0; i--) {
      const f = this._flags[i];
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
    for (const it of row.items) this.batcher.remove(it);
    row.items.length = 0;
    row.lods.length = 0;
    row.small.length = 0;
  }

  reset() {
    this.batcher.reset();
    this._flags.length = 0;
  }

  dispose() {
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
        if (p.kind === 'building') {
          const L = this.layout(p);
          if (!L.m) continue;
          this._building(pctx, L);
          for (const u of p.units) out.push(this._lot(pctx, L, u));
          this._yard(pctx, L);
        } else if (p.kind === 'park') this._park(pctx);
        else if (p.kind === 'empty') this._empty(pctx);
        else if (p.kind === 'alley') this._alley(pctx);
        else this._garden(pctx);
      }
      if (!cross) {
        this._strip(ctx);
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

  _building(ctx, L) {
    const { row, SL, R } = ctx;
    const M = this._m[0];
    M.multiplyMatrices(SL, L.Bs);
    const lit = this.emit > 0.5 && R.random() < 0.65;
    this.model(row, L.p.model, M, { paint: this._paint(L.p), mirror: L.mir < 0, lit });
  }

  // One entrance of a building: its order target (the porch, or the front
  // landing of a deep-set house), mailbox, window and porch light.
  _lot(ctx, L, u) {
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
    if (p.deliverable && mb) {
      // The mailbox post stands in the park strip whatever the setback.
      const M = local(new THREE.Matrix4(), SL, mb.x, 0, STRIP);
      const paint = { B: pc(p.scheme[1]) };
      this.put(row, 'prop_mailbox_a|0|n', M, { paint });
      const flag = this.put(row, 'prop_mailbox_a|0|n|flag', M, { paint });
      if (deliverable) {
        mailbox = new THREE.Vector3(mb.x, 0, STRIP).applyMatrix4(SL);
        if (flag) {
          const f = { item: flag, M, raised: false, t: 0 };
          raiseFlag = () => this._raiseFlag(f);
        }
      }
    }
    if (this.emit > 0.3) {
      const pl = this.anchorIn(L, set.porchlight);
      if (pl) this._porchLamp(row, local(this._m[1], SL, pl.x, pl.y, pl.z)); // B3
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
    };
  }

  // Front garden, front walk (and landing), driveway, side and back yard of a
  // building parcel. The parcel runs from its near edge (including the side
  // yard toward the previous building) to the building's far side.
  _yard(ctx, L) {
    const { row, SL, R, p } = ctx;
    const M = this._m[1];
    const [xa, xb] = this._extent(p, p.originZ);
    const box = L.m.box;
    const facade = (a0, b0) => {
      const f = box.front(a0 * L.mir, b0 * L.mir);
      return f === -Infinity ? f : f - L.setback + 0.25;
    };
    const footMin = L.mir > 0 ? box.minX : -box.maxX;
    const footMax = L.mir > 0 ? box.maxX : -box.minX;
    const back = box.minZ - L.setback - 0.4; // slot z of the back wall
    const units = p.units.map((u) => ({ porch: this.anchorIn(L, SET[u.set].porch), drive: this.anchorIn(L, SET[u.set].driveway) }));
    const gaps = [];
    for (const { porch, drive } of units) {
      if (porch) gaps.push(p.deep ? [porch.x - 1.45, porch.x + 1.45] : [porch.x - 0.85, porch.x + 0.85]);
      if (drive) gaps.push([drive.x - 1.7, drive.x + 1.7]);
    }
    const open = (a, b) => gaps.every(([g0, g1]) => b < g0 || a > g1);

    for (const { porch, drive } of units) {
      // Front walk from the sidewalk (or the landing) to the porch steps.
      if (porch && p.deep) {
        this.put(row, 'p:landing', local(M, SL, porch.x, 0, 0), { small: true });
        const z0 = -1.38;
        const len = z0 - porch.z + 0.02;
        if (len > 0.1) this.put(row, 'p:slab_walk', local(M, SL, porch.x, 0, z0 - len / 2, 0, 1.15, 1, len), { small: true });
        if (this.emit > 0.3) this._porchLamp(row, local(M, SL, porch.x + 1.15, 1.45, -1.2)); // B3
      } else if (porch && porch.z < -0.15) {
        const len = -porch.z + 0.02;
        this.put(row, 'p:slab_walk', local(M, SL, porch.x, 0, -len / 2 + 0.01, 0, 1.15, 1, len), { small: true });
      }
      // Driveway with expansion joints, a kerb cut, maybe a car and the bins.
      if (drive) this._driveway(ctx, drive.x, L.setback, porch);
    }
    // Front boundary: picket fence, hedge, a row of shrubs or open lawn. A
    // house set well back always has one, its landing the gate in it.
    const t = R.random();
    const openShare = p.district === 'urban' ? 0.5 : 0.3;
    let kind = t < openShare ? 'open' : t < openShare + 0.38 ? 'picket' : t < openShare + 0.58 ? 'hedge' : 'shrubs';
    if (p.deep) kind = p.fence ? 'picket' : 'hedge';
    if (kind !== 'open') {
      const h0 = 0.82 + R.random() * 0.2;
      for (let c = xa + 1.05; c <= xb - 1.0; c += 2.07) {
        if (!open(c - 1.04, c + 1.04)) continue;
        if (facade(c - 1.1, c + 1.1) > -0.45) continue;
        if (kind === 'picket') {
          this.model(row, 'prop_fence_picket_2m', local(M, SL, c, 0, -0.12), { small: true });
          this.model(row, 'prop_fence_post', local(M, SL, c - 1.04, 0, -0.12), { small: true });
          this.model(row, 'prop_fence_post', local(M, SL, c + 1.04, 0, -0.12), { small: true });
        } else if (kind === 'hedge') {
          // one clipped hedge per lot, but not a copy-paste row: heights and
          // depths wander a little, mirrored every other piece
          this.model(row, 'prop_hedge_2m', local(M, SL, c, 0, -0.4 + (R.random() - 0.5) * 0.08, R.random() < 0.5 ? 0 : Math.PI, 1.04, h0 + (R.random() - 0.5) * 0.12, 0.9 + R.random() * 0.25), { small: true });
        } else if (R.random() < 0.7) {
          this.put(row, 'p:shrubs', local(M, SL, c + (R.random() - 0.5) * 0.4, 0, -0.45, R.random() < 0.5 ? 0 : Math.PI, 0.85 + R.random() * 0.3), { small: true });
        }
      }
    }
    // Foundation planting under the windows: beds, shrubs, bushes.
    for (let x = Math.max(xa, footMin) + 1.0; x < Math.min(xb, footMax) - 0.8; x += 2.3 + R.random() * 1.2) {
      if (units.some(({ porch }) => porch && Math.abs(x - porch.x) < 2.0)) continue;
      if (units.some(({ drive }) => drive && Math.abs(x - drive.x) < 2.3)) continue;
      const f = facade(x - 1.15, x + 1.15);
      if (f === -Infinity) continue;
      const z = f + 0.45;
      if (z > -0.5 || R.random() < 0.2) continue;
      const k = R.random();
      if (k < 0.4) this.put(row, `p:bed_${R.int(3)}`, local(M, SL, x, 0, z, 0), { small: true });
      else if (k < 0.62) this.put(row, 'p:shrubs', local(M, SL, x, 0, z, 0, 0.8 + R.random() * 0.4), { small: true });
      else this.model(row, R.random() < 0.5 ? 'prop_bush_a' : 'prop_bush_b', local(M, SL, x, 0, z, R.random() * 6.28, 0.7 + R.random() * 0.6), { small: true });
    }
    // The side yard toward the previous building (the parcel's near edge).
    const nearX = p.side > 0 ? xb : xa; // local x of the near edge
    const nearFoot = p.side > 0 ? footMax : footMin;
    const yardW = Math.abs(nearX - nearFoot);
    const drives = units.filter((u) => u.drive).map((u) => u.drive.x);
    const clearOf = (x, pad) => drives.every((d) => Math.abs(d - x) > pad);
    // A privacy fence along the lot line, from behind the front wall to the back.
    if (yardW > 0.9 && R.random() < 0.6 && clearOf(nearX, 1.8)) {
      const ex = nearX - Math.sign(nearX - nearFoot) * 0.1;
      for (let z = Math.min(-L.setback - 5, -3); z > Math.min(BACK, back - 2) + 1; z -= 2.0) this.put(row, 'p:fence_privacy', local(M, SL, ex, 0, z - 1, Math.PI / 2), { small: true });
    }
    // A wide side yard gets a tree (and a big one gets two).
    if (yardW > 4.0) {
      const n = yardW > 8 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const tx = nearFoot + (nearX - nearFoot) * ((k + 1) / (n + 1)) + (R.random() - 0.5);
        if (clearOf(tx, 2.2) && R.random() < 0.85) this._tree(ctx, tx, -1.8 - L.setback * 0.5 - R.random() * 2.5, { scale: Math.min(1.1, 0.7 + (yardW - 4) * 0.1) });
      }
    } else if (yardW > 2.2 && R.random() < 0.35 && clearOf(nearX, 1.6)) {
      this.model(row, R.random() < 0.5 ? 'prop_bush_a' : 'prop_bush_b', local(M, SL, (nearX + nearFoot) / 2, 0, -2 - R.random() * 3, R.random() * 6.28, 0.9 + R.random() * 0.5), { small: true });
    }
    this._backYard(ctx, Math.min(BACK, back - 2.5), xa, xb, back);
  }

  _driveway(ctx, x, setback, porch) {
    const { row, SL, R } = ctx;
    const M = this._m[1];
    const len = Math.min(setback + 9 + R.random() * 3, 15 + setback * 0.5);
    const w = 2.9;
    this.put(row, 'p:slab', local(M, SL, x, 0, STRIP, 0, w, 1, 0.8), { small: true });
    this.put(row, 'p:apron', local(M, SL, x, -KERB_H, 2.0, 0, w, 1, 1), { small: true });
    for (let z0 = 0; z0 > -len; z0 -= 3) {
      const z1 = Math.max(-len, z0 - 3);
      this.put(row, 'p:slab', local(M, SL, x, 0, (z0 + z1) / 2 - 0.02, 0, w, 1, z0 - z1 - 0.06), { small: true });
      this.put(row, 'p:joint', local(M, SL, x, 0, z0 - 0.02, 0, w, 1, 0.08), { small: true });
    }
    if (R.random() < 0.5) {
      const car = pick(CARS.filter((c) => this.models.has(c)), R.random());
      if (car) {
        const carLen = car === 'veh_minivan' ? 4.7 : car === 'veh_cyber' ? 5.1 : 4.2;
        const cz = -setback - 1.2 - carLen / 2 - R.random() * 1.5;
        if (cz - carLen / 2 > -len) {
          const ry = R.random() < 0.65 ? 0 : Math.PI;
          this.model(row, car, local(M, SL, x + (R.random() - 0.5) * 0.3, 0, cz, ry + (R.random() - 0.5) * 0.08), {
            paint: { A: pc(pick(CAR_PAINT, R.random())) },
            small: true,
          });
        }
      }
    }
    if (R.random() < 0.55) {
      const away = porch ? Math.sign(x - porch.x) || 1 : 1;
      const bx = x + away * 1.95;
      this.model(row, 'prop_bin_trash', local(M, SL, bx, 0, STRIP - 0.05, (R.random() - 0.5) * 0.3), { small: true });
      if (R.random() < 0.7) this.model(row, 'prop_bin_recycle', local(M, SL, bx + away * 0.75, 0, STRIP - 0.05, (R.random() - 0.5) * 0.3), { small: true });
    }
  }

  // Back fence along [xa, xb] at `back`, a shed, back-yard trees.
  _backYard(ctx, back, xa, xb, wall = -10) {
    const { row, SL, R } = ctx;
    const M = this._m[1];
    const t = R.random();
    if (t < 0.7) for (let x = xa + 1; x < xb; x += 2.0) this.put(row, 'p:fence_privacy', local(M, SL, x, 0, back, 0), { small: true });
    else if (t < 0.85) for (let x = xa + 1.04; x < xb; x += 2.07) this.model(row, 'prop_fence_picket_2m', local(M, SL, x, 0, back, Math.PI), { small: true });
    // Shed in the back corner.
    if (wall > back + 4.2 && xb - xa > 7 && R.random() < 0.45) {
      const x = R.random() < 0.5 ? xa + 2 + R.random() * 1.5 : xb - 2 - R.random() * 1.5;
      this.put(row, `p:shed_${'abc'[R.int(3)]}`, local(M, SL, x, 0, back + 1.7, (R.random() - 0.5) * 0.2 + (R.random() < 0.5 ? 0 : Math.PI)), { small: true });
    }
    // Back-yard trees (between this street and the next).
    const n = Math.max(1, Math.round((xb - xa) / 9)) + (R.random() < 0.5 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const x = xa + 1 + R.random() * Math.max(0.5, xb - xa - 2);
      const z = wall > back + 5 && R.random() < 0.4 ? back + 3.5 - R.random() * 2 : back - 2 - R.random() * 4;
      this._tree(ctx, x, z, { dist: LOD_BACK, scale: 0.95 + R.random() * 0.45 });
    }
  }

  _tree(ctx, x, z, { dist = LOD_NEAR, scale = 1, kind = null } = {}) {
    const { row, SL, R } = ctx;
    const t = R.random();
    const name = kind ?? (t < 0.45 ? 'tree_oak_a' : t < 0.8 ? 'tree_maple_a' : 'tree_pine_a');
    this.model(row, name, local(this._m[2], SL, x, 0, z, R.random() * 6.28, scale), { dist });
  }

  // The park strip of one row on one side: street trees, a streetlight, a
  // hydrant. Nothing tall beside or just before an order target (the chase
  // camera looks over that strip at the porch).
  _strip(ctx) {
    const { plan, i, side, row, SL, R, pr } = ctx;
    const M = this._m[1];
    const toX = (z) => (z - pr.z) * side;
    const span = (z0, z1) => {
      const a = toX(z0);
      const b = toX(z1);
      return [Math.min(a, b), Math.max(a, b)];
    };
    const blocked = [];
    const shade = [];
    const low = [];
    for (const p of plan.parcelsIn(side, pr.z + HALF + 20, pr.z - HALF - 20)) {
      if (p.kind === 'alley') low.push(span(p.z0 + 0.5, p.z1 - 0.5));
      for (const u of p.units ?? []) {
        if (p.deliverable) {
          blocked.push(span(u.porchZ - 2.5, u.porchZ + 10));
          shade.push(span(u.porchZ - 3, u.porchZ + 17));
          if (u.mailboxZ != null) low.push(span(u.mailboxZ - 1, u.mailboxZ + 1));
        }
        low.push(span(u.porchZ - 1.2, u.porchZ + 1.2));
        if (u.driveZ != null) low.push(span(u.driveZ - 1.9, u.driveZ + 1.9));
      }
    }
    // Rail corridors and cross streets next door: keep the strip clear there.
    for (const j of [i - 1, i + 1]) {
      const r = j >= 0 ? plan.row(j) : null;
      if (r && (r.rail || r.cross === 'both' || r.cross === side)) low.push(span(r.z - (r.rail ? RAIL_HALF : 6.5), r.z + (r.rail ? RAIL_HALF : 6.5)));
    }
    const tall = (x) => free(x, blocked) && free(x, low) && Math.abs(x) < HALF - 0.3;
    const treeOk = (x) => tall(x) && free(x, shade);
    // Streetlight on every third row, alternating sides.
    if ((i + (side > 0 ? 0 : 1)) % 3 === 0) {
      for (const x of [HALF - 1, -HALF + 1, 0, 3, -3]) {
        if (!free(x, low) || !free(x, blocked)) continue;
        this._streetlight(row, local(M, SL, x, 0, STRIP, 0)); // B3
        break;
      }
    }
    // Street trees: the block's species, irregular spacing (sparser on the
    // -X side, which the isometric camera looks across, and on two-sided
    // streets, where both kerbs are delivery sides).
    const species = ['tree_oak_a', 'tree_maple_a', 'tree_oak_a', 'tree_maple_a', 'tree_pine_a'][(pr.block * 3 + (side > 0 ? 1 : 0)) % 5];
    const chance = this.twoSided ? 0.45 : 0.8;
    let x = -HALF + 0.5 + R.random() * 3;
    while (x < HALF - 0.3) {
      if (treeOk(x) && R.random() < chance) {
        this._tree(ctx, x, STRIP, { kind: R.random() < 0.85 ? species : null, scale: 0.8 + R.random() * 0.3 });
        x += (side < 0 ? 9 : 6) + R.random() * 5;
      } else x += 0.7;
    }
    // A hydrant every four rows or so (never two within ~45 m).
    if ((i + (side > 0 ? 2 : 0)) % 4 === 0 && R.random() < 0.75) {
      for (let k = 0; k < 4; k++) {
        const hx = -HALF + 1 + R.random() * (SEGMENT - 2);
        if (!free(hx, low)) continue;
        this.model(row, 'prop_hydrant', local(M, SL, hx, 0, STRIP, Math.PI * R.random()), { small: true });
        break;
      }
    }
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
    const t = R.random();
    if (!edge && !railNear && t < 0.85) {
      let name;
      const u = R.random();
      const heroes = this.heroes();
      if (u < 0.32) name = 'far_house_a';
      else if (u < 0.64) name = 'far_house_b';
      else if (u < 0.76) name = 'far_apt_a';
      else name = pick(heroes, R.random());
      if (!this.models.has(name)) name = 'far_house_a';
      const st = STYLES[name] ?? STYLES.far_house_a;
      const [A, B] = pick(st.schemes, R.random());
      const paint = { A: pc(A), B: pc(B), C: pc(`roof.${pick(st.roofs, R.random())}`) };
      const z = Math.min(-23, deepest - 6) - R.random() * (name === 'far_apt_a' ? 4 : 10);
      const x = (R.random() - 0.5) * (name === 'far_apt_a' ? 1 : 4);
      this.model(row, name, local(M, SL, x, 0, z, (R.random() - 0.5) * 0.12), { paint, mirror: R.random() < 0.5 && name.startsWith('house_'), lod: 1 });
    }
    // Tree clumps between and behind.
    if (this.models.has('far_tree_clump')) {
      this.model(row, 'far_tree_clump', local(M, SL, (R.random() - 0.5) * (railNear ? 4 : 10), 0, -44 - R.random() * 14, R.random() * 6.28, 0.9 + R.random() * 0.5));
      if (R.random() < 0.5 && !edge && !railNear) this.model(row, 'far_tree_clump', local(M, SL, (R.random() < 0.5 ? -1 : 1) * 7, 0, Math.min(-27, deepest - 9) - R.random() * 6, R.random() * 6.28, 0.7 + R.random() * 0.3));
    }
    if (edge) this._tree(ctx, -edge * 3, -26 - R.random() * 6, { dist: LOD_BACK, scale: 1.1 });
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
    for (const sgn of [-1, 1]) {
      this.put(row, 'p:bench', local(M, SL, sgn * 3.0, 0, cz - 0.5, -sgn * Math.PI / 2), { small: true });
      if (hw > 4.2) this._tree(ctx, sgn * Math.min(hw - 1, 4.2 + R.random() * 1.2), -3.5 - R.random() * 2, { scale: 1 + R.random() * 0.3 });
      this._tree(ctx, sgn * (2.5 + R.random() * Math.max(0.5, hw - 3.5)), -13 - R.random() * 2, { dist: LOD_BACK, scale: 1.1 + R.random() * 0.3 });
      for (let x = sgn * 1.9; Math.abs(x) < hw - 0.9; x += sgn * 2) this.model(row, 'prop_hedge_2m', local(M, SL, x, 0, -0.35, 0, 1, 0.65 + R.random() * 0.1, 1), { small: true });
    }
    this.put(row, `p:bed_${R.int(3)}`, local(M, SL, 0, 0, cz - 3.4, 0), { small: true });
    if (R.random() < 0.6 && hw > 5.5) this.put(row, 'p:sandbox', local(M, SL, (R.random() < 0.5 ? -1 : 1) * (hw - 2.4), 0, -11, 0.2), { small: true });
    this._backYard(ctx, BACK, -hw, hw, 0);
  }

  // A vacant lot: dry grass, a broken fence, a sign.
  _empty(ctx) {
    const { row, SL, R, p } = ctx;
    const M = this._m[1];
    const w = p.z0 - p.z1;
    const hw = w / 2;
    this.put(row, 'p:patch_dry', local(M, SL, 0, 0.005, -7.5, 0, w - 0.8, 1, 14));
    for (let c = -hw + 1.05; c <= hw - 1; c += 2.07) {
      this.model(row, 'prop_fence_post', local(M, SL, c - 1.04, 0, -0.12, 0), { small: true });
      if (R.random() < 0.55) this.model(row, 'prop_fence_picket_2m', local(M, SL, c, 0, -0.12, (R.random() - 0.5) * 0.06), { small: true });
    }
    this.put(row, 'p:yard_sign', local(M, SL, (R.random() - 0.5) * (w - 6), 0, -1.6, (R.random() - 0.5) * 0.3), { small: true });
    for (let k = 0; k < 3; k++) this.model(row, R.random() < 0.5 ? 'prop_bush_a' : 'prop_bush_b', local(M, SL, (R.random() - 0.5) * (w - 3), 0, -3 - R.random() * 10, R.random() * 6, 0.9 + R.random() * 0.6), { small: true });
    if (R.random() < 0.7) this._tree(ctx, (R.random() - 0.5) * (w - 6), -11 - R.random() * 3, { dist: LOD_BACK, scale: 1.2 });
    this._backYard(ctx, BACK, -hw, hw, 0);
  }

  // An alley: a gravel lane between two lots to the garages behind.
  _alley(ctx) {
    const { row, SL, R, p } = ctx;
    const M = this._m[1];
    const w = p.z0 - p.z1;
    const lane = Math.min(3.2, w - 0.6);
    this.put(row, 'p:apron', local(M, SL, 0, -KERB_H, 2.0, 0, lane, 1, 1));
    this.put(row, 'p:slab', local(M, SL, 0, 0, STRIP, 0, lane, 1, 0.8));
    this.put(row, 'p:gravel', local(M, SL, 0, 0, -9, 0, lane, 1, 18));
    for (const sgn of [-1, 1]) for (let z = -2; z > -18; z -= 4) this.put(row, 'p:fence_rail', local(M, SL, sgn * (w / 2 - 0.1), 0, z, Math.PI / 2), { small: true });
    this.put(row, `p:garage_${'abc'[R.int(3)]}`, local(M, SL, 0, 0, -21.5, (R.random() - 0.5) * 0.06), { small: true });
    if (R.random() < 0.6) this.model(row, 'prop_bin_trash', local(M, SL, (R.random() < 0.5 ? -1 : 1) * (lane / 2 - 0.4), 0, -1.2, R.random()), { small: true });
  }

  // What is left beside a cross street or the rail corridor: a side garden.
  _garden(ctx) {
    const { row, SL, R, p } = ctx;
    const w = p.z0 - p.z1;
    if (w < 1.5) return;
    const hw = w / 2;
    if (w > 3.5 && R.random() < 0.8) this._tree(ctx, (R.random() - 0.5) * (w - 3), -2.5 - R.random() * 4, { scale: 0.85 + R.random() * 0.3 });
    for (let x = -hw + 1; x < hw - 0.6; x += 2.2) if (R.random() < 0.5) this.model(row, R.random() < 0.5 ? 'prop_bush_a' : 'prop_bush_b', local(this._m[1], SL, x, 0, -0.9 - R.random(), R.random() * 6, 0.8 + R.random() * 0.4), { small: true });
    this._backYard(ctx, BACK, -hw, hw, 0);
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
        this.model(row, R.random() < 0.5 ? 'prop_bush_a' : 'prop_bush_b', local(M, SL, x + sgn * 0.7, 0, z, R.random() * 6, 0.9 + R.random() * 0.6), { small: true });
      }
      // a low hedge closes the fence line off at the sidewalk
      this.model(row, 'prop_hedge_2m', local(M, SL, x + sgn * 0.9, 0, -0.5, 0, 0.9, 0.7, 1), { small: true });
      this._tree(ctx, x + sgn * 2.2, -10 - R.random() * 18, { dist: LOD_BACK, scale: 1 + R.random() * 0.3 });
    }
  }

  // B3: a streetlight, registered for its light pool (some are out: dark bulb, no pool).
  _streetlight(row, M) {
    const a = this.models.get('prop_streetlight')?.anchors?.lamp;
    _lp.set(a?.x ?? 0, a?.y ?? 4.7, a?.z ?? 1.1).applyMatrix4(M);
    const state = streetLights.add('street', _lp.x, _lp.y, _lp.z);
    return this.model(row, 'prop_streetlight', M, state === 'out' ? { tint: LAMP_OFF } : {});
  }

  // B3: a porch light (night moods), registered for its pool a little out from the wall; some houses leave it off.
  _porchLamp(row, M) {
    const e = M.elements;
    if (streetLights.add('porch', e[12] + e[8] * 0.7, e[13], e[14] + e[10] * 0.7) === 'out') return null;
    return this.put(row, 'p:porch_lamp', M);
  }

  // A cross street on this side: corner furniture and houses lining it, into the fog.
  _cross(ctx) {
    const { row, SL, R } = ctx;
    const M = this._m[1];
    // Stop sign on the right of traffic arriving at the main road (slot-local -x).
    this.put(row, 'p:stop_sign', local(M, SL, -4.7, 0, -0.2, Math.PI));
    this._streetlight(row, local(M, SL, 5.4, 0, STRIP, 0)); // B3
    this.model(row, 'prop_hydrant', local(M, SL, -5.5, 0, STRIP, 0.4), { small: true });
    // Trees and lamps along the side street, houses facing it.
    const heroes = this.heroes();
    for (const sgn of [-1, 1]) {
      for (let z = -5 - R.random() * 3; z > -150; z -= 9 + R.random() * 6) this._tree(ctx, sgn * 4.6, z, { dist: LOD_BACK, scale: 0.85 + R.random() * 0.3 });
      for (let z = -27 - R.random() * 4, k = 0; z > -170; z -= 15 + R.random() * 5, k++) {
        let name = k < 2 && R.random() < 0.7 ? pick(heroes, R.random()) : R.random() < 0.5 ? 'far_house_a' : 'far_house_b';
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
}
