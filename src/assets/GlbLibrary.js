// Loads the inlined GLB pack and hands out instances that share geometry and
// library materials. (Phase 0: standalone; folded into AssetLibrary after the
// module split lands.)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { unpack, CATALOG } from './pack.js';
import { materials } from '../render/MaterialLibrary.js';

const RESERVED = /^(lod[01]|wheel_\w+|steer_pivot|crank|pedal_[LR]|rotor_\w+|boom_pivot|lid|flag|beacon|window_pane|lamp_[LR]|door_[LR])$/;
const records = new Map(); // name -> { scene, clips, skinned, anchors, colliders, tris }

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

  async loadAll(onProgress) {
    const buffers = unpack();
    await MeshoptDecoder.ready;
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    let done = 0;
    await Promise.all([...buffers].map(async ([name, buf]) => {
      const gltf = await loader.parseAsync(buf, '');
      records.set(name, process(name, gltf));
      onProgress?.(++done / buffers.size);
    }));
    return records.size;
  },

  has(name) { return records.has(name); },
  list() { return [...records].map(([name, r]) => ({ name, tris: r.tris, skinned: r.skinned, clips: r.clips.map((c) => c.name) })); },
  clips(name) { return records.get(name)?.clips ?? []; },

  // opts.paint = { A, B, skin } palette keys/hex (defaults from the catalogue);
  // opts.lod = 0 | 1 (hides the other LOD node when the asset has both).
  instance(name, opts = {}) {
    const rec = records.get(name);
    if (!rec) return null;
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
