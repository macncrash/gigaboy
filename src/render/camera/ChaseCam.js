// Perspective chase view, low behind the bike.
//
// Feel, all smoothed with damp() on real time:
//  - framing: the rider sits in the lower third, the horizon a little above
//    the middle; portrait screens pull back, rise and widen the FOV so the
//    kerbs and porches still fit (the rider then sits above the touch pads)
//  - speed: FOV kick and a little lag with speed / boost
//  - steer: slight roll into the lean (capped so the horizon stays readable)
//    and the look point leads into the turn
//  - look-ahead shifts toward the delivery side (or the next porch's side)
//  - bump / landing: a spring dip
//  - knockdown: drop low, a touch wider, hold a fixed distance behind the
//    wreck (rider.crashFx.focus) and swing out to the side opposite where
//    the courier was thrown so the tumble crosses the frame, then settle
//  - near miss: fx.fovPunch (degrees, negative = a brief squeeze)
//  - shake: fx.cameraOffset (translation) plus a rotational component
//    derived from it (and from fx.trauma, 0..1, when an FxDirector has one)
import * as THREE from 'three';
import { clamp, damp, lerp } from '../../core/math.js';

const DEG = Math.PI / 180;

// Landscape (aspect >= LAND_ASPECT) and portrait (<= PORT_ASPECT) framings;
// anything between is interpolated.
// sideLook / sideCam: look-point / camera shift toward the bias side (m);
// aimLean: how much the bias follows the live throw side instead of the
// delivery side (portrait screens are too narrow to show both kerbs, so they
// turn toward where the throw will land).
const LAND = { back: 5.8, height: 2.75, ahead: 12, lookY: 1.4, fov: 58, lateral: 0.55, lookLateral: 0.7, sideLook: 1.6, sideCam: -0.25, aimLean: 0 };
// Portrait: higher, further back and wider, following the rider across the
// road, and leaning toward the throw side — a 390 px screen shows ~45 deg
// across, too little for both kerbs, so it shows the side the throw goes to.
const PORT = { back: 10, height: 5.5, ahead: 12, lookY: -1.5, fov: 86, lateral: 1, lookLateral: 1, sideLook: 3, sideCam: 0.5, aimLean: 1 };
const LAND_ASPECT = 1.3;
const PORT_ASPECT = 0.5;

const POS_LAMBDA = 8;
const Z_LAMBDA = 24; // along-street tracking is tight so the rider never drifts in frame
const LOOK_LAMBDA = 10;
const FEEL_LAMBDA = 4; // FOV / lag / bias
const ROLL_LAMBDA = 6;

const FOV_PER_SPEED = 10; // degrees per unit of (speed / base speed - 1)
const FOV_KICK_MIN = -3;
const FOV_KICK_MAX = 8;
const LAG_PER_SPEED = 0.7; // metres of extra distance per unit of speed ratio over 1
const ROLL_PER_LEAN = 0.2; // camera roll per radian of rider lean (lean max ~0.32 rad)
const ROLL_MAX = 3.5 * DEG;
const STEER_LOOK = 1.1; // look-point lead into the steer, metres at full lean

const DIP_K = 90; // spring stiffness (1/s^2)
const DIP_C = 9; // damping (1/s): a small overshoot
const DIP_HOP = -0.9; // impulse (m/s) when the bike is launched
const DIP_LAND = -2.2; // impulse when it lands

const KNOCK = { back: 0, height: -1.05, ahead: 3, lookY: 0.4, fov: 4, orbit: 0.45, dist: 5.2 };

const SHAKE_ROLL = 0.05; // rad per metre of fx.cameraOffset.x
const SHAKE_PITCH = 0.035; // rad per metre of fx.cameraOffset.y
const TRAUMA_ROLL = 3 * DEG;
const TRAUMA_PITCH = 1.5 * DEG;

const _v = new THREE.Vector3();

export class ChaseCam {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(LAND.fov, 16 / 9, 0.1, 220);
    this.aspect = 16 / 9;
    this._pos = new THREE.Vector3();
    this._look = new THREE.Vector3();
    this.look = new THREE.Vector3(); // final look point (blends, occlusion)
    this._frame = { ...LAND };
    this.side = 0; // look-ahead bias target: -1, 0, +1 (set by the director)
    this.aimSide = 0; // the live throw side (set by the director)
    this.far = 220;
    this.lift = 0; // Z2: metres to rise (looking nearer) so a vehicle between camera and rider does not hide it (set by the director)
    this._lift = 0;
    this._resetFeel();
  }

  _resetFeel() {
    this._fovKick = 0;
    this._lag = 0;
    this._roll = 0;
    this._bias = this.side;
    this._steerLook = 0;
    this._dip = 0;
    this._dipV = 0;
    this._knock = 0;
    this._focus = null;
    this._wasUp = false;
    this._lastHop = 0;
    this._t = 0;
    this._lift = 0;
  }

  resize(w, h) {
    this.aspect = w / h;
    const t = clamp((LAND_ASPECT - this.aspect) / (LAND_ASPECT - PORT_ASPECT), 0, 1);
    for (const k of Object.keys(LAND)) this._frame[k] = lerp(LAND[k], PORT[k], t);
    this.camera.aspect = this.aspect;
    this.camera.fov = this._frame.fov + this._fovKick;
    this.camera.updateProjectionMatrix();
  }

  setFar(far) {
    this.far = far;
    this.camera.far = far;
    this.camera.updateProjectionMatrix();
  }

  // Desired camera position and look point for the rider right now (no
  // smoothing). Writes into this._tp / this._tl.
  _targets(rider) {
    const f = this._frame;
    const p = rider ? rider.position : _v.set(0, 0, 0);
    const k = this._knock;
    // over traffic: rise, and look nearer and lower so the rider stays in frame
    const lift = this._lift * (1 - k);
    const back = f.back + this._lag + k * KNOCK.back;
    const height = f.height + k * KNOCK.height + lift;
    const ahead = lerp(f.ahead, KNOCK.ahead, k) - lift * 0.8;
    const lookY = lerp(f.lookY, KNOCK.lookY, k) - lift * 0.9;
    const bias = this._bias * (1 - k);
    this._tp.set(f.lateral * p.x + f.sideCam * bias, p.y * 0.5 + height, p.z + back);
    this._tl.set(f.lookLateral * p.x + f.sideLook * bias + this._steerLook * (1 - k), p.y * 0.5 + lookY, p.z - ahead);
    // Wipe-out: look at the wreck, and swing out to the other side of it so
    // the tumble crosses the frame instead of going away from the lens.
    const fo = this._focus;
    if (k > 0.001 && fo) {
      this._tl.x += (fo.x - this._tl.x) * k;
      this._tl.z += (fo.z - (p.z - ahead)) * k * 0.6;
      this._tp.x += -(fo.x - p.x) * KNOCK.orbit * k;
      // Hold a fixed distance behind the wreck (it may land ahead or behind).
      this._tp.z += (fo.z + KNOCK.dist - this._tp.z) * k;
    }
  }

  reset(rider) {
    this._tp ??= new THREE.Vector3();
    this._tl ??= new THREE.Vector3();
    this._resetFeel();
    this._targets(rider);
    this._pos.copy(this._tp);
    this._look.copy(this._tl);
    this._place(null);
  }

  update(realDt, rider, fx) {
    this._tp ??= new THREE.Vector3();
    this._tl ??= new THREE.Vector3();
    const dt = realDt;
    this._t += dt;

    if (rider?.object) {
      // Speed feel: base speed is the level's cruise; boost is 1.85x.
      const ratio = rider.baseSpeed > 0 ? rider.speed / rider.baseSpeed : 1;
      const down = !!rider.down;
      const r = down ? 1 : ratio;
      this._fovKick = damp(this._fovKick, clamp((r - 1) * FOV_PER_SPEED, FOV_KICK_MIN, FOV_KICK_MAX), FEEL_LAMBDA, dt);
      this._lag = damp(this._lag, clamp((r - 1) * LAG_PER_SPEED, -0.3, 0.7), FEEL_LAMBDA, dt);
      // Lean (object.rotation.z = -steer * 0.32, smoothed by the rider).
      const lean = down ? 0 : rider.object.rotation.z;
      this._roll = damp(this._roll, clamp(lean * ROLL_PER_LEAN, -ROLL_MAX, ROLL_MAX), ROLL_LAMBDA, dt);
      this._steerLook = damp(this._steerLook, (-lean / 0.32) * STEER_LOOK, FEEL_LAMBDA, dt);
      const aim = this._frame.aimLean;
      const biasTarget = aim > 0 && this.aimSide ? lerp(this.side, this.aimSide, aim) : this.side;
      this._bias = damp(this._bias, biasTarget, FEEL_LAMBDA * (0.5 + 0.5 * aim), dt);
      // Knockdown beat: pull out fast, settle back a little slower.
      this._knock = damp(this._knock, down ? 1 : 0, down ? 6 : 2.5, dt);
      const cf = rider.crashFx;
      if (cf?.active) (this._focusV ??= new THREE.Vector3()).copy(cf.focus);
      this._focus = cf?.active || this._knock > 0.01 ? this._focusV || null : null;
      // Bump / landing dip.
      const y = rider.position.y;
      const up = y > 0.001;
      if (rider.hopVel > 0 && this._lastHop <= 0) this._dipV += DIP_HOP;
      if (this._wasUp && !up) this._dipV += DIP_LAND;
      this._wasUp = up;
      this._lastHop = rider.hopVel;
    }
    // rise over traffic quickly, settle back slowly
    this._lift = damp(this._lift, this.lift, this.lift > this._lift ? 5 : 1.6, dt);
    // Spring (semi-implicit Euler, sub-stepped so a hitch cannot explode it).
    for (let i = 0, n = Math.max(1, Math.ceil(dt / (1 / 120))); i < n; i++) {
      const h = dt / n;
      this._dipV += (-DIP_K * this._dip - DIP_C * this._dipV) * h;
      this._dip += this._dipV * h;
    }
    this._dip = clamp(this._dip, -0.6, 0.6);

    this._targets(rider);
    const p = this._pos;
    p.x = damp(p.x, this._tp.x, POS_LAMBDA, dt);
    p.y = damp(p.y, this._tp.y, POS_LAMBDA, dt);
    p.z = damp(p.z, this._tp.z, this._knock > 0.05 ? POS_LAMBDA : Z_LAMBDA, dt);
    const l = this._look;
    l.x = damp(l.x, this._tl.x, LOOK_LAMBDA, dt);
    l.y = damp(l.y, this._tl.y, LOOK_LAMBDA, dt);
    l.z = damp(l.z, this._tl.z, Z_LAMBDA, dt);
    this._place(fx);
  }

  _place(fx) {
    const c = this.camera;
    const o = fx?.cameraOffset;
    const ox = o?.x || 0;
    const oy = o?.y || 0;
    const oz = o?.z || 0;
    c.position.set(this._pos.x + ox, this._pos.y + this._dip + oy, this._pos.z + oz);
    this.look.set(this._look.x + ox, this._look.y + this._dip * 0.6 + oy, this._look.z + oz);
    c.up.set(0, 1, 0);
    c.lookAt(this.look);
    // Rotational shake: proportional to the translational offset, plus an
    // optional trauma term (0..1, squared) with smooth pseudo-noise.
    const tr = clamp(typeof fx?.trauma === 'number' ? fx.trauma : 0, 0, 1);
    const tt = tr * tr;
    const t = this._t;
    const nRoll = Math.sin(t * 31.7) * 0.6 + Math.sin(t * 17.3 + 1.3) * 0.4;
    const nPitch = Math.sin(t * 27.1 + 0.7) * 0.6 + Math.sin(t * 13.9 + 2.1) * 0.4;
    const roll = this._roll + ox * SHAKE_ROLL + tt * TRAUMA_ROLL * nRoll;
    const pitch = oy * SHAKE_PITCH + tt * TRAUMA_PITCH * nPitch;
    if (pitch) c.rotateX(pitch);
    if (roll) c.rotateZ(roll);
    const punch = typeof fx?.fovPunch === 'number' ? fx.fovPunch : 0;
    const fov = this._frame.fov + this._fovKick + this._knock * KNOCK.fov + punch;
    if (Math.abs(c.fov - fov) > 1e-3) {
      c.fov = fov;
      c.updateProjectionMatrix();
    }
  }

  /** Blend pose: look point, distance to it, framing height at that distance. */
  pose(out) {
    const c = this.camera;
    out.look.copy(this.look);
    out.dist = Math.max(0.5, c.position.distanceTo(this.look));
    out.height = 2 * out.dist * Math.tan((c.fov * DEG) / 2);
    out.quat.copy(c.quaternion);
    return out;
  }
}
