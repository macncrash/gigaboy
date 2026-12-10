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
// S1b: materials that differ only by a few hundredths of roughness share a
// batch (one draw call and one shadow call fewer each): wood and brick draw
// with the base material (all three are vertex-coloured, unpainted), cloth
// with siding (both take paint A). Per-material tints still apply.
const SHARE = { M_Wood: 'M_Base', M_Brick: 'M_Base', M_Cloth: 'M_Siding' };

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
    for (const [mat, geometry] of Object.entries(parts)) {
      if (!geometry) continue;
      const bmat = SHARE[mat] ?? mat; // S1b: shared batches
      const batch = flat ? `${bmat}|flat` : glass && mat === 'M_Glass' ? 'M_Glass|bldg' : bmat; // B3: |bldg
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
      const slot = b.bm.userData.paint;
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
