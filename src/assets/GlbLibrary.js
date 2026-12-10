// Loads the inlined GLB pack and hands out instances that share geometry and
// library materials. (Phase 0: standalone; folded into AssetLibrary after the
// module split lands.)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { unpack, CATALOG } from './pack.js';
import { materials } from '../render/MaterialLibrary.js';
import { buildShadowProxies } from './shadowProxy.js';
import { yieldTask } from './schedule.js';

const RESERVED = /^(lod[01]|wheel_\w+|steer_pivot|crank|pedal_[LR]|rotor_\w+|boom_pivot|lid|flag|beacon|window_pane(_2)?|lamp_[LR]|door_\w+|boom|glow_\w+|var_\w+|head)$/;
const records = new Map(); // name -> { scene, clips, skinned, anchors, colliders, tris }
const SLICE_MS = 40; // longest stretch of GLB parsing between yields

function process(name, gltf) {
  const scene = gltf.scene;
  scene.name = name;
  const anchors = {};
  const colliders = [];
  const remove = [];
  let skinned = false;
  let tris = 0;
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (o.isMesh) {
      const src = Array.isArray(o.material) ? o.material[0] : o.material;
      o.userData.gbMat = materials.has(src.name) ? src.name : 'M_Base';
      o.material = materials.get(o.userData.gbMat);
      o.geometry.userData.gbShared = true;
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.isSkinnedMesh) { skinned = true; o.frustumCulled = false; }
      const g = o.geometry;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    } else if (o.name.startsWith('anchor_') && o.parent === scene) {
      anchors[o.name.slice(7)] = o.position.clone();
      remove.push(o);
    } else if (o.name.startsWith('col_box_')) {
      colliders.push({ center: o.getWorldPosition(new THREE.Vector3()), half: o.getWorldScale(new THREE.Vector3()) });
      remove.push(o);
    }
  });
  for (const o of remove) o.removeFromParent();
  return { scene, clips: gltf.animations, skinned, anchors, colliders, tris };
}

export const glbs = {
  catalog: CATALOG,

  // Parsing ~180 GLBs is a few hundred ms of main-thread work on a laptop and
  // several seconds on a slow phone. Parsed one after another with a yield to
  // the event loop every SLICE_MS, so no single task blocks the page (the
  // loading card animates, input is not dead) — same total work, same result.
  async loadAll(onProgress) {
    const buffers = await unpack();
    await MeshoptDecoder.ready;
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    let done = 0;
    let slice = performance.now();
    for (const [name, buf] of buffers) {
      const gltf = await loader.parseAsync(buf, '');
      records.set(name, process(name, gltf));
      onProgress?.(++done / buffers.size);
      if (performance.now() - slice > SLICE_MS) {
        await yieldTask();
        slice = performance.now();
      }
    }
    return records.size;
  },

  has(name) { return records.has(name); },
  list() { return [...records].map(([name, r]) => ({ name, tris: r.tris, skinned: r.skinned, clips: r.clips.map((c) => c.name) })); },
  clips(name) { return records.get(name)?.clips ?? []; },

  // opts.paint = { A, B, C, skin } palette keys/hex (defaults from the catalogue);
  // opts.lod = 0 | 1 (hides the other LOD node when the asset has both).
  instance(name, opts = {}) {
    const rec = records.get(name);
    if (!rec) return null;
    // Merged depth-only stand-ins for the shadow pass (see shadowProxy.js),
    // built the first time a model is instanced.
    if (!rec.proxied) {
      rec.proxied = true;
      buildShadowProxies(name, rec.scene);
    }
    const obj = rec.skinned ? SkeletonUtils.clone(rec.scene) : rec.scene.clone();
    const paint = { ...(CATALOG[name]?.paint ?? {}), ...(opts.paint ?? {}) };
    const nodes = {};
    obj.traverse((o) => {
      if (o.isMesh && materials.slotOf(o.userData.gbMat)) o.material = materials.get(o.userData.gbMat, paint);
      if (RESERVED.test(o.name) || o.name.startsWith('anchor_')) nodes[o.name] = o;
    });
    const lod = opts.lod ?? 0;
    if (nodes.lod0 && nodes.lod1) { nodes.lod0.visible = lod === 0; nodes.lod1.visible = lod === 1; }
    obj.userData.gb = { name, placeholder: false, anchors: rec.anchors, colliders: rec.colliders, nodes, clips: rec.clips };
    return obj;
  },
};

// Static parts for batching: one dequantised Float32 geometry per material,
// with every node transform baked in (asset-local space). Cached and shared.
const partsCache = new Map();
function toFloat(attr) {
  if (attr.array instanceof Float32Array && !attr.isInterleavedBufferAttribute) return attr.clone();
  const out = new Float32Array(attr.count * attr.itemSize);
  const v = new THREE.Vector4();
  for (let i = 0; i < attr.count; i++) {
    v.fromBufferAttribute(attr, i); // applies normalisation
    out[i * attr.itemSize] = v.x;
    if (attr.itemSize > 1) out[i * attr.itemSize + 1] = v.y;
    if (attr.itemSize > 2) out[i * attr.itemSize + 2] = v.z;
    if (attr.itemSize > 3) out[i * attr.itemSize + 3] = v.w;
  }
  return new THREE.BufferAttribute(out, attr.itemSize);
}

glbs.parts = function parts(name, lod = 0) {
  const key = `${name}|${lod}`;
  if (partsCache.has(key)) return partsCache.get(key);
  const rec = records.get(name);
  if (!rec) return [];
  const skip = rec.scene.getObjectByName(lod === 0 ? 'lod1' : 'lod0');
  const byMat = new Map();
  rec.scene.updateMatrixWorld(true);
  rec.scene.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    for (let p = o; p; p = p.parent) if (p === skip) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', toFloat(o.geometry.attributes.position));
    g.setAttribute('normal', toFloat(o.geometry.attributes.normal));
    const c = o.geometry.attributes.color;
    const col = toFloat(c);
    g.setAttribute('color', col.itemSize === 3 ? col : new THREE.BufferAttribute(Float32Array.from({ length: c.count * 3 }, (_, i) => col.array[Math.floor(i / 3) * col.itemSize + (i % 3)]), 3));
    g.setIndex(o.geometry.index ? Array.from(o.geometry.index.array) : [...Array(c.count).keys()]);
    g.applyMatrix4(o.matrixWorld);
    (byMat.get(o.userData.gbMat) ?? byMat.set(o.userData.gbMat, []).get(o.userData.gbMat)).push(g);
  });
  const out = [];
  for (const [materialKey, list] of byMat) {
    const merged = list.length === 1 ? list[0] : mergeGeometries(list);
    merged.userData.gbShared = true;
    out.push({ materialKey, geometry: merged });
  }
  partsCache.set(key, out);
  return out;
};

function mergeGeometries(list) {
  let vCount = 0, iCount = 0;
  for (const g of list) { vCount += g.attributes.position.count; iCount += g.index.count; }
  const pos = new Float32Array(vCount * 3), nor = new Float32Array(vCount * 3), col = new Float32Array(vCount * 3);
  const idx = new Uint32Array(iCount);
  let vo = 0, io = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, vo * 3);
    nor.set(g.attributes.normal.array, vo * 3);
    col.set(g.attributes.color.array, vo * 3);
    const src = g.index.array;
    for (let i = 0; i < src.length; i++) idx[io + i] = src[i] + vo;
    vo += g.attributes.position.count; io += src.length;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  m.setAttribute('color', new THREE.BufferAttribute(col, 3));
  m.setIndex(new THREE.BufferAttribute(idx, 1));
  return m;
}
