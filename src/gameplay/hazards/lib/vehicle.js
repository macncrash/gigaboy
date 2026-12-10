// A road vehicle's moving parts and lights, driven from how its root actually
// moved this frame: wheels roll with the distance covered (backwards when
// reversing), front wheels steer into the yaw rate, the body squats and
// pitches on its suspension, and lamps (head, tail/brake, reverse,
// indicators) follow the atmosphere's emit level through the GlowField.
// Works on GLB vehicles (wheel_* Groups, lod0 body, headlight/taillight
// anchors) and degrades to nothing on placeholders.
import * as THREE from 'three';
import { damp } from '../../../core/math.js';
import { env } from './env.js';
import { LIGHT } from './lamps.js';
import { DISC } from './decals.js';

const STEER_MAX = 0.45;

export function rigVehicle(mesh, { glow = null, decals = null, pool = true } = {}) {
  const gb = mesh.userData.gb || {};
  const nodes = gb.nodes || {};
  const anchors = gb.anchors || {};
  const wheels = [];
  for (const key of Object.keys(nodes)) {
    if (!key.startsWith('wheel_')) continue;
    const node = nodes[key];
    const front = /^wheel_F/.test(key);
    if (front) node.rotation.order = 'YXZ'; // steer about Y, then roll about the steered axle
    wheels.push({ node, r: Math.max(0.08, node.position.y), front });
  }
  const fz = wheels.filter((w) => w.front).map((w) => w.node.position.z);
  const rz = wheels.filter((w) => !w.front).map((w) => w.node.position.z);
  const wheelbase = fz.length && rz.length ? Math.max(1, Math.abs(fz[0] - rz[0])) : 2.6;
  const body = nodes.lod0 || null;

  const lamps = { head: [], tail: [], rev: [], indL: [], indR: [] };
  if (glow) {
    for (const s of ['L', 'R']) {
      const h = anchors[`headlight_${s}`];
      const t = anchors[`taillight_${s}`];
      const out = s === 'L' ? 1 : -1; // the model's own left is +X
      if (h) {
        lamps.head.push(glow.add(mesh, h.x, h.y, h.z + 0.05, LIGHT.head, 0.55, 0));
        lamps[`ind${s}`].push(glow.add(mesh, h.x + out * 0.12, h.y + 0.02, h.z + 0.04, LIGHT.amber, 0.42, 0));
      }
      if (t) {
        lamps.tail.push(glow.add(mesh, t.x, t.y, t.z - 0.05, LIGHT.tail, 0.38, 0));
        lamps.rev.push(glow.add(mesh, t.x * 0.62, t.y - 0.06, t.z - 0.05, LIGHT.white, 0.34, 0));
        lamps[`ind${s}`].push(glow.add(mesh, t.x + out * 0.1, t.y + 0.06, t.z - 0.04, LIGHT.amber, 0.4, 0));
      }
    }
  }
  // Night: a soft pool of light on the road ahead of the headlights.
  const front = anchors.headlight_L?.z ?? 2;
  const poolDecal = decals && pool && lamps.head.length ? decals.add({ follow: mesh, y: 0.025, w: 3.2, d: 6, color: LIGHT.head, a: 0, shape: DISC }) : null;

  const rig = {
    mesh,
    wheels,
    body,
    bodyY: body ? body.position.y : 0,
    lamps,
    pool: poolDecal,
    steer: 0,
    pitch: 0,
    speed: 0, // signed, along the model's forward (+Z) axis, m/s
    t: 0,
    blink: 0,
    _px: mesh.position.x,
    _pz: mesh.position.z,
    _yaw: mesh.rotation.y,
    _init: false,
    /** Forget the previous pose (after a teleport/shift) so nothing jumps. */
    resync() {
      this._px = mesh.position.x;
      this._pz = mesh.position.z;
      this._yaw = mesh.rotation.y;
    },
    /**
     * Per frame. opts: { lights = 1 (0..1 headlight duty, scaled up by emit),
     * brake = 0..1, reverse = bool, indicate: null | 'L' | 'R' | 'both' }.
     */
    update(dt, { lights = 1, brake = 0, reverse = false, indicate = null } = {}) {
      if (dt <= 0) return;
      const p = mesh.position;
      const yaw = mesh.rotation.y;
      const dx = p.x - this._px;
      const dz = p.z - this._pz;
      let dyaw = yaw - this._yaw;
      this._px = p.x;
      this._pz = p.z;
      this._yaw = yaw;
      if (Math.abs(dx) + Math.abs(dz) > 6) return; // teleported (debug spawn shift)
      dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      const dist = dx * Math.sin(yaw) + dz * Math.cos(yaw);
      const v = dist / dt;
      const accel = (v - this.speed) / dt;
      this.speed = v;
      for (const w of wheels) w.node.rotation.x += dist / w.r;
      // Front wheels into the turn (bicycle model), held when nearly stopped.
      const sp = Math.abs(v);
      const target = sp > 0.3 ? THREE.MathUtils.clamp(Math.atan((dyaw / dt) * wheelbase / sp) * Math.sign(v), -STEER_MAX, STEER_MAX) : this.steer;
      this.steer = damp(this.steer, target, 10, dt);
      for (const w of wheels) if (w.front) w.node.rotation.y = this.steer;
      // Suspension: nose dips under braking, squats when pulling away, a
      // little road shimmer with speed.
      this.t += dt * (2 + sp);
      this.pitch = damp(this.pitch, THREE.MathUtils.clamp(-accel * 0.006, -0.05, 0.05), 6, dt);
      if (body) {
        body.rotation.x = this.pitch;
        body.position.y = this.bodyY + Math.sin(this.t * 2.3) * Math.min(0.012, sp * 0.002);
      }
      // Lamps.
      const emit = env.emit;
      this.blink += dt;
      const blinkOn = (this.blink % 0.7) < 0.38;
      const head = lights * (0.25 + 0.75 * emit);
      for (const l of lamps.head) l.k = head * 1.1;
      const tail = 0.18 + 0.55 * emit + brake * 0.9;
      for (const l of lamps.tail) l.k = tail;
      for (const l of lamps.rev) l.k = reverse ? 1.1 : 0;
      const iL = indicate === 'L' || indicate === 'both';
      const iR = indicate === 'R' || indicate === 'both';
      for (const l of lamps.indL) l.k = iL && blinkOn ? 1.3 : 0;
      for (const l of lamps.indR) l.k = iR && blinkOn ? 1.3 : 0;
      if (this.pool) {
        const a = lights * emit * 0.32;
        const fx = Math.sin(yaw);
        const fzz = Math.cos(yaw);
        this.pool.a = a;
        this.pool.dx = fx * (front + 3.2);
        this.pool.dz = fzz * (front + 3.2);
        this.pool.yaw = yaw;
      }
    },
  };
  return rig;
}
