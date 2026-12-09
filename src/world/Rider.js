// The player entity: model (from the asset library), forward motion,
// steering, lean, bump hop, knockdown and the shield bubble.
import * as THREE from 'three';
import { clamp, damp, lambdaFor } from '../core/math.js';
import { disposeObject3D } from '../engine/dispose.js';
import { LANE_HALF, Z_SCALE } from './layout.js';
import { Animator } from '../assets/Animator.js';

// Ported from the old per-frame lerp factors (0.2 / 0.25 / 0.18 at 60 fps).
const LEAN_LAMBDA = lambdaFor(0.2);
const STEER_LAMBDA = lambdaFor(0.25);
const TILT_LAMBDA = lambdaFor(0.18);

const STEER_RATE = 7; // lateral units/s at full steer
const HOP_GRAVITY = 26;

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
  }

  get position() {
    return this.object.position;
  }

  get down() {
    return this.downTimer > 0;
  }

  build(vehicle, speedScale = 1) {
    this.reset();
    const name = `veh_${vehicle.id}`;
    let obj;
    this.anim = null;
    this.bike = null;
    this.crank = null;
    if (this.assets.has(name) || this.assets.has('veh_ebike')) {
      // Model path: a wrapper that leans, holding the bike and the courier.
      // Models face +Z; the rider travels toward -Z.
      const veh = this.assets.has(name) ? name : 'veh_ebike';
      obj = new THREE.Group();
      const turn = new THREE.Group();
      turn.rotation.y = Math.PI;
      obj.add(turn);
      const bike = this.assets.instance(veh, { paint: { A: vehicle.color } });
      turn.add(bike);
      const nodes = bike.userData.gb.nodes;
      this.bike = bike;
      this.wheels = [nodes.wheel_rear, nodes.wheel_front].filter(Boolean);
      this.wheelSpin = 1 / 0.34; // rad per metre (wheel radius)
      this.steerPivot = nodes.steer_pivot || null;
      this.steerRest = this.steerPivot ? this.steerPivot.rotation.y : 0;
      this.crank = nodes.crank || null;
      if (this.assets.has('char_rider')) {
        const who = this.assets.instance('char_rider');
        turn.add(who);
        const lib = `anim_rider_${vehicle.id}`;
        this.anim = new Animator(who, this.assets.clips(this.assets.has(lib) ? lib : 'anim_rider_ebike'));
        this.anim.play('pedal', { fade: 0 });
      }
    } else {
      obj = this.assets.instance(this.assets.names?.().includes(name) ? name : 'veh_ebike', { color: vehicle.color, placeholder: true });
      obj.add(this.assets.instance('char_rider', { color: vehicle.color, placeholder: true }));
      const nodes = obj.userData.gb.nodes;
      this.wheels = [nodes.wheel_rear, nodes.wheel_front].filter(Boolean);
      this.wheelSpin = 1.6;
      this.steerPivot = nodes.steer_pivot || null;
      this.steerRest = 0;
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

    p.z -= speed * dt;
    p.x += steer * STEER_RATE * dt;
    p.x = clamp(p.x, -LANE_HALF, LANE_HALF);
    this.object.rotation.z = damp(this.object.rotation.z, -steer * 0.32, LEAN_LAMBDA, dt);
    // Turn the handlebars + front wheel into the steer.
    if (this.steerPivot) {
      this.steerPivot.rotation.y = damp(this.steerPivot.rotation.y, this.steerRest - steer * 0.5, STEER_LAMBDA, dt);
    }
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

  // Courier animation: pedal cadence follows speed (the crank stays in step
  // with the feet), tuck on boost, coast on the brakes, lean the body into the
  // steer with the additive poses.
  _animate(dt, { steer, boost, brake, speed }) {
    const a = this.anim;
    const base = brake ? 'coast' : boost ? 'boost_tuck' : 'pedal';
    const act = a.play(a.has(base) ? base : 'pedal', { fade: 0.18 });
    const cadence = THREE.MathUtils.clamp(speed / 5.2, 0.5, 2.2); // crank revs per second
    if (act && base === 'pedal') act.timeScale = cadence;
    this._steer = damp(this._steer ?? 0, steer, STEER_LAMBDA, dt);
    a.setAdditive('steer_R_pose', Math.max(0, this._steer));
    a.setAdditive('steer_L_pose', Math.max(0, -this._steer));
    a.update(dt);
    if (this.crank && !brake) {
      this._crank = (this._crank ?? 0) + cadence * dt * Math.PI * 2;
      this.crank.rotation.x = this._crank;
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

  // One-shot throw toward world side (+1 = +X, the rider's right).
  playThrow(side) {
    this.anim?.oneShot(side > 0 ? 'throw_R' : 'throw_L', { fade: 0.06 });
  }

  hop(v = 5) {
    this.hopVel = v;
  }

  knockdown(duration) {
    this.downTimer = duration;
    this._getup = false;
    this.anim?.play('wipeout', { fade: 0.05 });
  }

  // While knocked down: tip over, then remount. Returns true on the frame the
  // rider gets back up.
  tickDown(dt) {
    this.downTimer -= dt;
    const downed = this.downTimer > 0;
    if (this.anim) {
      // The bike tips over; the courier tumbles, then climbs back on.
      this.object.rotation.z = damp(this.object.rotation.z, 0, TILT_LAMBDA, dt);
      this.bike.rotation.z = damp(this.bike.rotation.z, downed && this.downTimer > 0.5 ? 1.25 : 0, TILT_LAMBDA, dt);
      if (!this._getup && this.downTimer < 1.0) {
        this._getup = true;
        this.anim.play('getup', { fade: 0.1, loop: false, timeScale: 1.2 });
      }
      this.anim.update(dt);
      if (!downed) {
        this.bike.rotation.z = 0;
        this.anim.play('pedal', { fade: 0.15 });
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
    this.crank = null;
    this._steer = 0;
    this._crank = 0;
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
  }
}
