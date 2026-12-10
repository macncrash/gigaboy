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
import { features } from '../game/features.js';
import { disposeObject3D } from '../engine/dispose.js';
import { LANE_HALF, Z_SCALE } from './layout.js';
import { hashRand } from '../core/Rng.js';
import { Crash, classify } from './rider/Crash.js';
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

// Stagger springs (a hit you ride through): bike pitch and a heading wobble.
const PITCH_K = 140;
const PITCH_ZETA = 0.42;
const WOB_K = 80;
const WOB_ZETA = 0.3;
// Body sway: the upper body lags lateral / forward acceleration a little.
const SWAY_K = 55;
const SWAY_ZETA = 0.5;
const ROCK = 0.085; // bike rock (rad) when standing on the pedals
const SHOULDER_CHECK = 0.55; // s: quick look back over the throw-side shoulder
const CHECK_AHEAD = [11, 17]; // m: when the next porch enters this window

const _hitAt = new THREE.Vector3();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

// Damped spring step: state { x, v }, toward `target`.
function spring(s, target, k, zeta, dt) {
  const c = 2 * zeta * Math.sqrt(k);
  s.v += (k * (target - s.x) - c * s.v) * dt;
  s.x += s.v * dt;
}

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
    this.reset();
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
      // Remember what hit us (a knockdown follows in the same call chain) and
      // react to the hits we ride through.
      bus.on(EV.HAZARD_HIT, (e) => {
        if (!e) return;
        this._lastHit = { kind: e.kind, at: e.at ? _hitAt.copy(e.at) : null, vehicle: e.def?.collide === 'box' || e.kind === 'train', outcome: e.outcome };
        if (e.outcome === 'damage' || e.outcome === 'blocked') this.stagger(this._lastHit, e.outcome === 'blocked' ? 0.45 : 1);
      }),
      bus.on(EV.HAZARD_NEAR_MISS, (e) => this.flinch(e?.at)),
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
      this.wheelSpin = 1 / Math.max(0.15, (nodes.wheel_rear ?? nodes.wheel_front)?.position.y || 0.34);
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
    this._lastHit = null; // a hit is only "what knocked us down" within its own frame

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
    // Pressed against the edge of the ride lane (the kerb): FX scrape.
    this.scrape = Math.abs(p.x) >= LANE_HALF - 1e-3 && steer * Math.sign(p.x) > 0.3 ? Math.sign(p.x) : 0;
    const vx = dt > 0 ? (p.x - x0) / dt : 0; // 0 against the lane edge
    this._pose(dt, steer, vx, speed);
    for (const w of this.wheels) w.rotation.x += speed * dt * this.wheelSpin; // roll forward
    if (this.anim) this._animate(dt, { steer, boost, brake, speed, vx });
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
  // handlebars turned into the steer. Stagger springs (pitch, wobble) and the
  // out-of-the-saddle rock go on the inner `turn` group, so the lean spring
  // (which the chase camera reads) stays clean.
  _pose(dt, steer, vx, speed) {
    const o = this.object;
    if (dt > 0) {
      const target = -steer * LEAN;
      const c = 2 * LEAN_ZETA * Math.sqrt(LEAN_K);
      this._leanV += (LEAN_K * (target - o.rotation.z) - c * this._leanV) * dt;
      o.rotation.z += this._leanV * dt;
      o.rotation.z = clamp(o.rotation.z, -0.6, 0.6);
      spring(this._pitch, 0, PITCH_K, PITCH_ZETA, dt);
      spring(this._wob, 0, WOB_K, WOB_ZETA, dt);
      this._pitch.x = clamp(this._pitch.x, -0.5, 0.5);
      this._wob.x = clamp(this._wob.x, -0.6, 0.6);
    }
    const heading = clamp(-Math.atan2(vx, Math.max(speed, 6)) * 0.85, -HEAD_MAX, HEAD_MAX);
    o.rotation.y = damp(o.rotation.y, heading, HEAD_LAMBDA, dt);
    if (this.turn) {
      // Kerb scrape: a fine judder.
      const jud = this.scrape ? Math.sin(this._time * 83) * 0.025 + Math.sin(this._time * 57) * 0.015 : 0;
      this.turn.rotation.set(-this._pitch.x, Math.PI + this._wob.x, this._rock + jud);
    }
    if (this.steerPivot) {
      this.steerPivot.rotation.y = damp(this.steerPivot.rotation.y, this.steerRest - steer * 0.5 - this._wob.x * 1.4, STEER_LAMBDA, dt);
    }
  }

  // Courier animation: pedal cadence follows speed (the crank stays in step
  // with the feet), out of the saddle on boost (the bike rocks under them),
  // coast on the brakes, weight into the turns, the upper body lags
  // acceleration, look at the next porch, shoulder-check before it, brace
  // for bumps.
  _animate(dt, { steer, boost, brake, speed, vx }) {
    const a = this.anim;
    this._time += dt;
    const stand = boost && this.ride?.pedals && a.has('pedal_stand');
    const base = brake ? 'coast' : stand ? 'pedal_stand' : boost ? 'boost_tuck' : 'pedal';
    const cadence = THREE.MathUtils.clamp(speed / (stand ? 6.5 : 5.2), 0.5, 2.2); // crank revs per second
    const pedalling = base === 'pedal' || base === 'pedal_stand';
    a.setBase(base, pedalling ? cadence : 1);
    this._steer = damp(this._steer, steer, STEER_LAMBDA, dt);
    a.steer(Math.max(0, this._steer), Math.max(0, -this._steer));
    // Rocking the bike under a standing rider, in step with the crank.
    const ph = a.part(base, 'lower')?.time ?? 0;
    this._rockW = damp(this._rockW, stand ? 1 : 0, 6, dt);
    this._rock = ROCK * this._rockW * Math.sin(ph * Math.PI * 2);
    // Brace for a telegraphed bump (held pose), unless something bigger plays.
    if (this._braceT > 0) {
      this._braceT -= dt;
      if (!a.fullName && a.has('brace')) a.fullShot('brace', { hold: true, fade: 0.12 });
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
    // Body sway: lateral acceleration rolls the upper body the other way,
    // forward acceleration pitches it back (and braking forward).
    if (dt > 0) {
      const ax = (vx - this._lastVx) / dt;
      const az = (speed - this._lastSpeed) / dt;
      this._lastVx = vx;
      this._lastSpeed = speed;
      // Courier-local +x is world −x: lag to the outside of an acceleration.
      spring(this._swayX, clamp(ax * 0.012, -0.18, 0.18), SWAY_K, SWAY_ZETA, dt);
      spring(this._swayZ, clamp(-az * 0.01, -0.16, 0.16), SWAY_K, SWAY_ZETA, dt);
    }
    const look = this._lookPose(dt);
    // Weight into the turn: the upper body leans further than the bike.
    look.lean = this._steer * 0.16 + this._swayX.x - this._rock * 0.6;
    look.pitch = this._swayZ.x + (stand ? 0.04 : 0) + (brake ? -0.08 : 0) + this._lurch.x;
    // Road texture: a small head bob with speed.
    look.nod = Math.sin(this._time * (6 + speed * 0.5)) * 0.018 + this._duck;
    this._duck = Math.max(0, this._duck - dt * 0.8);
    spring(this._lurch, 0, 90, 0.45, dt);
    a.update(dt, look);
    if (this.crank && !brake && pedalling) {
      this._crank += cadence * dt * Math.PI * 2;
      this.crank.rotation.x = this._crank;
    }
  }

  // Head toward the next porch (when it's coming up) with a quick shoulder
  // check as it comes into range, over the shoulder after a miss or a near
  // miss, otherwise an idle look around. Courier-local yaw: + turns toward
  // the courier's left, which (the courier faces -Z) is world -X.
  _lookPose(dt) {
    const out = this._look || (this._look = { look: 0, twist: 0, lean: 0, pitch: 0, nod: 0 });
    let look = 0;
    let twist = 0;
    const p = this.object.position;
    const t = this._lookAt;
    const dz = t ? p.z - t.z : -1; // + ahead
    // Shoulder check: once per porch, as it enters the throw window.
    if (t && t !== this._checked && dz > CHECK_AHEAD[0] && dz < CHECK_AHEAD[1] && this._glance <= 0) {
      this._checked = t;
      this._check = SHOULDER_CHECK;
      this._checkSide = Math.sign(t.x - p.x) || 1;
    }
    if (this._glance > 0) {
      this._glance -= dt;
      const k = Math.sin(Math.min(1, this._glance / 0.9) * Math.PI);
      look = -this._glanceSide * 1.35 * k;
      twist = -this._glanceSide * 0.55 * k;
    } else if (this._check > 0) {
      this._check -= dt;
      const k = Math.sin(clamp(1 - this._check / SHOULDER_CHECK, 0, 1) * Math.PI);
      look = -this._checkSide * 1.55 * k;
      twist = -this._checkSide * 0.35 * k;
    } else if (t && dz > 2 && dz < 34) {
      const yaw = Math.atan2(t.x - p.x, dz) - this.object.rotation.y * -1;
      const w = THREE.MathUtils.smoothstep(dz, 2, 6) * (1 - THREE.MathUtils.smoothstep(dz, 24, 34));
      look = clamp(-yaw, -1.0, 1.0) * w;
      twist = look * 0.18;
    } else {
      // Nothing to look at: glance around now and then.
      const n = this._time * 0.37;
      const i = Math.floor(n);
      const f = n - i;
      const g = (hashRand(i * 12.9 + 3.1) - 0.5) * 0.9 * (hashRand(i * 7.7) > 0.45 ? 1 : 0.15);
      look = g * Math.sin(Math.PI * clamp(f * 1.6, 0, 1));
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
      if (kind === 'window') this._duck = 0.22; // wince
    }
  }

  /** A near miss: flinch away from it, duck, and look back at it. at = the hazard (world). */
  flinch(at) {
    if (!this.object || this.down || features.crashJuice === false) return;
    const p = this.object.position;
    const side = at ? Math.sign(at.x - p.x) || 1 : 1;
    // Lean away (lean spring: + rotation.z tips the top toward −X).
    this._leanV += side * 2.4;
    this._wob.v += -side * 1.2;
    this._duck = 0.2;
    this._swayX.v += side * 1.5;
    if (this.anim) {
      this._glance = 0.8;
      this._glanceSide = side;
      this._check = 0;
    }
    this._bus?.emit(EV.RIDER_FLINCH, { side, at: at ?? null });
  }

  /**
   * A hit we ride through (damage / shield): the bike is knocked about and
   * the courier with it. Presentation only. hit = { kind, at, vehicle }.
   */
  stagger(hit, strength = 1) {
    if (!this.object || this.down || features.crashJuice === false) return;
    const p = this.object.position;
    const { kind, away } = classify(hit, p, Math.sign(this.object.rotation.z) || 1);
    const s = strength;
    const awayW = -away; // turn-local side -> world side
    if (kind === 'trip') {
      this._pitch.v += 4.2 * s; // front drops into the hole
      this._lurch.v += 3.2 * s; // thrown over the bars a little
      this._wob.v += awayW * 1.6 * s;
    } else if (kind === 'side') {
      this._leanV += awayW * 4.5 * s;
      this._wob.v += awayW * 3.4 * s; // fishtail
      this._swayX.v += awayW * 2.5 * s;
    } else if (kind === 'shunt') {
      this._pitch.v -= 2.6 * s;
      this._lurch.v -= 2.5 * s;
      this._wob.v += awayW * 2 * s;
    } else {
      this._pitch.v += 3.0 * s; // ran into it: nose dips, body pitches on
      this._lurch.v += 3.6 * s;
      this._wob.v += awayW * 2.4 * s;
      this._leanV += awayW * 1.8 * s;
    }
    this._duck = 0.25 * s;
    if (this.anim) {
      this._braceT = Math.max(this._braceT, 0.35);
      this._glance = 0.7;
      this._glanceSide = Math.sign(hit?.at ? hit.at.x - p.x : -awayW) || 1;
    }
    this._bus?.emit(EV.RIDER_STAGGER, { kind, side: awayW, at: p.clone(), strength: s });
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
    const o = this.object;
    const lean = o?.rotation.z || 0;
    // `slide` is the free distance ahead (Hazards clamps it to the vehicle).
    this._down = { t: 0, dur: duration, getup: false, slide: Math.min(2.6, this.speed * 0.28 + 0.4), side: Math.sign(lean) || 1 };
    this._celebrate = 0;
    this._glance = 0;
    this._check = 0;
    this._braceT = 0;
    this.crash = null;
    if (!o) return;
    const p = o.position;
    const hit = this._lastHit;
    this._lastHit = null;
    const { kind, away } = classify(hit, p, Math.sign(p.x) || 1);
    if (features.crashJuice !== false && this.anim && this.bike && this.who) {
      // Zero the wrapper's lean and heading: the lean carries into the bike.
      o.rotation.set(0, 0, 0);
      this._leanV = 0;
      this._pitch.x = this._pitch.v = 0;
      this._wob.x = this._wob.v = 0;
      this._rock = 0;
      if (this.turn) this.turn.rotation.set(0, Math.PI, 0);
      this.anim.upper?.action?.setEffectiveWeight(0);
      this.anim.upper = null;
      this.crash = new Crash(
        { bike: this.bike, who: this.who, anim: this.anim, wheels: this.wheels, wheelSpin: this.wheelSpin },
        { kind, away, speed: this.speed, dur: duration, lean, seed: Math.round(-p.z * 7) }
      );
    }
    this.crashFx = this.crashFx || { kind, body: new THREE.Vector3(), bike: new THREE.Vector3(), bodyVel: new THREE.Vector3(), bikeVel: new THREE.Vector3(), bodyGround: false, bikeGround: false, focus: new THREE.Vector3(), active: false };
    this.crashFx.kind = kind;
    this.crashFx.active = !!this.crash;
    this._bus?.emit(EV.RIDER_CRASH, { kind, side: -away, at: p.clone(), speed: this.speed, duration });
  }

  // While knocked down: the bike and courier separate and tumble (Crash),
  // the courier gets up and climbs back on. Returns true on the frame the
  // rider gets back up.
  tickDown(dt) {
    this.downTimer -= dt;
    const downed = this.downTimer > 0;
    const k = this._down;
    const c = this.crash;
    if (this.anim && k && c) {
      k.t += dt;
      c.setFree(k.slide);
      c.tick(dt, this.object.position.x);
      this.anim.update(dt);
      this._crashFx(c);
      if (!downed) {
        c.restore();
        this.crash = null;
        this._down = null;
        if (this.crashFx) this.crashFx.active = false;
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

  // World-space crash state for FX and the cameras (turn-local -> world:
  // x and z flip), and the one-shot impacts as bus events.
  _crashFx(c) {
    const f = this.crashFx;
    const p = this.object.position;
    const toW = (out, l) => out.set(p.x - l.x, p.y + l.y, p.z - l.z);
    toW(f.body, c.body);
    toW(f.bike, c.bikePos);
    f.bodyVel.set(-c.bodyVel.x, c.bodyVel.y, -c.bodyVel.z);
    f.bikeVel.set(-c.bikeVel.x, 0, -c.bikeVel.z);
    f.bodyGround = c.bodyGround;
    f.bikeGround = c.bikeGround;
    // Camera focus: between the courier and the bike, leaning to the courier.
    f.focus.copy(f.body).lerp(f.bike, 0.35).setY(0.5);
    for (const e of c.events) {
      this._bus?.emit(EV.RIDER_IMPACT, { part: e.type, at: (e.type === 'body' ? f.body : f.bike).clone().setY(0.05), strength: e.strength, kind: c.kind });
    }
    c.events.length = 0;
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
    this.crash = null; // its objects go with this.object below
    this.crashFx = null;
    this._down = null;
    this._lookAt = null;
    this._lastHit = null;
    this._pitch = { x: 0, v: 0 };
    this._wob = { x: 0, v: 0 };
    this._swayX = { x: 0, v: 0 };
    this._swayZ = { x: 0, v: 0 };
    this._lurch = { x: 0, v: 0 };
    this._rock = 0;
    this._rockW = 0;
    this._time = 0;
    this._duck = 0;
    this._check = 0;
    this._checkSide = 1;
    this._checked = null;
    this._lastVx = 0;
    this._lastSpeed = 0;
    this.scrape = 0;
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
