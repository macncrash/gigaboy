// Owns the cameras and which one is active. Game calls update() once per frame
// (also while knocked down or paused-held); UI projects via worldToScreen().
//
// Beyond the contract (CONTRACTS.md, CameraDirector):
//   director.watch({ street, throws })  optional: lets the director find the
//       next deliverable porches and the aim reticle, which it keeps clear of
//       occluders and biases the chase look-ahead toward. Without it only the
//       rider is kept clear and the bias follows the level's delivery side.
//   director.set(mode, { instant })     toggles blend over BLEND_S (a dolly-
//       zoom through a perspective stand-in for the orthographic view); a
//       switch made before the first update after reset() is instant.
//   director.blending                   true while a toggle blend runs
//   CameraDirector.preferredMode({ aspect, chaseDefault })  the default view
//       for a player who never chose one.
import * as THREE from 'three';
import { EV } from '../../core/events.js';
import { features } from '../../game/features.js';
import { ChaseCam } from './ChaseCam.js';
import { IsoCam } from './IsoCam.js';

export const CAMERA_MODES = ['iso', 'chase'];

const BLEND_S = 0.7;
const ISO_STANDIN_DIST = 60; // the orthographic view's perspective stand-in distance
const PORCH_AHEAD = 45; // keep porches clear from this far ahead ...
const PORCH_BEHIND = 3; // ... until this far behind the rider
const BIAS_AHEAD = 30; // two-sided levels: look toward the next porch within this

const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const newPose = () => ({ look: new THREE.Vector3(), dist: 1, height: 1, quat: new THREE.Quaternion() });
const _fwd = new THREE.Vector3();
const _p = new THREE.Vector3();

export class CameraDirector {
  // opts.bus: EventBus for `camera:mode` (optional).
  constructor(renderer, opts = {}) {
    this.renderer = renderer;
    this.bus = opts.bus || null;
    this.quality = renderer?.quality || null;
    this.occlusion = renderer?.occlusion || null;
    this.rigs = { iso: new IsoCam(), chase: new ChaseCam() };
    this.mode = 'iso';
    this._w = window.innerWidth;
    this._h = window.innerHeight;
    this._lastRider = null;
    this._sinceReset = 0;
    this._side = null; // the shift's deliverSide (1 | -1 | null = both)
    this._watch = null;
    this._porches = [new THREE.Vector3(), new THREE.Vector3()];
    this._porchCount = 0;
    this._nextSide = 0;
    // Toggle blend.
    this._blend = null; // { from, to, t }
    this._blendCam = new THREE.PerspectiveCamera(58, this._w / this._h, 0.1, 400);
    this._pa = newPose();
    this._pb = newPose();
    this._offs = [];
    if (this.bus) this._offs.push(this.bus.on(EV.SHIFT_START, (e) => this._onShift(e)));
    if (this.quality?.onChange) this._offs.push(this.quality.onChange(() => this._applyQuality()));
    this._applyQuality();
  }

  /** The default view for a player who never picked one. */
  static preferredMode({ aspect = window.innerWidth / window.innerHeight, chaseDefault = features.chaseDefault } = {}) {
    // Portrait phones: the orthographic view shows ~14 m of street across a
    // 390 px screen and almost nothing ahead; chase reads far better there.
    if (aspect < 1) return 'chase';
    return chaseDefault ? 'chase' : 'iso';
  }

  /** The active THREE camera (the blend camera while a toggle blends). */
  get camera() {
    return this._blend ? this._blendCam : this.rigs[this.mode].camera;
  }

  get blending() {
    return !!this._blend;
  }

  /** Optional: { street, throws } for porch / reticle awareness. */
  watch({ street = null, throws = null } = {}) {
    this._watch = street || throws ? { street, throws } : null;
  }

  set(mode, { instant = false } = {}) {
    if (!this.rigs[mode] || mode === this.mode) return this.mode;
    const from = this.mode;
    this.mode = mode;
    const rig = this.rigs[mode];
    rig.resize(this._w, this._h);
    if (instant || !this._lastRider?.object || this._sinceReset === 0) {
      this._blend = null;
      rig.reset(this._lastRider);
    } else if (this._blend && this._blend.from === mode) {
      // Toggled back mid-blend: run the same blend in reverse.
      this._blend = { from, to: mode, t: 1 - this._blend.t };
    } else {
      rig.reset(this._lastRider);
      this._blend = { from, to: mode, t: 0 };
    }
    // Pose the blend camera now: a paused game renders without updating.
    if (this._blend) this._placeBlend(smoother(this._blend.t));
    this.bus?.emit(EV.CAMERA_MODE, { mode });
    return this.mode;
  }

  toggle() {
    return this.set(this.mode === 'iso' ? 'chase' : 'iso');
  }

  resize(w, h) {
    this._w = w;
    this._h = h;
    for (const r of Object.values(this.rigs)) r.resize(w, h);
    this._blendCam.aspect = w / h;
    this._blendCam.updateProjectionMatrix();
  }

  reset(rider) {
    this._lastRider = rider;
    this._sinceReset = 0;
    this._blend = null;
    this._focus(rider);
    for (const r of Object.values(this.rigs)) r.reset(rider);
    this._occlude(rider);
  }

  update(realDt, rider, fx) {
    this._lastRider = rider;
    this._sinceReset++;
    this._focus(rider);
    const b = this._blend;
    if (b) {
      // Both rigs keep tracking the rider; the blend camera interpolates them.
      this.rigs[b.from].update(realDt, rider, fx);
      this.rigs[b.to].update(realDt, rider, fx);
      b.t += realDt / BLEND_S;
      if (b.t >= 1 || !Number.isFinite(b.t)) this._blend = null;
      else this._placeBlend(smoother(b.t));
    } else {
      this.rigs[this.mode].update(realDt, rider, fx);
    }
    this._occlude(rider);
  }

  _onShift(e) {
    const ds = e?.level?.deliverSide;
    this._side = ds === 1 || ds === -1 ? ds : null;
  }

  _applyQuality() {
    const far = this.quality?.drawDistance;
    if (far) this.rigs.chase.setFar(far);
  }

  // Next deliverable porches (nearest first) and the look-ahead side.
  _focus(rider) {
    this._porchCount = 0;
    let side = this._side ?? 0;
    const lots = this._watch?.street?.lots;
    if (rider?.object && lots) {
      const rz = rider.position.z;
      let d0 = Infinity;
      let d1 = Infinity;
      let l0 = null;
      let l1 = null;
      for (const l of lots) {
        if (!l.deliverable || l.used || !l.porch) continue;
        const ahead = rz - l.porch.z; // +: in front of the rider
        if (ahead < -PORCH_BEHIND || ahead > PORCH_AHEAD) continue;
        if (ahead < d0) {
          d1 = d0;
          l1 = l0;
          d0 = ahead;
          l0 = l;
        } else if (ahead < d1) {
          d1 = ahead;
          l1 = l;
        }
      }
      if (l0) this._porches[this._porchCount++].copy(l0.porch);
      if (l1) this._porches[this._porchCount++].copy(l1.porch);
      if (this._side == null) side = l0 && d0 < BIAS_AHEAD && d0 > 0 ? Math.sign(l0.porch.x) : 0;
    }
    this.rigs.chase.side = side;
    this.rigs.iso.side = this._side ?? 0;
  }

  // Feed the occluder cut-out: keep the rider, the reticle and the next porches clear.
  _occlude(rider) {
    const occ = this.occlusion;
    if (!occ) return;
    const cam = this.camera;
    cam.updateMatrixWorld();
    occ.begin(cam, { nearFade: cam.isPerspectiveCamera && this.mode === 'chase' && !this._blend });
    if (!rider?.object) return;
    const p = rider.position;
    occ.keep(p.x - 0.55, p.y + 0.2, p.z - 1.0, p.x + 0.55, p.y + 1.95, p.z + 1.0, { ymin: 0.3, fade: 0.85 });
    const ret = this._watch?.throws?.reticle;
    if (ret?.visible) {
      const r = ret.position;
      occ.keep(r.x - 0.9, 0, r.z - 1.3, r.x + 0.9, 0.6, r.z + 1.3, { ymin: 1.35, fade: 0.8 });
    }
    for (let i = 0; i < this._porchCount; i++) {
      const q = this._porches[i];
      const s = Math.sign(q.x) || 1;
      // From the top step back over the deck, door-high.
      occ.keep(q.x - s * 0.4, q.y - 0.1, q.z - 1.3, q.x + s * 2.0, q.y + 1.8, q.z + 1.3, { ymin: 1.35, fade: 0.85 });
    }
  }

  _placeBlend(s) {
    const { from, to } = this._blend;
    const a = this._rigPose(from, this._pa);
    const b = this._rigPose(to, this._pb);
    const cam = this._blendCam;
    const dist = Math.exp(THREE.MathUtils.lerp(Math.log(a.dist), Math.log(b.dist), s));
    const height = Math.exp(THREE.MathUtils.lerp(Math.log(a.height), Math.log(b.height), s));
    cam.quaternion.slerpQuaternions(a.quat, b.quat, s);
    _p.lerpVectors(a.look, b.look, s);
    _fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
    cam.position.copy(_p).addScaledVector(_fwd, -dist);
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(height / (2 * dist)));
    cam.near = Math.max(0.1, dist * 0.02);
    cam.far = Math.max(this.rigs.chase.far, dist + 200);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  _rigPose(mode, out) {
    return mode === 'iso' ? this.rigs.iso.pose(out, ISO_STANDIN_DIST) : this.rigs.chase.pose(out);
  }

  /** Project a world position to CSS pixels; null if behind the camera. */
  worldToScreen(v3) {
    const cam = this.camera;
    cam.updateMatrixWorld();
    if (cam.isPerspectiveCamera) {
      _p.copy(v3).applyMatrix4(cam.matrixWorldInverse);
      if (_p.z > -cam.near) return null;
    }
    _p.copy(v3).project(cam);
    return {
      x: (_p.x * 0.5 + 0.5) * window.innerWidth,
      y: (-_p.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  dispose() {
    for (const off of this._offs) off();
    this._offs = [];
    this._blend = null;
    this._watch = null;
    this.occlusion?.clear();
    this.bus = null;
  }
}
