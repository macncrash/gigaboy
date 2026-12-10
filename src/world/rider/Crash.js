// Crash: the wipe-out while the rider is knocked down. The bike and the
// courier separate and each follows an authored path shaped by what hit them:
//
//   rear    rode into the back of something parked (parcel van): the bike
//           stands on its nose, the courier goes over the bars and off the
//           side of whatever stopped them
//   headon  an oncoming vehicle: thrown back and sideways with a backward
//           flip, the bike flung back spinning on its side
//   side    swiped from the side: the bike is swept out from under them and
//           slides away; the courier cartwheels / log-rolls off the far side
//   trip    the front wheel dropped (pothole) or anything else: over the bars
//           forward, the bike low-sides
//   shunt   hit from behind: like trip, further
//
// Paths are kinematic (eased displacement + ballistic arc + spin that settles
// into the clip's lying pose), not a physics solve: they are bounded (never
// through the vehicle that stopped you — `_down.slide` is the free distance
// ahead that Hazards measured) and always end where the get-up clip starts.
// The courier's flailing limbs come from the `wipeout` clip with its own
// somersault removed (CourierAnim.lockHips); the rigid tumble is ours.
//
// Space: everything is in the rider's `turn` group: +Z = forward, +X = the
// rider's left (world −X), +Y up. The wrapper's lean and heading are zeroed
// at the impact (the lean is carried into the bike's roll), so turn-local
// offsets map to world offsets as (x, z) -> (−x, −z).
//
// Total time is the knockdown's `dur` (set by Session); every beat below is a
// fraction of it, so time lost is unchanged.
import * as THREE from 'three';
import { hashRand } from '../../core/Rng.js';
import { clamp } from '../../core/math.js';

const TAU = Math.PI * 2;
const PIVOT = new THREE.Vector3(0, 1.02, 0); // the wipeout clip's tumble centre (courier local)
const LIE_Y = 0.16; // pivot height lying face down (the getup clip's first frame)
const BIKE_LIE = 1.4; // roll of a bike lying on its side (rad)
const BIKE_LIE_Y = 0.1;

// Beats, as fractions of a 1.6 s knockdown.
const REF = 1.6;
const B = {
  air: 0.34, // courier airborne until
  bounce: 0.13, // one small bounce after landing
  slide: 0.56, // courier stops sliding
  rot: 0.48, // tumble spin done
  getup: 0.6, // get-up clip starts
  stand: 1.34, // ... and is standing
  bikeStop: 0.52,
  rightFrom: 1.12, // bike picked up
  back: 1.24, // everything slides back under the wrapper from here ...
  home: 1.55, // ... to here
};

// Per-kind recipe. Distances are metres at a reference speed of ~8 m/s and
// scaled by the rider's speed; `away` = the side away from what hit you.
const KINDS = {
  rear: { cx: 1.5, cz: 1.4, h: 0.95, flip: 1, roll: 0, yaw: 0.5, bx: 0.45, bz: 0.35, byaw: 0.9, endo: 0.8, wheelie: 0, bdrop: 1 },
  headon: { cx: 1.3, cz: -2.4, h: 1.15, flip: -1, roll: 0, yaw: 2.4, bx: 0.7, bz: -1.9, byaw: -2.6, endo: 0, wheelie: 0.55, bdrop: -1 },
  side: { cx: 2.6, cz: 1.5, h: 0.6, flip: 0, roll: 1, yaw: 0.4, bx: 1.8, bz: 1.5, byaw: 1.7, endo: 0, wheelie: 0, bdrop: -1 },
  trip: { cx: 0.5, cz: 2.6, h: 0.8, flip: 1, roll: 0, yaw: 0.3, bx: 0.25, bz: 1.4, byaw: 0.8, endo: 0.45, wheelie: 0, bdrop: 1 },
  shunt: { cx: 0.7, cz: 3.0, h: 0.9, flip: 1, roll: 0, yaw: -0.4, bx: 0.5, bz: 2.0, byaw: -1.2, endo: 0, wheelie: 0.3, bdrop: -1 },
};
export const CRASH_KINDS = Object.keys(KINDS);

const ONCOMING = new Set(['minivan', 'sedan', 'cybertruck', 'train']);
const GROUND = new Set(['pothole', 'bump']);

const smooth = (t) => t * t * (3 - 2 * t);
const easeOut = (t, p) => 1 - Math.pow(1 - clamp(t, 0, 1), p);

const _q = new THREE.Quaternion();
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _p = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

/**
 * Which way a hit sends you. hit = { kind, at } from the last hazard:hit;
 * p = rider world position. Returns { kind, away } (away: turn-local side, ±1).
 */
export function classify(hit, p, fallbackSide = 1) {
  if (!hit?.at) return { kind: 'trip', away: fallbackSide };
  const lx = -(hit.at.x - p.x); // turn-local: + = the rider's left
  const lz = -(hit.at.z - p.z); // + = ahead
  const away = Math.abs(lx) > 0.15 ? -Math.sign(lx) : fallbackSide;
  if (GROUND.has(hit.kind)) return { kind: 'trip', away };
  // Vehicles report their centre: measure from the end of the body instead.
  const edge = Math.max(0, Math.abs(lz) - (hit.vehicle ? 2.1 : 0.4));
  if (Math.abs(lx) > 1.0 && Math.abs(lx) > edge * 0.9) return { kind: 'side', away };
  if (lz < 0) return { kind: 'shunt', away };
  return { kind: ONCOMING.has(hit.kind) ? 'headon' : 'rear', away };
}

export class Crash {
  /**
   * bike, who: the Object3Ds inside the rider's turn group; anim: CourierAnim
   * (or null); wheels: bike wheel nodes; opts: { kind, away, speed, dur, lean, seed }.
   */
  constructor({ bike, who, anim, wheels, wheelSpin }, { kind = 'trip', away = 1, speed = 8, dur = REF, lean = 0, seed = 0 }) {
    this.bike = bike;
    this.who = who;
    this.anim = anim;
    this.wheels = wheels || [];
    this.wheelSpin = wheelSpin || 3;
    this.kind = KINDS[kind] ? kind : 'trip';
    this.r = KINDS[this.kind];
    this.away = away || 1;
    this.speed = speed;
    this.dur = dur;
    this.ts = dur / REF; // beat scale
    this.lean = lean; // wrapper roll at impact (world, rad)
    this.t = 0;
    this.seed = seed;
    // Distances scale with speed (a crawl crash is short, a boosted one long).
    this.k = clamp(0.45 + speed * 0.07, 0.6, 1.35);
    this.fwdCap = Infinity; // set from the free distance ahead (setFree)
    this.getup = false;
    this.landed = false; // courier's first ground contact happened
    this.bikeDown = false;
    // Live presentation state for FX (turn-local, converted by the Rider).
    this.body = new THREE.Vector3(); // courier pivot offset
    this.bodyVel = new THREE.Vector3();
    this.bikePos = new THREE.Vector3();
    this.bikeVel = new THREE.Vector3();
    this.bodyGround = false; // pivot near the ground and moving
    this.bikeGround = false; // bike on its side and sliding
    this.events = []; // one-shot { type: 'body'|'bike', strength } since last read
    this._lastBody = new THREE.Vector3();
    this._lastBike = new THREE.Vector3();
    // Final orientations.
    const r = this.r;
    this.chiEnd = Math.PI / 2 + r.flip * TAU; // forward / backward flips end face down
    this.phiEnd = r.roll * this.away * TAU;
    this.psiEnd = r.yaw * this.away + (hashRand(seed * 3.7) - 0.5) * 0.6;
    this.bikeYawEnd = r.byaw * this.away * (0.8 + hashRand(seed * 5.3) * 0.4);
    this.bikeRollEnd = -r.bdrop * this.away * BIKE_LIE; // top falls toward away (bdrop 1) or toward the hit (−1)
    this._lockedHips = false;
  }

  /** Clear distance ahead (m) before whatever stopped the rider. */
  setFree(slide) {
    if (Number.isFinite(slide)) this.fwdCap = Math.max(0, slide);
  }

  // Courier target displacement (turn-local), capped by the room ahead and
  // the street edges (worldX = the wrapper's world x).
  _courierEnd(worldX, out) {
    const r = this.r;
    let dz = r.cz * this.k;
    if (dz > 0) dz = Math.min(dz, this.fwdCap * 1.25);
    let dx = r.cx * this.k * this.away;
    // Never further than the sidewalk (world |x| <= 5.6): turn-local x = −world.
    const wx = clamp(worldX - dx, -5.6, 5.6);
    dx = worldX - wx;
    return out.set(dx, 0, dz);
  }

  _bikeEnd(worldX, out) {
    const r = this.r;
    let dz = r.bz * this.k;
    if (dz > 0) dz = Math.min(dz, this.fwdCap);
    let dx = r.bx * this.k * this.away;
    const wx = clamp(worldX - dx, -5.0, 5.0);
    dx = worldX - wx;
    return out.set(dx, 0, dz);
  }

  /** Advance (sim dt). worldX: the wrapper's world x. Returns false when done. */
  tick(dt, worldX) {
    this.t += dt;
    const t = this.t / this.ts; // in reference seconds
    if (!this._end) {
      this._end = this._courierEnd(worldX, new THREE.Vector3());
      this._bEnd = this._bikeEnd(worldX, new THREE.Vector3());
    }
    const back = smooth(clamp((t - B.back) / (B.home - B.back), 0, 1));
    this._tickBike(t, dt, back);
    this._tickCourier(t, dt, back);
    // Velocities for FX.
    if (dt > 0) {
      this.bodyVel.subVectors(this.body, this._lastBody).divideScalar(dt);
      this.bikeVel.subVectors(this.bikePos, this._lastBike).divideScalar(dt);
    }
    this._lastBody.copy(this.body);
    this._lastBike.copy(this.bikePos);
    return this.t < this.dur;
  }

  _tickBike(t, dt, back) {
    const r = this.r;
    const bike = this.bike;
    if (!bike) return;
    const e = this._bEnd;
    const u = clamp(t / B.bikeStop, 0, 1);
    const s = easeOut(u, 2.4);
    // Picked up and wheeled back.
    const right = smooth(clamp((t - B.rightFrom) / (B.home - B.rightFrom), 0, 1));
    const keep = 1 - back;
    // Drop onto its side: fast for a low-side, after the nose stand for an endo.
    const dropStart = r.endo ? 0.16 : r.wheelie ? 0.12 : 0.02;
    const drop = smooth(clamp((t - dropStart) / 0.2, 0, 1)) * (1 - right);
    // Endo (nose down about the front contact) / wheelie flick (front up about the rear).
    const endo = r.endo * Math.sin(Math.PI * clamp(t / 0.3, 0, 1)) * (1 - drop * 0.5);
    const wheelie = r.wheelie * Math.sin(Math.PI * clamp(t / 0.26, 0, 1));
    const pitch = endo - wheelie;
    const pivotZ = endo > 0 ? 0.56 : -0.56;
    const roll0 = -this.lean; // the lean at impact, in turn space
    const roll = roll0 * (1 - smooth(clamp(t / 0.15, 0, 1))) + this.bikeRollEnd * drop;
    const yaw = this.bikeYawEnd * s * (1 - right);
    this.bikePos.set(e.x * s * keep, 0, e.z * s * keep);
    bike.rotation.order = 'YXZ';
    bike.rotation.set(pitch, yaw, roll);
    // Pitch about the wheel contact: shift so that point stays on the ground.
    _p.set(0, 0, pivotZ);
    _v.copy(_p).applyEuler(_e.set(pitch, 0, 0, 'YXZ'));
    const lift = Math.abs(pitch) > 1e-4 ? _p.y - _v.y : 0;
    const dzPivot = Math.abs(pitch) > 1e-4 ? _p.z - _v.z : 0;
    bike.position.set(this.bikePos.x, BIKE_LIE_Y * drop + lift + Math.abs(Math.sin(roll)) * 0.02, this.bikePos.z + dzPivot);
    // Wheels: the rear keeps spinning in the air, the front stops on contact.
    const spinK = Math.max(0, 1 - t * 1.1);
    for (const w of this.wheels) w.rotation.x += spinK * this.speed * dt * this.wheelSpin;
    const sliding = drop > 0.9 && u < 1 && right === 0;
    if (sliding && !this.bikeDown) {
      this.bikeDown = true;
      this.events.push({ type: 'bike', strength: clamp(this.speed / 10, 0.3, 1) });
    }
    this.bikeGround = sliding;
  }

  _tickCourier(t, dt, back) {
    const who = this.who;
    const a = this.anim;
    if (!who) return;
    const r = this.r;
    const e = this._end;
    const keep = 1 - back;
    // Horizontal: launched, decelerating to a stop.
    const sh = easeOut(t / B.slide, 2.2);
    const dx = e.x * sh;
    const dz = e.z * sh;
    // Vertical (pivot height): seat height -> lying, an arc, one small bounce.
    const ua = clamp(t / B.air, 0, 1);
    let y = 1.02 + (LIE_Y - 1.02) * smooth(ua) + r.h * this.k * Math.sin(Math.PI * ua) * (1 - ua * 0.35);
    const ub = (t - B.air) / B.bounce;
    if (ub > 0 && ub < 1) y += 0.12 * this.k * Math.sin(Math.PI * ub);
    if (!this.landed && t >= B.air) {
      this.landed = true;
      this.events.push({ type: 'body', strength: clamp(0.4 + r.h * 0.5, 0.4, 1) });
    }
    this.bodyGround = t >= B.air && t < B.slide;

    if (!this.getup) {
      // Tumble: spin settles into the face-down lie (the get-up's first frame).
      const sr = easeOut(t / B.rot, 1.8);
      const chi = this.chiEnd * sr;
      const phi = -this.lean * (1 - sr) + this.phiEnd * sr;
      const psi = this.psiEnd * smooth(clamp(t / B.rot, 0, 1));
      // q = Ry(psi) · Rz(phi) · Rx(chi)
      _q.setFromAxisAngle(Y, psi);
      _q.multiply(_qa.setFromAxisAngle(Z, phi));
      _q.multiply(_qb.setFromAxisAngle(X, chi));
      who.quaternion.copy(_q);
      // Rigid about the pivot: position = pivot' − q·pivot.
      _v.copy(PIVOT).applyQuaternion(_q);
      who.position.set(dx - _v.x, y - _v.y, dz - _v.z);
      this.body.set(dx, y, dz);
      if (a && !this._lockedHips) {
        a.fullShot('wipeout', { hold: true, loop: true, fade: 0.05, timeScale: 1.2 });
        a.lockHips?.('wipeout');
        this._lockedHips = true;
      }
      if (t >= B.getup) {
        // Hand over to the clip: lying face down, facing psi.
        this.getup = true;
        a?.lockHips?.(null);
        const dur = (B.stand - B.getup) * this.ts;
        const clipDur = a?.anim?.action?.('getup')?.getClip?.().duration || 1.2;
        a?.fullShot('getup', { hold: true, timeScale: clipDur / dur, fade: 0.08 });
        this._gx = dx;
        this._gz = dz;
      }
    }
    if (this.getup) {
      // Standing up where they landed, then back to the bike.
      const gx = this._gx * keep;
      const gz = this._gz * keep;
      who.quaternion.setFromAxisAngle(Y, this.psiEnd * keep);
      who.position.set(gx, 0, gz);
      this.body.set(gx, 0.9, gz);
      if (t >= B.home - 0.12 && a?.full?.hold) a.clearFull();
    }
  }

  /** Put the bike and courier back as they were (end of the knockdown, reset). */
  restore() {
    if (this.bike) {
      this.bike.rotation.order = 'XYZ';
      this.bike.position.set(0, 0, 0);
      this.bike.rotation.set(0, 0, 0);
    }
    if (this.who) {
      this.who.position.set(0, 0, 0);
      this.who.quaternion.identity();
    }
    this.anim?.lockHips?.(null);
    this.anim?.clearFull();
  }
}
