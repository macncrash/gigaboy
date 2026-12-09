// Throws: ballistics, projectiles in flight, the aim reticle / landing
// prediction, and landing resolution against the street's lots.
import * as THREE from 'three';
import { EV } from '../core/events.js';
import { disposeObject3D, uniqueMaterial } from '../engine/dispose.js';
import { Z_SCALE } from '../world/layout.js';

// Ballistic constants shared by the throw solver. A fixed launch height and
// gravity give a constant flight time, so a throw's landing point is fully
// determined by where the rider is when they release.
export const GRAVITY = 22;
export const THROW_VY = 7.5;
export const THROW_Y0 = 1.4;
export const LAND_Y = 0.24;
// Solve THROW_Y0 + THROW_VY t - ½g t² = LAND_Y for the positive root.
export const FLIGHT_T = (THROW_VY + Math.sqrt(THROW_VY * THROW_VY + 2 * GRAVITY * (THROW_Y0 - LAND_Y))) / GRAVITY;

const MAILBOX_R = 0.6;
const WINDOW_HALF_X = 0.9;
const WINDOW_HALF_Z = 1.1 * Z_SCALE;

// Landing zones are stretched along Z by Z_SCALE: the rider sweeps past a
// target Z_SCALE times faster in m/s, so this keeps the release window (in
// seconds) unchanged. Elliptical distance from a target, in X units.
const zoneDist = (pos, c) => Math.hypot(pos.x - c.x, (pos.z - c.z) / Z_SCALE);

export class Throws {
  constructor({ scene, root, assets, bus, session, rider, street }) {
    this.scene = scene;
    this.root = root;
    this.assets = assets;
    this.bus = bus;
    this.session = session;
    this.rider = rider;
    this.street = street;
    this.projectiles = [];
    this.lastTargetPorch = null; // predicted-landing world pos for HUD text
    this._buildReticle();
  }

  _buildReticle() {
    // A pulsing ring that hovers where the next throw will land, so the
    // keyboard player can see their aim without a mouse cursor.
    this.reticle = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1.0, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    this.reticle.rotation.x = -Math.PI / 2;
    this.reticle.visible = false;
    this.scene.add(this.reticle);
  }

  // Per-shift throw geometry. The item always arcs out toward the delivery
  // side with a constant lateral reach + slight forward lead, so aiming is
  // about lane position and timing (Paperboy-style), not auto-snapping.
  // Reach is matched to where porches sit (a touch more for stronger arms);
  // it is NOT inflated by the arm upgrade — that made aiming harder.
  begin(vehicle, { deliverSide = null, invertSteer = false } = {}) {
    this.reset();
    this.deliverSide = deliverSide;
    this.invertSteer = !!invertSteer;
    // +0.4 over the original: model-house porches sit at |x| 6.2, the old
    // placeholder porches averaged 5.8, and the lane position you throw from
    // (and so the steering between two-sided deliveries) should not change.
    this.reach = 3.7 + vehicle.power * 0.15;
    this.lead = 1.6 * Z_SCALE; // how far ahead of the rider it lands
    // How forgiving a landing is. The arm upgrade widens this (easier to hit).
    this.catchRadius = 1.3 + (vehicle.catchBonus || 0);
  }

  // The side a throw flies toward: the level's delivery side, or (on two-sided
  // levels) whichever way the rider is currently steering.
  throwSide(steerSign = 0) {
    if (this.deliverSide) return this.deliverSide;
    return steerSign < 0 ? -1 : 1;
  }

  // Where a throw launched right now would land (used for the aim marker).
  predictedLanding(steerSign = 0) {
    const p = this.rider.position;
    return new THREE.Vector3(p.x + this.throwSide(steerSign) * this.reach, 0.06, p.z - this.lead);
  }

  // Throw request from input (keyboard Space / click / touch). `rawSteerSign`
  // is the input's steer sign; it is mirrored on inverted-controls levels.
  // Fixed trajectory toward the delivery side — it lands wherever the rider's
  // lane + timing put it; the landing marker shows exactly where.
  tryThrow(rawSteerSign = 0) {
    if (!this.session.canThrow() || this.rider.down) return false;
    this.session.useAmmo();
    const steerSign = this.invertSteer ? -rawSteerSign : rawSteerSign;
    const p = this.rider.position;
    const start = new THREE.Vector3(p.x, THROW_Y0, p.z);
    const side = this.throwSide(steerSign);
    const vel = new THREE.Vector3((side * this.reach) / FLIGHT_T, THROW_VY, -this.lead / FLIGHT_T);
    const mesh = this.assets.instance('proj_bag');
    mesh.position.copy(start);
    this.root.add(mesh);
    this.projectiles.push({ mesh, vel, life: 2.4 });
    this.bus.emit(EV.THROW, { side, at: start.clone() });
    return true;
  }

  // steer: world-space steer this frame (drives the two-sided throw side).
  update(dt, steer) {
    this._updateAim(steer);
    this._updateProjectiles(dt);
  }

  // Park the aim marker where a throw launched now would land, and tint it
  // green when it's over a deliverable mat/mailbox so the player can line up.
  _updateAim(steer) {
    const land = this.predictedLanding(steer);
    const r = this.reticle;
    r.visible = true;
    r.position.set(land.x, 0.06, land.z);
    // Reticle grows with the catch radius so a bigger landing zone is visible.
    const s = this.catchRadius * (1 + Math.sin((this.rider.distance / Z_SCALE) * 2) * 0.06);
    r.scale.set(s, s * Z_SCALE, s); // local y is world Z: show the stretched zone
    const { result } = this.landingTarget(land);
    const onTarget = result === 'perfect' || result === 'bonus'; // never over a window
    const mat = uniqueMaterial(r);
    mat.color.set(onTarget ? 0x39ff14 : 0xffffff);
    mat.opacity = onTarget ? 1 : 0.55;
    this.lastTargetPorch = land.clone().setY(0.3);
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const d = this.projectiles[i];
      d.vel.y -= GRAVITY * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.life -= dt;

      const landed = d.mesh.position.y <= 0.22;
      if (landed || d.life <= 0) {
        const at = d.mesh.position.clone();
        const { result, lot } = landed ? this.resolveLanding(at) : { result: 'miss', lot: null };
        if (result === 'miss') this.bus.emit(EV.MISS, { at });
        else this.session.delivery(result, at, lot);
        this.root.remove(d.mesh);
        disposeObject3D(d.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  // Classify a ground point against nearby deliverable lots (shared by the aim
  // marker and actual landing resolution). Returns { result, lot }.
  landingTarget(pos) {
    for (const lot of this.street.lots) {
      if (lot.used || !lot.deliverable) continue;
      if (lot.mailbox && zoneDist(pos, lot.mailbox) < MAILBOX_R) return { result: 'bonus', lot };
      if (zoneDist(pos, lot.porch) < this.catchRadius) return { result: 'perfect', lot };
      const win = lot.window;
      if (Math.abs(pos.x - win.x) < WINDOW_HALF_X && Math.abs(pos.z - win.z) < WINDOW_HALF_Z) return { result: 'window', lot };
    }
    return { result: 'miss', lot: null };
  }

  resolveLanding(pos) {
    const hit = this.landingTarget(pos);
    if (hit.lot) {
      hit.lot.used = true;
      if (hit.result !== 'window') this.markDelivered(hit.lot);
    }
    return hit;
  }

  markDelivered(lot) {
    if (!lot.porchMesh) return;
    const mat = uniqueMaterial(lot.porchMesh);
    mat.color.set(0x888888);
    mat.emissive.set(0x222222);
  }

  // Debug/harness: drop anything in flight.
  clearProjectiles() {
    for (const d of this.projectiles) {
      this.root.remove(d.mesh);
      disposeObject3D(d.mesh);
    }
    this.projectiles = [];
  }

  reset() {
    this.clearProjectiles();
    this.lastTargetPorch = null;
    if (this.reticle) this.reticle.visible = false;
  }

  dispose() {
    this.reset();
    this.scene.remove(this.reticle);
    disposeObject3D(this.reticle);
  }
}
