// Scenery: puts the street plan into the world. Buildings, yards, park
// strips, back yards, the far row and cross streets are all instances in the
// Batcher's few BatchedMeshes; only the gameplay targets (porch pads) are
// real meshes (Lots owns those).
//
// Frames. A slot frame sits on the lot line at the slot centre, +Z toward the
// road, +X along the street (world +Z on the +X side, world -Z on the -X
// side). Building frames are slot frames moved by jitter / setback / yaw.
// Slot-local z: road edge +2.0, kerb top +1.8..2.0, park strip +1.0..+1.8
// (STRIP_X = +1.4), sidewalk 0..+1, lot line 0, back fence -16, far row -22..-40.
import * as THREE from 'three';
import { Batcher } from './Batcher.js';
import { deckBox, extract, measure, mirrorGeometry, proceduralKit } from './kit.js';
import { STYLES } from './plan.js';
import { Rng } from '../../core/Rng.js';
import { KERB_H, LOD_NEAR, LOT_LINE, SEGMENT } from '../layout.js';
import { paletteColor } from '../../render/MaterialLibrary.js';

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
const _v = new THREE.Vector3();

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

export class Scenery {
  constructor(root, assets) {
    this.root = root;
    this.assets = assets;
    this.batcher = new Batcher(root, litGlass());
    this.models = new Map(); // name -> { span, anchors, box, lod1, nodes }
    this.ready = false;
    this.pz = 0;
    this.emit = 0;
    this._m = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
  }

  /** Building names the plan may use (loaded GLBs with a porch). */
  buildings() {
    this.prepare();
    this._buildings ??= [...this.models.keys()].filter((n) => /^(house_|apt_)/.test(n) && this.models.get(n).anchors.porch);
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
      const rec = { span: A.info(name)?.lots ?? 1, anchors: {}, box: null, lod1: false, nodes: [[], []] };
      for (const lod of [0, 1]) {
        const ex = extract(A, name, lod);
        if (!ex) continue;
        if (lod === 1) rec.lod1 = true;
        const baked = {};
        for (const [node, { matrix, parts }] of Object.entries(ex.nodes)) baked[node] = mapParts(parts, (g) => bake(g, matrix));
        if (lod === 0) {
          const all = { ...ex.body };
          let n = 0;
          for (const parts of Object.values(baked)) for (const [k, g] of Object.entries(parts)) all[`${k}_${n++}`] = g;
          rec.box = measure(all);
          rec.all0 = all;
        }
        for (const v of mirror ? ['n', 'm'] : ['n']) {
          const fix = v === 'm' ? mirrorGeometry : (g) => g;
          b.define(`${name}|${lod}|${v}`, mapParts(ex.body, fix));
          for (const [node, parts] of Object.entries(baked)) {
            b.define(`${name}|${lod}|${v}|${node}`, mapParts(parts, fix), { lit: node.startsWith('window_pane') });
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
    for (const n of [...A.list('house_'), ...A.list('apt_')]) defineModel(n, true);
    for (const n of [...FAR, ...PROPS, ...TREES, ...CARS]) if (A.has(n)) defineModel(n, false);
    for (const [name, def] of Object.entries(proceduralKit())) {
      const { flat, ...parts } = def;
      b.define(`p:${name}`, parts, { flat: !!flat });
    }
    b.build();
  }

  begin(emit) {
    this.emit = emit;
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

  release(row) {
    for (const it of row.items) this.batcher.remove(it);
    row.items.length = 0;
    row.lods.length = 0;
    row.small.length = 0;
  }

  reset() {
    this.batcher.reset();
  }

  dispose() {
    this.batcher.dispose();
  }

  // ---------------------------------------------------------------- layout

  /**
   * Where the building covering row `i` on `side` stands (cached on the plan
   * slot; pure function of the plan). null if the slot holds no building.
   */
  layout(plan, i, side) {
    let first = i;
    let s = plan.row(i).sides[side];
    if (s.kind === 'cont') {
      first = i - 1;
      s = plan.row(first).sides[side];
    }
    if (s.kind !== 'building') return null;
    if (s._layout) return s._layout;
    const m = this.models.get(s.model);
    const mir = s.mirror ? -1 : 1;
    const nextX = side > 0 ? -SEGMENT : SEGMENT; // row first+1 in first's slot frame
    const span = s.span ?? 1;
    const originX = span === 2 && Math.sign(nextX) !== mir ? nextX : 0;
    const minX = mir > 0 ? m.box.minX : -m.box.maxX;
    const maxX = mir > 0 ? m.box.maxX : -m.box.minX;
    let yaw = s.yaw;
    const depth = m.box.maxZ - m.box.minZ;
    const lo = (span === 2 ? Math.min(0, nextX) : 0) - HALF + 0.3;
    const hi = (span === 2 ? Math.max(0, nextX) : 0) + HALF - 0.3;
    const pad = Math.abs(Math.sin(yaw)) * depth;
    const jmin = lo - (originX + minX) + pad;
    const jmax = hi - (originX + maxX) - pad;
    let jx;
    if (jmin > jmax) {
      jx = (jmin + jmax) / 2;
      yaw = 0;
    } else {
      const c = (jmin + jmax) / 2;
      const r = Math.min(2.6, (jmax - jmin) / 2);
      jx = c + s.jitter * r;
    }
    // Setback: deliverable porches stay within |x| <= 6.95 of the road centre.
    const sets = span === 2 ? [0, 1] : [0];
    let setback = s.setback;
    if (s.deliverable) {
      let room = 0.95;
      for (const k of sets) {
        const a = m.anchors[SET[k].porch];
        if (!a) continue;
        _v.set(a.x * mir, a.y, a.z).applyAxisAngle(Y, yaw);
        room = Math.min(room, 0.95 + _v.z);
      }
      setback = Math.max(0, Math.min(setback, room));
    } else {
      setback = Math.max(0, Math.min(setback, 15.2 + m.box.minZ - pad));
    }
    const Bs = new THREE.Matrix4();
    local(Bs, new THREE.Matrix4(), originX + jx, 0, -setback, yaw);
    // which anchor set belongs to which row
    const setOf = (j) => (span === 1 ? 0 : (j === first) === (originX === 0) ? 0 : 1);
    const L = { first, s, m, mir, span, nextX, originX, jx, setback, yaw, Bs, setOf, side };
    s._layout = L;
    return L;
  }

  /** Anchor `name` of the building in row j's slot frame (Vector3, new). */
  anchorIn(L, j, name) {
    const a = L.m.anchors[name];
    if (!a) return null;
    const v = new THREE.Vector3(a.x * L.mir, a.y, a.z).applyMatrix4(L.Bs);
    if (j !== L.first) v.x -= L.nextX;
    return v;
  }

  /** World z of the deliverable porch in row j on side (null if none). */
  porchZ(plan, j, side) {
    if (j < 0) return null;
    const L = this.layout(plan, j, side);
    if (!L || !L.s.deliverable) return null;
    const p = this.anchorIn(L, j, SET[L.setOf(j)].porch);
    return p ? plan.row(j).z + side * p.x : null;
  }

  // ---------------------------------------------------------------- rows

  /**
   * Realise row i of the plan into `row` ({ items, lods, small }). Returns
   * lot descriptors for Lots: [{ side, z, deliverable, porch, mailbox, window }].
   */
  realize(plan, i, row, session) {
    const out = [];
    const pr = plan.row(i);
    for (const side of [-1, 1]) {
      const s = pr.sides[side];
      const SL = slotMatrix(new THREE.Matrix4(), side, pr.z);
      const R = new Rng((s.seed ?? i * 7919) ^ (side > 0 ? 0x5bd1e995 : 0x27d4eb2d));
      const ctx = { plan, i, side, s, SL, R, row, pr };
      if (s.kind === 'cross') {
        this._cross(ctx);
        continue;
      }
      if (s.kind === 'building' || s.kind === 'cont') {
        const L = this.layout(plan, i, side);
        // The building itself is placed by its first row (or by the second
        // when streaming started between the two).
        const placeHere = i === L.first || L.s._placed !== session;
        if (placeHere) {
          L.s._placed = session;
          this._building(ctx, L);
          for (const j of L.span === 2 ? [L.first, L.first + 1] : [L.first]) {
            if (j < i && i !== L.first) continue; // started mid-building: no lot for the row behind
            out.push(this._lot(ctx, L, j));
          }
          if (L.span === 2 && i === L.first) row.cullZ = Math.min(row.cullZ, plan.row(L.first + 1).z);
        }
        this._yard(ctx, L);
      } else if (s.kind === 'park') this._park(ctx);
      else this._empty(ctx);
      this._strip(ctx);
      this._backRow(ctx);
    }
    return out;
  }

  _paint(s) {
    const [A, B] = s.scheme;
    return { A: pc(A), B: pc(B), C: pc(s.roof) };
  }

  _building(ctx, L) {
    const { row, SL, R } = ctx;
    const M = this._m[0];
    M.multiplyMatrices(SL, L.Bs);
    const lit = this.emit > 0.5 && R.random() < 0.65;
    this.model(row, L.s.model, M, { paint: this._paint(L.s), mirror: L.mir < 0, lit });
  }

  _lot(ctx, L, j) {
    const { plan, side } = ctx;
    const set = SET[L.setOf(j)];
    const z = plan.row(j).z;
    const SLj = slotMatrix(new THREE.Matrix4(), side, z);
    const world = (v) => (v ? v.clone().applyMatrix4(SLj) : null);
    const porch = this.anchorIn(L, j, set.porch);
    const win = this.anchorIn(L, j, set.window) ?? porch;
    const mb = this.anchorIn(L, j, set.mailbox);
    const deliverable = L.s.deliverable && !!porch;
    let mailbox = null;
    if (deliverable && mb) {
      // the mailbox post stands in the park strip whatever the setback
      mailbox = new THREE.Vector3(mb.x, 0, STRIP).applyMatrix4(SLj);
      this.put(ctx.row, 'prop_mailbox_a|0|n', local(this._m[1], SLj, mb.x, 0, STRIP), { paint: { B: pc(L.s.scheme[1]) } });
      this.put(ctx.row, 'prop_mailbox_a|0|n|flag', this._m[1], { paint: { B: pc(L.s.scheme[1]) } });
    }
    if (this.emit > 0.3) {
      const pl = this.anchorIn(L, j, set.porchlight);
      if (pl) this.put(ctx.row, 'p:porch_lamp', local(this._m[1], SLj, pl.x, pl.y, pl.z));
    }
    // The deck around the porch anchor, as world half-extents (+ centre).
    let porchHalf = null;
    let porchCenter = null;
    const deck = L.m.decks?.[set.porch];
    if (deliverable && deck) {
      porchHalf = { x: +((deck.maxZ - deck.minZ) / 2).toFixed(2), z: +((deck.maxX - deck.minX) / 2).toFixed(2) };
      const c = new THREE.Vector3(((deck.minX + deck.maxX) / 2) * L.mir, porch.y, (deck.minZ + deck.maxZ) / 2).applyMatrix4(L.Bs);
      if (j !== L.first) c.x -= L.nextX;
      porchCenter = world(c);
    }
    return {
      side,
      z,
      deliverable,
      porchHalf,
      porchCenter,
      porch: deliverable ? world(porch) : null,
      mailbox,
      window: world(win),
      frame: SLj,
    };
  }

  // Front garden, driveway, side and back yard of a building slot.
  _yard(ctx, L) {
    const { i, row, SL, R, s, side, plan } = ctx;
    const set = SET[L.setOf(i)];
    const porch = this.anchorIn(L, i, set.porch);
    const drive = this.anchorIn(L, i, set.driveway);
    const tx = L.Bs.elements[12] - (i === L.first ? 0 : L.nextX); // building origin x in this slot frame
    const facade = (xa, xb) => {
      const a = (xa - tx) * L.mir;
      const b = (xb - tx) * L.mir;
      const f = L.m.box.front(a, b);
      return f === -Infinity ? f : f - L.setback + 0.25;
    };
    const footMin = tx + (L.mir > 0 ? L.m.box.minX : -L.m.box.maxX);
    const footMax = tx + (L.mir > 0 ? L.m.box.maxX : -L.m.box.minX);
    const back = L.m.box.minZ - L.setback - 0.4; // slot z of the back wall
    const M = this._m[1];
    const district = ctx.pr.district;
    const gaps = [];
    if (porch) gaps.push([porch.x - 0.85, porch.x + 0.85]);
    if (drive) gaps.push([drive.x - 1.7, drive.x + 1.7]);
    const free = (a, b) => gaps.every(([g0, g1]) => b < g0 || a > g1);

    // Front walk from the sidewalk to the porch steps.
    if (porch && porch.z < -0.15) {
      const len = -porch.z + 0.02;
      this.put(row, 'p:slab_walk', local(M, SL, porch.x, 0, -len / 2 + 0.01, 0, 1.15, 1, len), { small: true });
    }
    // Driveway with expansion joints, a kerb cut, maybe a car and the bins.
    if (drive) {
      const len = Math.min(L.setback + 9 + R.random() * 3, 15);
      const w = 2.9;
      this.put(row, 'p:slab', local(M, SL, drive.x, 0, STRIP, 0, w, 1, 0.8), { small: true });
      this.put(row, 'p:apron', local(M, SL, drive.x, -KERB_H, 2.0, 0, w, 1, 1), { small: true });
      for (let z0 = 0; z0 > -len; z0 -= 3) {
        const z1 = Math.max(-len, z0 - 3);
        this.put(row, 'p:slab', local(M, SL, drive.x, 0, (z0 + z1) / 2 - 0.02, 0, w, 1, z0 - z1 - 0.06), { small: true });
        this.put(row, 'p:joint', local(M, SL, drive.x, 0, z0 - 0.02, 0, w, 1, 0.08), { small: true });
      }
      if (R.random() < 0.5) {
        const car = pick(CARS.filter((c) => this.models.has(c)), R.random());
        if (car) {
          const carLen = car === 'veh_minivan' ? 4.7 : car === 'veh_cyber' ? 5.1 : 4.2;
          const cz = -L.setback - 1.2 - carLen / 2 - R.random() * 1.5;
          if (cz - carLen / 2 > -len) {
            const ry = R.random() < 0.65 ? 0 : Math.PI;
            this.model(row, car, local(M, SL, drive.x + (R.random() - 0.5) * 0.3, 0, cz, ry + (R.random() - 0.5) * 0.08), {
              paint: { A: pc(pick(CAR_PAINT, R.random())) },
              small: true,
            });
          }
        }
      }
      if (R.random() < 0.55) {
        const away = porch ? Math.sign(drive.x - porch.x) || 1 : 1;
        const bx = drive.x + away * 1.95;
        if (Math.abs(bx) < HALF - 0.4) {
          this.model(row, 'prop_bin_trash', local(M, SL, bx, 0, STRIP - 0.05, (R.random() - 0.5) * 0.3), { small: true });
          if (R.random() < 0.7) this.model(row, 'prop_bin_recycle', local(M, SL, bx + away * 0.75, 0, STRIP - 0.05, (R.random() - 0.5) * 0.3), { small: true });
        }
      }
    }
    // Front boundary: picket fence, hedge, a row of shrubs or open lawn.
    const t = R.random();
    const open = district === 'urban' ? 0.5 : 0.3;
    const kind = t < open ? 'open' : t < open + 0.38 ? 'picket' : t < open + 0.58 ? 'hedge' : 'shrubs';
    if (kind !== 'open') {
      for (let c = -HALF + 1.05; c <= HALF - 1.0; c += 2.07) {
        if (!free(c - 1.04, c + 1.04)) continue;
        if (facade(c - 1.1, c + 1.1) > -0.45) continue;
        if (kind === 'picket') {
          this.model(row, 'prop_fence_picket_2m', local(M, SL, c, 0, -0.12), { small: true });
          this.model(row, 'prop_fence_post', local(M, SL, c - 1.04, 0, -0.12), { small: true });
          this.model(row, 'prop_fence_post', local(M, SL, c + 1.04, 0, -0.12), { small: true });
        } else if (kind === 'hedge') {
          this.model(row, 'prop_hedge_2m', local(M, SL, c, 0, -0.4, 0, 1.04, 0.85 + R.random() * 0.25, 1), { small: true });
        } else if (R.random() < 0.7) {
          this.put(row, 'p:shrubs', local(M, SL, c, 0, -0.45, 0), { small: true });
        }
      }
    }
    // Foundation planting under the windows: beds, shrubs, bushes.
    for (let x = -HALF + 1.6; x < HALF - 1.4; x += 2.3 + R.random() * 0.8) {
      if (porch && Math.abs(x - porch.x) < 2.0) continue;
      if (drive && Math.abs(x - drive.x) < 2.3) continue;
      const f = facade(x - 1.15, x + 1.15);
      if (f === -Infinity) continue;
      const z = f + 0.45;
      if (z > -0.5 || R.random() < 0.15) continue;
      const k = R.random();
      if (k < 0.4) this.put(row, `p:bed_${R.int(3)}`, local(M, SL, x, 0, z, 0), { small: true });
      else if (k < 0.65) this.put(row, 'p:shrubs', local(M, SL, x, 0, z, 0), { small: true });
      else this.model(row, R.random() < 0.5 ? 'prop_bush_a' : 'prop_bush_b', local(M, SL, x, 0, z, R.random() * 6.28, 0.8 + R.random() * 0.4), { small: true });
    }
    // Side fence along one lot edge, from behind the front wall to the back fence.
    const crossEdge = this._crossEdge(plan, i, side);
    const edge = crossEdge || (R.random() < 0.5 ? 1 : -1);
    const ex = edge * (HALF - 0.1);
    if ((crossEdge || R.random() < 0.55) && (edge > 0 ? footMax < ex - 0.4 : footMin > ex + 0.4) && !(drive && Math.abs(drive.x - ex) < 1.8)) {
      for (let z = Math.min(-L.setback - 5, -3); z > BACK + 1; z -= 2.0) this.put(row, 'p:fence_privacy', local(M, SL, ex, 0, z - 1, Math.PI / 2), { small: true });
    }
    // A tree in the side yard toward the next row, when the gap to the
    // neighbour is wide enough for a canopy (keeps deliverable streets leafy
    // without trees in the park strip in front of the porches).
    {
      const nx = side > 0 ? -1 : 1;
      const own = nx > 0 ? footMax : footMin;
      const nb = this._footprint(plan, i + 1, side);
      let far = nx * (HALF + 0.5);
      if (nb && nb.L !== L) far = nx > 0 ? Math.min(far + 8, nb.min + SEGMENT) : Math.max(far - 8, nb.max - SEGMENT);
      else if (nb && nb.L === L) far = own;
      const gap = Math.abs(far - own);
      if (gap > 4.2 && R.random() < 0.8) {
        const tx2 = (own + far) / 2;
        if (Math.abs(tx2) < HALF + 0.6 && !(drive && Math.abs(drive.x - tx2) < 2.2)) {
          this._tree(ctx, tx2, -1.6 - R.random() * 1.6, { scale: Math.min(1.05, 0.7 + (gap - 4.2) * 0.12) });
        }
      }
    }
    this._backYard(ctx, back);
    void s;
  }

  /** Footprint x range of the building in row j (in row j's slot frame), or null. */
  _footprint(plan, j, side) {
    const r = plan.row(j);
    if (!r.sides[side] || r.sides[side].kind === 'cross') return null;
    const L = this.layout(plan, j, side);
    if (!L) return null;
    const tx = L.Bs.elements[12] - (j === L.first ? 0 : L.nextX);
    return { L, min: tx + (L.mir > 0 ? L.m.box.minX : -L.m.box.maxX), max: tx + (L.mir > 0 ? L.m.box.maxX : -L.m.box.minX) };
  }

  // Which edge (+1/-1 in slot-local x) of row i borders a cross street on this side, or 0.
  _crossEdge(plan, i, side) {
    const nx = side > 0 ? -1 : 1; // sign of local x toward row i+1
    const c = (r) => r && (r.cross === 'both' || r.cross === side);
    if (c(plan.row(i + 1))) return nx;
    if (i > 0 && c(plan.row(i - 1))) return -nx;
    return 0;
  }

  _backYard(ctx, back) {
    const { row, SL, R } = ctx;
    const M = this._m[1];
    // Back fence: privacy boards, pickets, or nothing.
    const t = R.random();
    if (t < 0.7) for (let x = -HALF + 1; x < HALF; x += 2.0) this.put(row, 'p:fence_privacy', local(M, SL, x, 0, BACK, 0), { small: true });
    else if (t < 0.85) for (let x = -HALF + 1.04; x < HALF; x += 2.07) this.model(row, 'prop_fence_picket_2m', local(M, SL, x, 0, BACK, Math.PI), { small: true });
    // Shed in the back corner.
    if (back > -12.6 && R.random() < 0.45) {
      const x = (R.random() < 0.5 ? -1 : 1) * (3 + R.random() * 2.5);
      this.put(row, `p:shed_${'abc'[R.int(3)]}`, local(M, SL, x, 0, BACK + 1.7, (R.random() - 0.5) * 0.2 + (R.random() < 0.5 ? 0 : Math.PI)), { small: true });
    }
    // Back-yard trees (between this street and the next).
    const n = 1 + (R.random() < 0.6 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const x = -HALF + 1 + R.random() * (SEGMENT - 2);
      const z = back > -11 && R.random() < 0.4 ? -12.5 - R.random() * 2 : BACK - 2 - R.random() * 4;
      this._tree(ctx, x, z, { dist: LOD_BACK, scale: 0.95 + R.random() * 0.45 });
    }
  }

  _tree(ctx, x, z, { dist = LOD_NEAR, scale = 1, kind = null } = {}) {
    const { row, SL, R } = ctx;
    const t = R.random();
    const name = kind ?? (t < 0.45 ? 'tree_oak_a' : t < 0.8 ? 'tree_maple_a' : 'tree_pine_a');
    this.model(row, name, local(this._m[2], SL, x, 0, z, R.random() * 6.28, scale), { dist });
  }

  // The park strip: street trees, a streetlight, a hydrant. Nothing tall
  // beside or just before a deliverable porch (the chase camera looks over
  // that strip at the porch).
  _strip(ctx) {
    const { plan, i, side, row, SL, R, pr } = ctx;
    const M = this._m[1];
    const blocked = [];
    for (const j of [i - 1, i, i + 1]) {
      const pz = this.porchZ(plan, j, side);
      if (pz == null) continue;
      // world z in [pz - 2.5, pz + 10]  ->  slot-local x
      const a = (pz - 2.5 - pr.z) * side;
      const b = (pz + 10 - pr.z) * side;
      blocked.push([Math.min(a, b), Math.max(a, b)]);
    }
    const L = ctx.s.kind === 'building' || ctx.s.kind === 'cont' ? this.layout(plan, i, side) : null;
    const low = [];
    if (L) {
      const set = SET[L.setOf(i)];
      const d = this.anchorIn(L, i, set.driveway);
      const m = this.anchorIn(L, i, set.mailbox);
      const p = this.anchorIn(L, i, set.porch);
      if (d) low.push([d.x - 1.9, d.x + 1.9]);
      if (m && L.s.deliverable) low.push([m.x - 1.0, m.x + 1.0]);
      if (p) low.push([p.x - 1.0, p.x + 1.0]);
    }
    const ok = (x, list) => list.every(([a, b]) => x < a || x > b);
    const tall = (x) => ok(x, blocked) && ok(x, low) && Math.abs(x) < HALF - 0.6;
    // A street tree must not stand anywhere before a deliverable porch that
    // the chase camera will look past it at (its canopy dips into the view
    // line from ~17 m out): only long gaps between porches get one.
    const shade = [];
    for (let j = i - 2; j <= i + 2; j++) {
      const pz = this.porchZ(plan, j, side);
      if (pz == null) continue;
      const a = (pz - 3 - pr.z) * side;
      const b = (pz + 17 - pr.z) * side;
      shade.push([Math.min(a, b), Math.max(a, b)]);
    }
    const treeOk = (x) => tall(x) && ok(x, shade);
    // Streetlight on every third row, alternating sides.
    if ((i + (side > 0 ? 0 : 1)) % 3 === 0) {
      for (const x of [HALF - 1, -HALF + 1, 0, 3, -3]) {
        if (!tall(x)) continue;
        this.model(row, 'prop_streetlight', local(M, SL, x, 0, STRIP, 0));
        break;
      }
    }
    // Street trees: the block's species, irregular spacing (sparser on the
    // -X side, which the isometric camera looks across).
    const species = ['tree_oak_a', 'tree_maple_a', 'tree_oak_a', 'tree_maple_a', 'tree_pine_a'][(pr.block * 3 + (side > 0 ? 1 : 0)) % 5];
    let x = -HALF + 1 + R.random() * 3;
    while (x < HALF - 0.8) {
      if (treeOk(x) && R.random() < 0.8) {
        this._tree(ctx, x, STRIP, { kind: R.random() < 0.85 ? species : null, scale: 0.8 + R.random() * 0.3 });
        x += (side < 0 ? 9 : 6) + R.random() * 5;
      } else x += 0.7;
    }
    // A hydrant now and then.
    if (R.random() < 0.22) {
      const hx = -HALF + 1 + R.random() * (SEGMENT - 2);
      if (ok(hx, low)) this.model(row, 'prop_hydrant', local(M, SL, hx, 0, STRIP, Math.PI * R.random()), { small: true });
    }
  }

  // The far row: the next street's houses, their trees, beyond our back fences.
  _backRow(ctx) {
    const { plan, i, side, row, SL, R } = ctx;
    const M = this._m[1];
    const edge = this._crossEdge(plan, i, side);
    const t = R.random();
    if (!edge && t < 0.85) {
      let name;
      let lod = 1;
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
      const z = -23 - R.random() * (name === 'far_apt_a' ? 4 : 10);
      const x = (R.random() - 0.5) * (name === 'far_apt_a' ? 1 : 4);
      this.model(row, name, local(M, SL, x, 0, z, (R.random() - 0.5) * 0.12), { paint, mirror: R.random() < 0.5 && name.startsWith('house_'), lod });
    }
    // Tree clumps between and behind.
    if (this.models.has('far_tree_clump')) {
      this.model(row, 'far_tree_clump', local(M, SL, (R.random() - 0.5) * 10, 0, -44 - R.random() * 14, R.random() * 6.28, 0.9 + R.random() * 0.5));
      if (R.random() < 0.5 && !edge) this.model(row, 'far_tree_clump', local(M, SL, (R.random() < 0.5 ? -1 : 1) * 7, 0, -27 - R.random() * 6, R.random() * 6.28, 0.7 + R.random() * 0.3));
    }
    if (edge) this._tree(ctx, -edge * 3, -26 - R.random() * 6, { dist: LOD_BACK, scale: 1.1 });
  }

  // A pocket park: path, benches, trees, a bed and a sandbox.
  _park(ctx) {
    const { row, SL, R } = ctx;
    const M = this._m[1];
    const cz = -8.5;
    this.put(row, 'p:slab_walk', local(M, SL, 0, 0, cz / 2, 0, 1.4, 1, -cz - 1.5));
    this.put(row, 'p:slab_walk', local(M, SL, 0, 0, cz - 0.5, 0, 4.5, 1, 4.5));
    for (const sgn of [-1, 1]) {
      this.put(row, 'p:bench', local(M, SL, sgn * 3.0, 0, cz - 0.5, -sgn * Math.PI / 2), { small: true });
      this._tree(ctx, sgn * (4.6 + R.random() * 1.2), -3.5 - R.random() * 2, { scale: 1 + R.random() * 0.3 });
      this._tree(ctx, sgn * (3 + R.random() * 3), -13 - R.random() * 2, { dist: LOD_BACK, scale: 1.1 + R.random() * 0.3 });
      for (let x = sgn * 1.9; Math.abs(x) < HALF - 0.6; x += sgn * 2) this.model(row, 'prop_hedge_2m', local(M, SL, x + sgn * 0.0, 0, -0.35, 0, 1, 0.7, 1), { small: true });
    }
    this.put(row, `p:bed_${R.int(3)}`, local(M, SL, 0, 0, cz - 3.4, 0), { small: true });
    if (R.random() < 0.6) this.put(row, 'p:sandbox', local(M, SL, (R.random() < 0.5 ? -1 : 1) * 4.5, 0, -11, 0.2), { small: true });
    this._backYard(ctx, 0);
  }

  // A vacant lot: dry grass, a broken fence, a sign.
  _empty(ctx) {
    const { row, SL, R } = ctx;
    const M = this._m[1];
    this.put(row, 'p:patch_dry', local(M, SL, 0, 0.005, -7.5, 0, 14.2, 1, 14));
    for (let c = -HALF + 1.05; c <= HALF - 1; c += 2.07) {
      this.model(row, 'prop_fence_post', local(M, SL, c - 1.04, 0, -0.12, 0), { small: true });
      if (R.random() < 0.55) this.model(row, 'prop_fence_picket_2m', local(M, SL, c, 0, -0.12, (R.random() - 0.5) * 0.06), { small: true });
    }
    this.put(row, 'p:yard_sign', local(M, SL, (R.random() - 0.5) * 8, 0, -1.6, (R.random() - 0.5) * 0.3), { small: true });
    for (let k = 0; k < 3; k++) this.model(row, R.random() < 0.5 ? 'prop_bush_a' : 'prop_bush_b', local(M, SL, (R.random() - 0.5) * 12, 0, -3 - R.random() * 10, R.random() * 6, 0.9 + R.random() * 0.6), { small: true });
    if (R.random() < 0.7) this._tree(ctx, (R.random() - 0.5) * 8, -11 - R.random() * 3, { dist: LOD_BACK, scale: 1.2 });
    this._backYard(ctx, 0);
  }

  // A cross street on this side: corner furniture and houses lining it, into the fog.
  _cross(ctx) {
    const { row, SL, R } = ctx;
    const M = this._m[1];
    // Stop sign on the right of traffic arriving at the main road (slot-local -x).
    this.put(row, 'p:stop_sign', local(M, SL, -4.7, 0, -0.2, Math.PI));
    this.model(row, 'prop_streetlight', local(M, SL, 5.4, 0, STRIP, 0));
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
      this.model(row, 'prop_streetlight', local(M, SL, sgn * 4.6, 0, -22 - R.random() * 8, sgn > 0 ? Math.PI / 2 : -Math.PI / 2));
    }
  }
}
