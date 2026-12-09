// The player entity: model (from the asset library), forward motion,
// steering, lean, bump hop, knockdown and the shield bubble — and the courier
// on it, who is alive: leans and turns into the steer with some weight, looks
// toward the next delivery, braces for bumps, throws with the upper body while
// the legs keep pedalling, celebrates a perfect, glances back at a miss, and
// tumbles off and remounts on a knockdown.
//
// Gameplay motion (forward speed, lateral steer, hop) is unchanged from the
// original; everything added here is presentation.
import * as THREE from 'three';
import { clamp, damp, lambdaFor } from '../core/math.js';
import { EV } from '../core/events.js';
import { disposeObject3D } from '../engine/dispose.js';
import { LANE_HALF, Z_SCALE } from './layout.js';
import { CourierAnim } from './rider/CourierAnim.js';
import { resolveRide } from './rider/couriers.js';

// Ported from the old per-frame lerp factors (0.2 / 0.25 / 0.18 at 60 fps).
const STEER_LAMBDA = lambdaFor(0.25);
const TILT_LAMBDA = lambdaFor(0.18);

const STEER_RATE = 7; // lateral units/s at full steer
const HOP_GRAVITY = 26;
// Lean: a lightly under-damped spring toward -steer·LEAN, so weight swings
// into a turn and settles with a touch of overshoot.
const LEAN = 0.32;
const LEAN_K = 70;
const LEAN_ZETA = 0.62;
// Heading: the bike points where it is going (lateral over forward speed),
// softened so a full-lock swerve at low speed doesn't turn it sideways.
const HEAD_MAX = 0.38;
const HEAD_LAMBDA = 9;

const _v = new THREE.Vector3();

export class Rider {
  constructor(root, assets) {
    this.root = root;
    this.assets = assets;
    this.object = null;
    this.baseSpeed = 0;
    this.speed = 0;
    this.distance = 0;
    this.hopVel = 0;
    this.downTimer = 0;
    this._lookAt = null;
    this._offs = [];
  }

  get position() {
    return this.object.position;
  }

  get down() {
    return this.downTimer > 0;
  }

  /** Presentation hooks on the bus (bracing for telegraphed bumps). Called once by Throws. */
  listen(bus) {
    if (this._bus === bus) return;
    for (const off of this._offs) off();
    this._bus = bus;
    this._offs = [
      bus.on(EV.HAZARD_TELEGRAPH, (e) => {
        if (e?.kind === 'bump' || e?.kind === 'pothole') this._braceT = Math.max(0.25, Math.min(1, e.lead ?? 0.6));
      }),
    ];
  }

  build(vehicle, speedScale = 1) {
    this.reset();
    const ride = resolveRide(vehicle.id, this.assets);
    this.ride = ride;
    let obj;
    if (this.assets.has(ride.bike)) {
      // Model path: a wrapper that leans and turns, holding the bike and the
      // courier. Models face +Z; the rider travels toward -Z.
      obj = new THREE.Group();
      const turn = new THREE.Group();
      turn.rotation.y = Math.PI;
      obj.add(turn);
      this.turn = turn;
      const bike = this.assets.instance(ride.bike, { paint: { A: vehicle.color } });
      turn.add(bike);
      bike.traverse((o) => {
        if (o.isMesh) o.castShadow = true;
      });
      const gb = bike.userData.gb;
      const nodes = gb.nodes;
      this.bike = bike;
      this.wheels = [nodes.wheel_rear, nodes.wheel_front].filter(Boolean);
      // rad per metre = 1 / wheel radius (the rear axle's height).
      this.wheelSpin = 1 / Math.max(0.15, nodes.wheel_rear?.position.y || 0.34);
      this.steerPivot = nodes.steer_pivot || null;
      this.steerRest = this.steerPivot ? this.steerPivot.rotation.y : 0;
      this.crank = ride.pedals ? nodes.crank || null : null;
      this.throwAnchor = gb.anchors?.throw || null;
      if (this.assets.has(ride.courier)) {
        const who = this.assets.instance(ride.courier);
        who.traverse((o) => {
          if (o.isMesh) o.castShadow = true;
        });
        turn.add(who);
        this.who = who;
        this.anim = new CourierAnim(who, this.assets.clips(ride.clips));
        this.anim.setBase('pedal');
        this.anim.update(0);
      }
    } else {
      obj = this.assets.instance(ride.bike, { color: vehicle.color, placeholder: true });
      obj.add(this.assets.instance('char_rider', { color: vehicle.color, placeholder: true }));
      const nodes = obj.userData.gb.nodes;
      this.wheels = [nodes.wheel_rear, nodes.wheel_front].filter(Boolean);
      this.wheelSpin = 1.6;
      this.steerPivot = nodes.steer_pivot || null;
      this.steerRest = 0;
      this.throwAnchor = obj.userData.gb.anchors?.throw || null;
    }

    // Shield bubble (shown only while the Shield power-up is active).
    this.shieldBubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0x6ad1ff, transparent: true, opacity: 0.18, depthWrite: false })
    );
    this.shieldBubble.position.y = 0.9;
    this.shieldBubble.visible = false;
    obj.add(this.shieldBubble);

    obj.position.set(0, 0, 0);
    this.object = obj;
    this.root.add(obj);
    // Base ride speed, scaled by the level's difficulty (Level 1 = 0.5).
    this.baseSpeed = (3.2 + vehicle.speed * 0.75) * speedScale * Z_SCALE;
    this.distance = 0;
    this.hopVel = 0;
    this.downTimer = 0;
  }

  // steer: world-space -1..1 (already mirrored on inverted levels).
  update(dt, { steer = 0, boost = false, brake = false, slowFactor = 1, shield = false }) {
    const p = this.object.position;
    this.shieldBubble.visible = !!shield;
    this.shieldBubble.rotation.y += dt * 1.5;

    // Swerving costs forward progress (you have to crank the bars to turn), and
    // braking nearly stops you. Boost is a strong burst.
    const steerSlow = 1 - 0.45 * Math.abs(steer);
    const brakeMult = brake ? 0.12 : 1;
    const speed = this.baseSpeed * (boost ? 1.85 : 1) * slowFactor * steerSlow * brakeMult;
    this.speed = speed;

    const x0 = p.x;
    p.z -= speed * dt;
    p.x += steer * STEER_RATE * dt;
    p.x = clamp(p.x, -LANE_HALF, LANE_HALF);
    const vx = dt > 0 ? (p.x - x0) / dt : 0; // 0 against the lane edge
    this._pose(dt, steer, vx, speed);
    for (const w of this.wheels) w.rotation.x += speed * dt * this.wheelSpin; // roll forward
    if (this.anim) this._animate(dt, { steer, boost, brake, speed });
    // Vertical hop physics (bumps/potholes launch the bike a little).
    if (this.hopVel !== 0 || p.y > 0) {
      p.y += this.hopVel * dt;
      this.hopVel -= HOP_GRAVITY * dt;
      if (p.y <= 0) {
        p.y = 0;
        this.hopVel = 0;
      }
    }
    this.distance = -p.z;
    return speed;
  }

  // Lean (spring) and heading (where the bike is actually going), and the
  // handlebars turned into the steer.
  _pose(dt, steer, vx, speed) {
    const o = this.object;
    if (dt > 0) {
      const target = -steer * LEAN;
      const c = 2 * LEAN_ZETA * Math.sqrt(LEAN_K);
      this._leanV += (LEAN_K * (target - o.rotation.z) - c * this._leanV) * dt;
      o.rotation.z += this._leanV * dt;
      o.rotation.z = clamp(o.rotation.z, -0.6, 0.6);
    }
    const heading = clamp(-Math.atan2(vx, Math.max(speed, 6)) * 0.85, -HEAD_MAX, HEAD_MAX);
    o.rotation.y = damp(o.rotation.y, heading, HEAD_LAMBDA, dt);
    if (this.steerPivot) {
      this.steerPivot.rotation.y = damp(this.steerPivot.rotation.y, this.steerRest - steer * 0.5, STEER_LAMBDA, dt);
    }
  }

  // Courier animation: pedal cadence follows speed (the crank stays in step
  // with the feet), tuck on boost, coast on the brakes, lean the body into the
  // steer, look at the next porch, brace for bumps.
  _animate(dt, { steer, boost, brake, speed }) {
    const a = this.anim;
    const base = brake ? 'coast' : boost ? 'boost_tuck' : 'pedal';
    const cadence = THREE.MathUtils.clamp(speed / 5.2, 0.5, 2.2); // crank revs per second
    a.setBase(base, base === 'pedal' ? cadence : 1);
    this._steer = damp(this._steer, steer, STEER_LAMBDA, dt);
    a.steer(Math.max(0, this._steer), Math.max(0, -this._steer));
    // Brace for a telegraphed bump (held pose), unless something bigger plays.
    if (this._braceT > 0) {
      this._braceT -= dt;
      if (!a.fullName && a.has('brace')) a.fullShot('brace', { hold: true, fade: 0.15 });
      if (this._braceT <= 0 && a.fullName === 'brace') a.clearFull();
    }
    // A perfect: a fist pump once the throw's follow-through is done.
    if (this._celebrate > 0) {
      this._celebrate -= dt;
      if (this._celebrate <= 0) {
        if (a.upper?.name?.startsWith('throw')) this._celebrate = 0.05;
        else a.upperShot('celebrate', { fadeIn: 0.12, fadeOut: 0.25, timeScale: 1.15 });
      }
    }
    a.update(dt, this._lookPose(dt));
    if (this.crank && !brake && base === 'pedal') {
      this._crank += cadence * dt * Math.PI * 2;
      this.crank.rotation.x = this._crank;
    }
  }

  // Head toward the next porch (when it's coming up), or over the shoulder
  // after a miss. Courier-local yaw: + turns toward the courier's left, which
  // (the courier faces -Z) is world -X.
  _lookPose(dt) {
    const out = this._look || (this._look = { look: 0, twist: 0 });
    let look = 0;
    let twist = 0;
    if (this._glance > 0) {
      this._glance -= dt;
      const k = Math.sin(Math.min(1, this._glance / 0.9) * Math.PI);
      look = -this._glanceSide * 1.35 * k;
      twist = -this._glanceSide * 0.55 * k;
    } else if (this._lookAt && this.object) {
      const p = this.object.position;
      const dx = this._lookAt.x - p.x;
      const dz = p.z - this._lookAt.z; // + ahead
      if (dz > 2 && dz < 34) {
        const yaw = Math.atan2(dx, dz) - this.object.rotation.y * -1;
        const w = THREE.MathUtils.smoothstep(dz, 2, 6) * (1 - THREE.MathUtils.smoothstep(dz, 24, 34));
        look = clamp(-yaw, -1.0, 1.0) * w;
        twist = look * 0.18;
      }
    }
    out.look = look;
    out.twist = twist;
    return out;
  }

  /** The point the courier keeps an eye on (the next porch), or null. */
  lookToward(v) {
    this._lookAt = v;
  }

  /** Outcome reactions: 'perfect' | 'good' | 'miss' | 'window'. side = throw side. */
  react(kind, side = 1) {
    if (!this.anim || this.down) return;
    if (kind === 'perfect') {
      this._celebrate = 0.18; // after the throw's follow-through
    } else if (kind === 'miss' || kind === 'window') {
      this._glance = 0.9;
      this._glanceSide = side;
    }
  }

  // Headlight for evening and night moods (no shadow; one extra light).
  setHeadlight(on) {
    if (!on || !this.object || this.headlight) return;
    const l = new THREE.SpotLight('#fff1cf', 260, 42, 0.5, 0.6, 1.6);
    l.position.set(0, 0.9, -0.8);
    l.target.position.set(0, -0.4, -16);
    this.object.add(l, l.target);
    this.headlight = l;
  }

  // Throw toward world side (+1 = +X, the rider's right): upper body only.
  playThrow(side) {
    if (!this.anim) return;
    this._celebrate = 0;
    this.anim.upperShot(side > 0 ? 'throw_R' : 'throw_L');
  }

  /**
   * Where a thrown item leaves the courier's hand (world), for the throw
   * side; falls back to the bike's throw anchor, then shoulder height.
   */
  handWorld(side, out = new THREE.Vector3()) {
    if (!this.object) return null;
    if (this.anim) {
      this.object.updateMatrixWorld(true);
      // The courier faces -Z: their right hand is on world +X.
      if (this.anim.hand(side, out)) return out;
    }
    if (this.throwAnchor && this.bike) {
      this.bike.updateMatrixWorld(true);
      return this.bike.localToWorld(out.copy(this.throwAnchor));
    }
    return out.copy(this.object.position).add(_v.set(side * 0.35, 1.45, 0));
  }

  hop(v = 5) {
    this.hopVel = v;
    this._braceT = 0;
    if (this.anim?.has('bump_hop')) this.anim.fullShot('bump_hop', { fade: 0.06 });
  }

  knockdown(duration) {
    this.downTimer = duration;
    this._down = { t: 0, dur: duration, getup: false, slide: Math.min(2.6, this.speed * 0.28 + 0.4), side: Math.sign(this.object?.rotation.z || 0) || 1 };
    this._celebrate = 0;
    this._glance = 0;
    this.anim?.fullShot('wipeout', { hold: true, fade: 0.05 });
  }

  // While knocked down: the bike skids and drops on its side, the courier
  // tumbles off ahead of it, gets up and climbs back on. Returns true on the
  // frame the rider gets back up.
  tickDown(dt) {
    this.downTimer -= dt;
    const downed = this.downTimer > 0;
    const k = this._down;
    if (this.anim && k) {
      k.t += dt;
      const o = this.object;
      o.rotation.z = damp(o.rotation.z, 0, TILT_LAMBDA, dt);
      o.rotation.y = damp(o.rotation.y, 0, TILT_LAMBDA, dt);
      this._leanV = 0;
      // Remount over the last 0.55 s: everything slides back under the wrapper.
      const back = THREE.MathUtils.smoothstep(k.t, k.dur - 0.6, k.dur - 0.05);
      const skid = k.slide * (1 - Math.exp(-k.t * 4.5)) * (1 - back);
      const tip = THREE.MathUtils.smoothstep(k.t, 0.02, 0.3) * (1 - back);
      // Bike: skids forward (turn space +Z = world forward), drops on its side,
      // slews a little.
      this.bike.position.set(0, 0.06 * tip, skid);
      this.bike.rotation.set(0, k.side * 0.5 * tip, k.side * 1.35 * tip);
      for (const w of this.wheels) w.rotation.x += Math.max(0, 1 - k.t * 1.4) * this.speed * dt * this.wheelSpin;
      // Courier: thrown further ahead and off to the side.
      this.who.position.set(-k.side * 0.55 * tip, 0, skid * 1.25);
      if (!k.getup && this.downTimer < 1.0) {
        k.getup = true;
        this.anim.fullShot('getup', { hold: true, timeScale: 1.2, fade: 0.1 });
      }
      this.anim.update(dt);
      if (!downed) {
        this.bike.position.set(0, 0, 0);
        this.bike.rotation.set(0, 0, 0);
        this.who.position.set(0, 0, 0);
        this.anim.clearFull();
        this._down = null;
      }
    } else {
      this.object.rotation.z = damp(this.object.rotation.z, downed ? 1.2 : 0, TILT_LAMBDA, dt);
    }
    if (!downed) {
      if (!this.anim) this.object.rotation.z = 0;
      this.downTimer = 0;
      return true;
    }
    return false;
  }

  // Debug/harness: jump to a distance down the street.
  teleport(distance) {
    this.object.position.z = -distance;
    this.distance = distance;
  }

  reset() {
    this.anim?.dispose();
    this.anim = null;
    this.headlight = null;
    this.bike = null;
    this.who = null;
    this.turn = null;
    this.crank = null;
    this.throwAnchor = null;
    this._steer = 0;
    this._crank = 0;
    this._leanV = 0;
    this._braceT = 0;
    this._glance = 0;
    this._glanceSide = 1;
    this._celebrate = 0;
    this._down = null;
    this._lookAt = null;
    if (this.object) {
      this.root.remove(this.object);
      disposeObject3D(this.object);
    }
    this.object = null;
    this.wheels = [];
    this.steerPivot = null;
    this.shieldBubble = null;
    this.downTimer = 0;
    this.hopVel = 0;
  }

  dispose() {
    this.reset();
    for (const off of this._offs) off();
    this._offs = [];
    this._bus = null;
  }
}
