// Shadow proxies: one merged depth-only mesh per rigid part of a GLB.
//
// A GLB arrives with its meshes split per material (a van is body, glass,
// lamps, paint and two meshes per wheel: 13 draws). The main pass needs those
// materials; the shadow pass does not — every caster there uses the same
// depth material. So, the first time a dynamic model is instanced, its rigid
// parts are merged into one position-only `ShadowProxy` per moving node
// (the body with its wheels, a gate's boom, a bot's lid ...). Then:
//
//   - the real meshes move to layer MAIN_LAYER: the main camera sees them,
//     the shadow pass does not;
//   - the proxy is a Mesh only while the shadow pass runs (`isMesh` reads a
//     module flag), so the main pass, street batching (kit.js), disposal and
//     every `traverse(o => o.isMesh && ...)` in game code never see it;
//   - its castShadow follows the first real mesh it stands for, so callers
//     that switch a model's shadow on or off keep working unchanged;
//   - it sits under the node it merges, so it inherits that node's motion
//     and visibility (lod / variant switches, a hidden train).
//
// Parts smaller than SMALL_M (and much smaller than the model) cast nothing:
// signal lamps, beacons, pedals, mirrors, trim.
//
// installShadowPass() (render/ShadowRig.js) flips the flag and the camera
// layers around WebGLShadowMap.render.
import * as THREE from 'three';

export const MAIN_LAYER = 1;
export const MAIN_BIT = 1 << MAIN_LAYER;

let shadowPass = false;
/** Called by the shadow-pass wrapper only. */
export function setShadowPass(on) {
  shadowPass = on;
}

// Moving or switchable nodes: each gets its own proxy. Wheels (spin about
// their own axis: same silhouette), `boom` under its pivot and `lod0` without
// a `lod1` are rigid with their parent.
const MOVING = /^(steer_pivot|crank|pedal_[LR]|rotor_\w+|boom_pivot|lid|flag|beacon|window_pane(_2)?|lamp_[LR]|door_\w+|glow_\w+|var_\w+|head)$/;
// Live-instanced (dynamic) models. Street scenery is batched from parts()/kit.js
// and never reaches the shadow pass as instances.
const DYNAMIC = /^(veh_|bot_|pickup_|proj_|char_|prop_crossing_signal|prop_ringcam_post|prop_package_)/;
const SMALL_M = 0.35;

const _inv = new THREE.Matrix4();
const _rel = new THREE.Matrix4();
const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _v = new THREE.Vector3();

const proxyMaterials = new Map(); // side -> MeshBasicMaterial (never drawn in the main pass)
function proxyMaterial(side) {
  let m = proxyMaterials.get(side);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ side, colorWrite: false });
    m.userData.gbShared = true;
    proxyMaterials.set(side, m);
  }
  return m;
}

export class ShadowProxy extends THREE.Mesh {
  get isMesh() {
    return shadowPass;
  }
  set isMesh(_) {} // Mesh's constructor assigns it

  get castShadow() {
    const s = this._source();
    return s ? s.castShadow : false;
  }
  set castShadow(_) {}

  // The real mesh this proxy speaks for: a child-index path from the parent,
  // so it resolves inside every clone.
  _source() {
    if (this._src !== undefined) return this._src;
    let o = this.parent;
    for (const i of this.userData.gbProxySrc || []) o = o?.children[i];
    this._src = o && o !== this.parent ? o : null;
    return this._src;
  }
}
ShadowProxy.prototype.isShadowProxy = true;

function meshBox(m) {
  const g = m.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  return _box.copy(g.boundingBox).applyMatrix4(m.matrixWorld);
}

function ownerOf(o, root, hasLod1) {
  for (let p = o.parent; p && p !== root; p = p.parent) {
    if (MOVING.test(p.name) || (hasLod1 && /^lod[01]$/.test(p.name))) return p;
  }
  return root;
}

function pathFrom(owner, o) {
  const path = [];
  for (let q = o; q && q !== owner; q = q.parent) path.unshift(q.parent.children.indexOf(q));
  return path;
}

function positions(geom, matrix) {
  const a = geom.attributes.position;
  const out = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) {
    _v.fromBufferAttribute(a, i).applyMatrix4(matrix); // fromBufferAttribute de-normalises
    out[i * 3] = _v.x;
    out[i * 3 + 1] = _v.y;
    out[i * 3 + 2] = _v.z;
  }
  return out;
}

function merge(list) {
  let vc = 0, ic = 0;
  for (const { geom } of list) {
    vc += geom.attributes.position.count;
    ic += geom.index ? geom.index.count : geom.attributes.position.count;
  }
  const pos = new Float32Array(vc * 3);
  const idx = vc > 65535 ? new Uint32Array(ic) : new Uint16Array(ic);
  let vo = 0, io = 0;
  for (const { geom, matrix } of list) {
    const n = geom.attributes.position.count;
    pos.set(positions(geom, matrix), vo * 3);
    if (geom.index) {
      const src = geom.index.array;
      for (let i = 0; i < geom.index.count; i++) idx[io + i] = src[i] + vo;
      io += geom.index.count;
    } else {
      for (let i = 0; i < n; i++) idx[io + i] = vo + i;
      io += n;
    }
    vo += n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.userData.gbShared = true;
  return g;
}

/**
 * Give a loaded GLB scene its shadow proxies (once; returns the number of
 * shadow draws saved). Skinned meshes keep casting themselves, except tiny ones.
 */
export function buildShadowProxies(name, scene) {
  if (!DYNAMIC.test(name)) return 0;
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse((o) => {
    if (o.isMesh && !o.isShadowProxy) meshes.push(o);
  });
  if (!meshes.length) return 0;
  const all = new THREE.Box3();
  for (const m of meshes) all.union(meshBox(m));
  const modelMax = Math.max(...all.getSize(_size).toArray());
  const hasLod1 = !!scene.getObjectByName('lod1');
  const groups = new Map(); // owner -> side -> [{ mesh, geom, matrix }]
  let before = 0;
  for (const m of meshes) {
    before++;
    const partMax = Math.max(...meshBox(m).getSize(_size).toArray());
    const tiny = partMax < SMALL_M && partMax < modelMax * 0.25;
    if (m.isSkinnedMesh) {
      if (tiny) m.layers.set(MAIN_LAYER); // e.g. the rider's visor LED
      continue;
    }
    m.layers.set(MAIN_LAYER);
    if (tiny) continue;
    const owner = ownerOf(m, scene, hasLod1);
    const side = (Array.isArray(m.material) ? m.material[0] : m.material)?.side ?? THREE.FrontSide;
    _inv.copy(owner.matrixWorld).invert();
    _rel.multiplyMatrices(_inv, m.matrixWorld);
    if (!groups.has(owner)) groups.set(owner, new Map());
    const bySide = groups.get(owner);
    if (!bySide.has(side)) bySide.set(side, []);
    bySide.get(side).push({ mesh: m, geom: m.geometry, matrix: _rel.clone() });
  }
  let after = 0;
  for (const [owner, bySide] of groups) {
    for (const [side, list] of bySide) {
      const proxy = new ShadowProxy(merge(list), proxyMaterial(side));
      proxy.name = `${owner.name || name}_shadow`;
      proxy.userData.gbProxySrc = pathFrom(owner, list[0].mesh);
      proxy.receiveShadow = false;
      owner.add(proxy);
      after++;
    }
  }
  return before - after;
}

