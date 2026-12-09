// The player entity: model (from the asset library), forward motion,
// steering, lean, bump hop, knockdown and the shield bubble.
import * as THREE from 'three';
import { clamp, damp, lambdaFor } from '../core/math.js';
import { disposeObject3D } from '../engine/dispose.js';
import { LANE_HALF, Z_SCALE } from './layout.js';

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
    const obj = this.assets.instance(this.assets.names?.().includes(name) ? name : 'veh_ebike', { color: vehicle.color });
    obj.add(this.assets.instance('char_rider', { color: vehicle.color }));
    const nodes = obj.userData.gb.nodes;
    this.wheels = [nodes.wheel_rear, nodes.wheel_front].filter(Boolean);
    this.steerPivot = nodes.steer_pivot || null;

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
    if (this.steerPivot) this.steerPivot.rotation.y = damp(this.steerPivot.rotation.y, -steer * 0.5, STEER_LAMBDA, dt);
    for (const w of this.wheels) w.rotation.x += speed * dt * 1.6; // roll forward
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

  hop(v = 5) {
    this.hopVel = v;
  }

  knockdown(duration) {
    this.downTimer = duration;
  }

  // While knocked down: tip over, then remount. Returns true on the frame the
  // rider gets back up.
  tickDown(dt) {
    this.downTimer -= dt;
    const downed = this.downTimer > 0;
    this.object.rotation.z = damp(this.object.rotation.z, downed ? 1.2 : 0, TILT_LAMBDA, dt);
    if (!downed) {
      this.object.rotation.z = 0;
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
