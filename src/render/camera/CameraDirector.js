// Owns the cameras and which one is active. Game calls update() once per frame
// (also while knocked down or paused-held); UI projects via worldToScreen().
//
// Beyond the contract (CONTRACTS.md, CameraDirector):
//   director.watch({ street, throws })  optional: lets the director find the
//       next order's porch (kept clear of occluders when close) and the throw
//       side (the chase look-ahead leans toward it). Without it only the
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
import { isOccluder, occluderVariant } from './Occlusion.js';
import { paletteColor } from '../MaterialLibrary.js';

export const CAMERA_MODES = ['iso', 'chase'];

const BLEND_S = 0.7;
const ISO_STANDIN_DIST = 60; // the orthographic view's perspective stand-in distance
const PORCH_AHEAD = 45; // keep porches clear from this far ahead ...
const PORCH_BEHIND = 3; // ... until this far behind the rider
const BIAS_AHEAD = 30; // two-sided levels: look toward the next porch within this
const KEEP_AHEAD = 32; // the next porch is kept clear of occluders inside this (m ahead)

// Z2: traffic between the chase camera and the rider. Vehicles (asset names
// veh_* / bot_*, top-level under the rider's root) whose box crosses the
// camera-rider sight line make the chase camera rise over them.
const VEHICLE = /^(veh_(?!ebike|euni|moped)|bot_)/;
const TALL = /van|truck|camper|train|servebot/;

const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const newPose = () => ({ look: new THREE.Vector3(), dist: 1, height: 1, quat: new THREE.Quaternion() });
const _fwd = new THREE.Vector3();
const _p = new THREE.Vector3();
const _cam = new THREE.Vector3();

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
    // Every screen, portrait phones included, starts in chase (a saved choice
    // still wins; iso is one tap away). Portrait chase used to lose the
    // landing marker; measured since (390x844, levels 1/3/4/5) it shows the
    // marker in 98-100 % of throw-window frames and the next porch in 94-97 %,
    // where iso showed the porch only 73-85 % on levels 4-5.
    void aspect;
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
    this._adoptOccluders();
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
    this.rigs.chase.lift = this._trafficLift(rider);
    this._marker(rider);
    this._occlude(rider);
  }

  // Z2: in the iso view the rider is ~25 px tall: a bright ring on the road
  // under the bike says where it is, day or night (one small draw call, iso only).
  _marker(rider) {
    const on = !!rider?.object && !rider.down && (this._blend ? this._blend.to === 'iso' : this.mode === 'iso');
    if (!on) {
      if (this._ring) this._ring.visible = false;
      return;
    }
    const scene = rider.object.parent?.parent ?? rider.object.parent;
    if (!scene) return;
    if (!this._ring) {
      const g = new THREE.RingGeometry(0.82, 0.98, 40, 1);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.MeshBasicMaterial({ color: paletteColor('paint.player_cyan'), transparent: true, opacity: 0.9, depthWrite: false, fog: false, toneMapped: false });
      this._ring = new THREE.Mesh(g, m);
      this._ring.name = 'iso-rider-ring';
      this._ring.renderOrder = 5;
      this._ring.castShadow = this._ring.receiveShadow = false;
    }
    if (this._ring.parent !== scene) scene.add(this._ring);
    const p = rider.position;
    this._ring.position.set(p.x, p.y + 0.12, p.z);
    this._ring.visible = true;
  }

  // How far the chase camera must rise so no vehicle hides the rider (m).
  _trafficLift(rider) {
    const root = rider?.object?.parent;
    if (!root || rider.down) return 0;
    // (measured from where the camera would be without the lift: no feedback)
    const L = this.rigs.chase._lift || 0;
    const p0 = this.rigs.chase.camera.position;
    const cam = _cam.set(p0.x, p0.y - L, p0.z);
    const r = rider.position;
    const ry = r.y + 1.0;
    const span = cam.z - r.z; // the camera is behind (+z) the rider
    if (!(span > 0.5)) return 0;
    let lift = 0;
    for (const o of root.children) {
      const name = o.visible ? o.userData?.gb?.name : null;
      if (!name || !VEHICLE.test(name) || o === rider.object) continue;
      const v = o.position;
      const tall = TALL.test(name);
      const half = tall ? 3.0 : 2.4; // half-length, along z, roughly
      if (v.z > cam.z + half || v.z < r.z + 0.6) continue;
      const top = v.y + (tall ? 2.7 : 1.8);
      // the sight line over both ends of the vehicle (inside the segment)
      for (const ze of [v.z + half, v.z - half]) {
        const zt = Math.min(cam.z, Math.max(r.z + 0.6, ze));
        const t = (cam.z - zt) / span;
        const lx = cam.x + (r.x - cam.x) * t;
        if (Math.abs(v.x - lx) > 1.6) continue;
        const ly = cam.y + (ry - cam.y) * t;
        if (ly >= top + 0.3) continue;
        // rise so the line clears the roof: the camera moves, the rider end stays
        lift = Math.max(lift, (top + 0.3 - ly) / Math.max(0.2, 1 - t) + 0.2);
      }
    }
    return Math.min(lift, 4.5);
  }

  _onShift(e) {
    const ds = e?.level?.deliverSide;
    this._side = ds === 1 || ds === -1 ? ds : null;
  }

  _applyQuality() {
    const far = this.quality?.drawDistance;
    if (far) this.rigs.chase.setFar(far);
  }

  // The next order's porch (the one the pin and ring single out) and the
  // look-ahead side.
  _focus(rider) {
    this._porchCount = 0;
    let side = this._side ?? 0;
    const lots = this._watch?.street?.lots;
    const throws = this._watch?.throws;
    if (rider?.object && lots) {
      const rz = rider.position.z;
      let lot = throws?.targets?.next ?? null;
      if (!lot) {
        let d0 = Infinity;
        for (const l of lots) {
          if (!l.deliverable || l.used || l.missed || !l.porch) continue;
          const ahead = rz - l.porch.z; // +: in front of the rider
          if (ahead < -PORCH_BEHIND || ahead > PORCH_AHEAD) continue;
          if (ahead < d0) {
            d0 = ahead;
            lot = l;
          }
        }
      }
      const ahead = lot?.porch ? rz - lot.porch.z : Infinity;
      if (lot?.porch && ahead >= -PORCH_BEHIND && ahead <= PORCH_AHEAD) this._porches[this._porchCount++].copy(lot.porch);
      if (this._side == null) side = lot?.porch && ahead < BIAS_AHEAD && ahead > 0 ? Math.sign(lot.porch.x) : 0;
    }
    const chase = this.rigs.chase;
    chase.side = side;
    // Where the throw goes right now (steer, else the next order's side): the
    // portrait framing leans toward it so the landing marker stays on screen.
    chase.aimSide = throws?.aimSide ?? side;
    this.rigs.iso.side = this._side ?? 0;
  }

  // Opt the street's roadside batches in to the cut-out (until Batcher does it
  // itself: contract request). Ground slabs ("|flat") never occlude.
  _adoptOccluders() {
    const batches = this._watch?.street?.scenery?.batcher?.batches;
    if (!batches?.values) return;
    for (const [key, b] of batches) {
      const bm = b?.bm;
      if (!bm?.material || String(key).endsWith('|flat') || isOccluder(bm.material)) continue;
      bm.material = occluderVariant(bm.material);
    }
  }

  // Feed the cut-out: the rider, and the next order's porch while it is close.
  // Nothing else is ever cut.
  _occlude(rider) {
    const occ = this.occlusion;
    if (!occ) return;
    occ.begin();
    if (!rider?.object) return;
    const p = rider.position;
    const iso = !this._blend && this.mode === 'iso';
    // (iso: a longer reach, so wires and eaves high over the rider are cut too)
    occ.keep(p.x, p.y + 1.0, p.z, iso ? 1.6 : 1.2, { ymin: 0.6, reach: iso ? 30 : 14, rim: iso ? 0.35 : 0 });
    for (let i = 0; i < this._porchCount; i++) {
      const q = this._porches[i];
      const ahead = p.z - q.z;
      // Fade the hole in as the porch comes within KEEP_AHEAD.
      const k = 1 - THREE.MathUtils.smoothstep(ahead, KEEP_AHEAD * 0.7, KEEP_AHEAD);
      const s = Math.sign(q.x) || 1;
      // iso: a wider, soft-edged cut that only lifts what is above the porch
      // roof (the roof and eaves go, the walls and porch stay) — not a
      // hard-rimmed disc punched in a roof
      occ.keep(q.x + s * 0.5, q.y + 0.8, q.z, iso ? 3.2 : 1.8, { ymin: iso ? q.y + 2.3 : 1.3, reach: iso ? 26 : 20, strength: k, rim: iso ? 0.5 : 0 });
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
    if (this._ring) {
      this._ring.removeFromParent();
      this._ring.geometry.dispose();
      this._ring.material.dispose();
      this._ring = null;
    }
    this.bus = null;
  }
}
