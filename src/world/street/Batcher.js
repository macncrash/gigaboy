// Batcher: every static piece of the street drawn through a handful of
// THREE.BatchedMesh objects — one per library material (plus a no-shadow
// "flat" batch for ground slabs and an emissive "lit" batch for night
// windows). Paint slots are drawn with a white material and the paint as the
// per-instance colour (vertex colour x material colour x instance colour, the
// same product the unbatched model gets).
//
// Geometry is registered once (define) and uploaded once (build); streaming
// only adds/removes instances, so there are no buffer rebuilds while riding.
// The batches live for the page and are reused across shifts (reset clears
// the instances), which keeps the leak gate flat.
import * as THREE from 'three';
import { materials } from '../../render/MaterialLibrary.js';
import { occluderVariant } from '../../render/camera/Occlusion.js';
import { streetLit } from '../../render/StreetLights.js'; // B3: lamp pools, wet ground, lit windows

const WHITE = new THREE.Color(1, 1, 1);
const PAINT_WHITE = { A: 'white', B: 'white', C: 'white', skin: 'white' };
// S1b: the plain diffuse materials (roughness 0.8-0.9, no metal, no env)
// share one batch: one draw call and one shadow call each instead of seven.
// The shiny ones (car paint, metal, the glass of cars and props: env-mapped,
// low roughness) share another, drawn with the car paint (metal a little less
// metallic, glass a little less glossy than alone). Buildings' glass keeps its
// own batch (B3: it lights up at night).
// The paint slot is chosen per part (its own material's slot), so siding
// still takes paint A, trim B and roof C; per-material tints still apply.
// Z2: each window of a building's glass gets its own random number (aWin),
// so night windows light one by one, not a whole storey at once. A window
// is a cluster of glass pieces (panes split by mullions) closer than CLUSTER.
const CLUSTER = 0.3;
const winCache = new WeakMap();
function withWindowIds(g) {
  let out = winCache.get(g);
  if (out) return out;
  const P = g.attributes.position.array;
  const nV = P.length / 3;
  const idx = g.index.array;
  // weld vertices by position, then union triangles that share a vertex
  const parent = new Int32Array(nV).map((_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const join = (a, b) => {
    a = find(a);
    b = find(b);
    if (a !== b) parent[a] = b;
  };
  const weld = new Map();
  for (let i = 0; i < nV; i++) {
    const k = `${Math.round(P[i * 3] * 200)},${Math.round(P[i * 3 + 1] * 200)},${Math.round(P[i * 3 + 2] * 200)}`;
    const j = weld.get(k);
    if (j == null) weld.set(k, i);
    else join(i, j);
  }
  for (let t = 0; t < idx.length; t += 3) {
    join(idx[t], idx[t + 1]);
    join(idx[t], idx[t + 2]);
  }
  // bounding boxes of the pieces; pieces closer than CLUSTER are one window
  const box = new Map();
  for (let i = 0; i < nV; i++) {
    const r = find(i);
    let b = box.get(r);
    if (!b) box.set(r, (b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
    for (let a = 0; a < 3; a++) {
      const v = P[i * 3 + a];
      if (v < b[a]) b[a] = v;
      if (v > b[a + 3]) b[a + 3] = v;
    }
  }
  const roots = [...box.keys()];
  const win = new Map(roots.map((r) => [r, r]));
  const wf = (r) => {
    while (win.get(r) !== r) r = win.get(r);
    return r;
  };
  if (roots.length < 1500) {
    for (let i = 0; i < roots.length; i++) {
      const a = box.get(roots[i]);
      for (let j = i + 1; j < roots.length; j++) {
        const b = box.get(roots[j]);
        if (a[0] - CLUSTER > b[3] || b[0] - CLUSTER > a[3] || a[1] - CLUSTER > b[4] || b[1] - CLUSTER > a[4] || a[2] - CLUSTER > b[5] || b[2] - CLUSTER > a[5]) continue;
        const x = wf(roots[i]);
        const y = wf(roots[j]);
        if (x !== y) win.set(x, y);
      }
    }
  }
  const ids = new Float32Array(nV);
  for (let i = 0; i < nV; i++) {
    const b = box.get(wf(find(i)));
    const h = Math.sin(b[0] * 12.9898 + b[1] * 78.233 + b[2] * 37.719) * 43758.5453;
    ids[i] = h - Math.floor(h);
  }
  out = g.clone();
  out.setAttribute('aWin', new THREE.BufferAttribute(ids, 1));
  out.userData.gbShared = true;
  winCache.set(g, out);
  return out;
}

const SHARE = { M_Wood: 'M_Base', M_Brick: 'M_Base', M_Cloth: 'M_Base', M_Siding: 'M_Base', M_Trim: 'M_Base', M_Roof: 'M_Base', M_Metal: 'M_CarPaint', M_Glass: 'M_CarPaint' };

export class Batcher {
  /** @param litMaterial  emissive glass for lit windows (shared, owned by the caller) */
  constructor(root, litMaterial) {
    this.root = root;
    this.lit = litMaterial;
    this.defs = new Map(); // key -> [{ batch, geometry }]
    this.batches = new Map(); // batch key -> { bm, gids: Map(def key -> gid), live }
    this.built = false;
    this.items = new Set();
  }

  /**
   * Register geometry under `key`: parts = { [materialKey]: geometry }.
   * flat: drawn without shadows. lit: also register M_Glass parts in the lit batch.
   * glass (B3): a building — its M_Glass goes to the 'M_Glass|bldg' batch, whose windows light up at night.
   */
  define(key, parts, { flat = false, lit = false, glass = false } = {}) {
    if (this.built) throw new Error(`[street] define(${key}) after build`);
    const list = [];
    const litList = [];
    for (const [mat, g0] of Object.entries(parts)) {
      if (!g0) continue;
      const geometry = glass && mat === 'M_Glass' && !flat ? withWindowIds(g0) : g0; // Z2
      const bmat = glass && mat === 'M_Glass' && !flat ? mat : SHARE[mat] ?? mat; // S1b: shared batches (not a building's glass)
      const batch = flat ? `${bmat}|flat` : glass && mat === 'M_Glass' ? 'M_Glass|bldg' : bmat; // B3: |bldg (by its own material, not the shared one)
      list.push({ batch, mat, bmat, geometry });
      litList.push({ batch: mat === 'M_Glass' ? 'LIT' : batch, mat, bmat, geometry });
    }
    if (list.length) this.defs.set(key, list);
    if (lit && litList.some((d) => d.batch === 'LIT')) this.defs.set(`${key}#lit`, litList);
    return list.length > 0;
  }

  has(key) {
    return this.defs.has(key);
  }

  /** Create the batches with exactly the room the registered geometry needs. */
  build() {
    if (this.built) return;
    this.built = true;
    const sizes = new Map();
    for (const list of this.defs.values()) {
      for (const { batch, bmat: mat, geometry } of list) {
        const s = sizes.get(batch) ?? sizes.set(batch, { mat, v: 0, i: 0, n: 0 }).get(batch);
        s.v += geometry.attributes.position.count;
        s.i += geometry.index.count;
        s.n++;
      }
    }
    for (const [key, s] of sizes) {
      // Roadside scenery may be cut away in front of the rider / next porch;
      // flat ground batches never are, so they keep the plain program.
      const base = key === 'LIT' ? this.lit : materials.get(s.mat, PAINT_WHITE);
      let material = key.endsWith('|flat') ? base : occluderVariant(base);
      // B3: street light pools / damp ground / night windows (not on glowing parts)
      if (key !== 'LIT' && s.mat !== 'M_Emit') material = streetLit(material, { damp: key.endsWith('|flat'), windows: key === 'M_Glass|bldg' });
      const bm = new THREE.BatchedMesh(512, s.v, s.i, material);
      bm.name = `street:${key}`;
      bm.frustumCulled = false; // per-instance culling still runs
      bm.castShadow = !key.endsWith('|flat') && key !== 'LIT' && s.mat !== 'M_Emit';
      bm.receiveShadow = true;
      bm.userData.gbShared = false;
      bm.userData.paint = materials.slotOf(s.mat);
      this.batches.set(key, { bm, gids: new Map(), live: 0, cap: 512 });
      this.root.add(bm);
    }
    for (const [key, list] of this.defs) {
      for (const d of list) {
        const b = this.batches.get(d.batch);
        b.gids.set(`${key}|${d.mat}`, b.bm.addGeometry(d.geometry)); // S1b: several materials may share a batch
      }
    }
  }

  /**
   * Place `key` at world `matrix`. paint = { A, B, C } THREE.Colors (paint
   * slots), tint = colour for non-paint parts (default white), or (B3) a map
   * { [materialKey]: colour } for some parts only. Returns an
   * item (pass to setVisible / setMatrix / remove), or null if undefined.
   */
  add(key, matrix, paint = null, tint = null) {
    const list = this.defs.get(key);
    if (!list) return null;
    const item = { key, entries: [], visible: true };
    for (const d of list) {
      const b = this.batches.get(d.batch);
      if (b.live >= b.cap) {
        b.cap = Math.ceil(b.cap * 1.6);
        b.bm.setInstanceCount(b.cap);
      }
      const id = b.bm.addInstance(b.gids.get(`${key}|${d.mat}`));
      b.live++;
      b.bm.setMatrixAt(id, matrix);
      const slot = materials.slotOf(d.mat); // S1b: per part (shared batches)
      b.bm.setColorAt(id, (slot && paint?.[slot]) || (tint && !tint.isColor ? tint[d.mat] : tint) || WHITE); // B3: per-material tint
      item.entries.push(b, id);
    }
    this.items.add(item);
    return item;
  }

  setVisible(item, v) {
    if (!item || item.visible === v) return;
    item.visible = v;
    const e = item.entries;
    for (let i = 0; i < e.length; i += 2) e[i].bm.setVisibleAt(e[i + 1], v);
  }

  setMatrix(item, matrix) {
    if (!item) return;
    const e = item.entries;
    for (let i = 0; i < e.length; i += 2) e[i].bm.setMatrixAt(e[i + 1], matrix);
  }

  remove(item) {
    if (!item || !this.items.delete(item)) return;
    const e = item.entries;
    for (let i = 0; i < e.length; i += 2) {
      e[i].bm.deleteInstance(e[i + 1]);
      e[i].live--;
    }
    item.entries = [];
  }

  reset() {
    for (const item of [...this.items]) this.remove(item);
  }

  stats() {
    const out = {};
    for (const [k, b] of this.batches) out[k] = b.live;
    return out;
  }

  dispose() {
    this.reset();
    for (const { bm } of this.batches.values()) {
      this.root.remove(bm);
      bm.dispose(); // its own merged buffers + data textures; the material is the library's
    }
    this.batches.clear();
    this.built = false;
  }
}
