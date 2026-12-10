// Keeps one directional shadow map over a moving region.
//
// Stability: the shadow camera's size and orientation only change when the
// sun or the covered region's SIZE changes (a preset, a camera mode, a
// resize) — never while riding. Each frame the region only translates, and
// its centre is snapped to whole shadow texels in light space, so shadow
// edges do not crawl or shimmer as the camera travels or steers.
//
// Two ways to place it:
//   update(focus)            a square of `radius` around a point (viewer, legacy)
//   fitBox(center, half)     the light-space bounds of a world box — the
//                            street slice the camera can see — so no texels
//                            are spent on lawn nobody looks at
import * as THREE from 'three';
import { MAIN_BIT, setShadowPass } from '../assets/shadowProxy.js';

const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();

export class ShadowRig {
  constructor(light, { size = 2048, radius = 40, depth = 160 } = {}) {
    this.light = light;
    this.right = new THREE.Vector3(1, 0, 0);
    this.up = new THREE.Vector3(0, 0, -1);
    this.dir = new THREE.Vector3(0, 1, 0);
    this.focus = new THREE.Vector3();
    this.half = new THREE.Vector3(); // fitted box half-extents (0 = square mode)
    this.ext = { w: 0, h: 0, d0: 0, d1: 0 }; // light-space extents of the box
    light.castShadow = true;
    // Bias in light-depth units; normalBias in metres, ~1 texel (set below).
    // Small values: the porches, fences and the rider stay attached to their
    // shadows (no peter-panning); slope acne on siding is handled by normalBias.
    light.shadow.bias = -0.00025;
    this.configure({ size, radius, depth });
  }

  configure({ size = this.size, radius = this.radius, depth = this.depth }) {
    this.size = size; this.radius = radius; this.depth = depth;
    const s = this.light.shadow;
    if (s.mapSize.x !== size) { s.mapSize.set(size, size); s.map?.dispose(); s.map = null; }
    this.half.set(0, 0, 0);
    this._frame(-radius, radius, radius, -radius, 1, depth);
  }

  _frame(left, right, top, bottom, near, far) {
    const c = this.light.shadow.camera;
    if (c.left === left && c.right === right && c.top === top && c.bottom === bottom && c.near === near && c.far === far) return;
    Object.assign(c, { left, right, top, bottom, near, far });
    c.updateProjectionMatrix();
    // ~1 texel along the normal: no acne on siding, no visible offset
    const texel = Math.max(right - left, top - bottom) / this.size;
    this.light.shadow.normalBias = texel * 0.9;
  }

  // dir: unit vector from the scene toward the sun
  setDirection(dir) {
    this.dir.copy(dir).normalize();
    if (Math.abs(this.dir.y) > 0.999) this.right.set(1, 0, 0);
    else this.right.crossVectors(UP, this.dir).normalize();
    this.up.crossVectors(this.dir, this.right).normalize();
    if (this.half.lengthSq() > 0) {
      const h = this.half.clone();
      this.half.set(0, 0, 0);
      this._fitExtents(h);
    }
  }

  _snap(focus, tx, ty) {
    const x = focus.dot(this.right), y = focus.dot(this.up);
    this.focus.copy(focus)
      .addScaledVector(this.right, Math.round(x / tx) * tx - x)
      .addScaledVector(this.up, Math.round(y / ty) * ty - y);
  }

  update(focus) {
    if (this.half.lengthSq() > 0) { this.half.set(0, 0, 0); this.configure({}); }
    const texel = (this.radius * 2) / this.size;
    this._snap(focus, texel, texel);
    this.light.target.position.copy(this.focus);
    this.light.position.copy(this.focus).addScaledVector(this.dir, this.depth / 2);
    this.light.target.updateMatrixWorld();
  }

  _fitExtents(half) {
    if (this.half.equals(half)) return;
    this.half.copy(half);
    let r0 = Infinity, r1 = -Infinity, u0 = Infinity, u1 = -Infinity, d0 = Infinity, d1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      _p.set(i & 1 ? half.x : -half.x, i & 2 ? half.y : -half.y, i & 4 ? half.z : -half.z);
      const r = _p.dot(this.right), u = _p.dot(this.up), d = _p.dot(this.dir);
      r0 = Math.min(r0, r); r1 = Math.max(r1, r);
      u0 = Math.min(u0, u); u1 = Math.max(u1, u);
      d0 = Math.min(d0, d); d1 = Math.max(d1, d);
    }
    // round up to whole metres so tiny float differences never resize the map
    const w = Math.ceil((r1 - r0) / 2), h = Math.ceil((u1 - u0) / 2);
    this.ext = { w, h, d0, d1 };
    // light sits beyond the box (+ room for tall casters just outside it)
    const lift = 30;
    this._frame(-w, w, h, -h, 0.5, d1 - d0 + lift + 1);
    this._lift = d1 + lift;
  }

  /** Cover the world box centred at `center` with half-extents `half`. */
  fitBox(center, half) {
    this._fitExtents(half);
    const { w, h } = this.ext;
    this._snap(center, (2 * w) / this.size, (2 * h) / this.size);
    this.light.target.position.copy(this.focus);
    this.light.position.copy(this.focus).addScaledVector(this.dir, this._lift);
    this.light.target.updateMatrixWorld();
  }
}

// ---------------------------------------------------------------------------
// The shadow pass around WebGLShadowMap.render (installed once by main.js).
//
//  - Shadow proxies (assets/shadowProxy.js) stand in for dynamic models: the
//    real meshes live on MAIN_LAYER, which every rendering camera sees and
//    the shadow pass (which tests objects against the MAIN camera's layers)
//    does not; proxies are Meshes only while the pass runs.
//  - When the tier no longer wants shadows (a runtime step-down to low; the
//    lit programs keep their shadow code, toggling it would recompile them
//    all), the map is cleared instead of drawn: no casters, no shadow draws.
//  - renderer.shadowMap.gbCalls: draw calls of the last shadow pass
//    (three resets info.render right after it, so it is counted here).
const EMPTY = new THREE.Scene();

export function installShadowPass(renderer, quality) {
  const sm = renderer.shadowMap;
  if (sm.gbWrapped) return;
  sm.gbWrapped = true;
  sm.gbCalls = 0;
  const shadowRender = sm.render;
  sm.render = function (lights, scene, camera) {
    const info = renderer.info.render;
    const before = info.calls;
    const mask = camera.layers.mask;
    camera.layers.mask = mask & ~MAIN_BIT;
    setShadowPass(true);
    try {
      shadowRender.call(this, lights, quality && quality.shadows === false ? EMPTY : scene, camera);
    } finally {
      setShadowPass(false);
      camera.layers.mask = mask | MAIN_BIT;
    }
    sm.gbCalls = info.calls - before;
  };
  // Objects are culled against the camera's layers BEFORE the shadow pass:
  // every camera must see MAIN_LAYER from its first frame.
  const render = renderer.render;
  renderer.render = function (scene, camera) {
    if (camera && !(camera.layers.mask & MAIN_BIT)) camera.layers.mask |= MAIN_BIT;
    return render.call(this, scene, camera);
  };
}
