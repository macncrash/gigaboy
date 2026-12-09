// The throw's physics: one fixed lob, solved against the street's real
// surfaces (road, kerb-level ground, each lot's porch deck at its own height).
//
// A throw is committed at the key press: from the rider's position at that
// instant the item follows P(t) = S + V·t + ½·g·t², with a constant launch
// height, vertical speed and lateral reach, so where it lands depends only on
// where you ride and when you release (no aim assist). The item's centre makes
// contact ITEM_R above whatever surface it comes down on.
import * as THREE from 'three';
import { KERB_H, ROAD_HALF, Z_SCALE } from '../../world/layout.js';

export const GRAVITY = 22;
export const THROW_VY = 7.5;
export const THROW_Y0 = 1.4;
export const ITEM_R = 0.1; // the item's centre sits this far above a surface
export const LAND_Y = KERB_H + ITEM_R; // reach / lead are defined at kerb-level ground
// Solve THROW_Y0 + THROW_VY t - ½g t² = LAND_Y for the positive root.
export const FLIGHT_T = (THROW_VY + Math.sqrt(THROW_VY * THROW_VY + 2 * GRAVITY * (THROW_Y0 - LAND_Y))) / GRAVITY;
export const APEX_T = THROW_VY / GRAVITY;
export const MAX_T = 2.4; // safety: nothing flies longer than this

// The throw clip's release frame (anim_rider_*: frame 7 at 30 fps). The
// landing is committed at the key press; only the visible item waits.
export const RELEASE_T = 0.23;
// After release the visible item eases from the hand onto the committed path.
export const MERGE_T = 0.28;

// Elliptical distance in X units: zones are stretched along Z by Z_SCALE (the
// rider sweeps past a target Z_SCALE times faster in m/s, so this keeps the
// release window in seconds what the owner tuned).
export const zoneDist = (x, z, c) => Math.hypot(x - c.x, (z - c.z) / Z_SCALE);

/** Ground height (no porches) at a lateral position. */
export const groundY = (x) => (Math.abs(x) < ROAD_HALF ? 0 : KERB_H);

/** A committed trajectory: start S and velocity V (gravity is implicit). */
export class Trajectory {
  constructor() {
    this.s = new THREE.Vector3();
    this.v = new THREE.Vector3();
  }

  /** From the rider's position at the press, toward `side` (±1). */
  set(px, pz, side, reach, lead) {
    this.s.set(px, THROW_Y0, pz);
    this.v.set((side * reach) / FLIGHT_T, THROW_VY, -lead / FLIGHT_T);
    return this;
  }

  at(t, out) {
    return out.set(this.s.x + this.v.x * t, this.s.y + this.v.y * t - 0.5 * GRAVITY * t * t, this.s.z + this.v.z * t);
  }

  vel(t, out) {
    return out.set(this.v.x, this.v.y - GRAVITY * t, this.v.z);
  }
}

const _p = new THREE.Vector3();
const _q = new THREE.Vector3();

/**
 * The surface under (x, z): a porch deck if (x, z) is inside a lot's catch
 * zone, else the road / kerb-level ground. `decks` = [{ lot, c: porch Vector3 }].
 * Returns the height and the deck entry (or null).
 */
function surfaceAt(x, z, decks, radius, out) {
  out.y = groundY(x);
  out.deck = null;
  for (let i = 0; i < decks.length; i++) {
    const c = decks[i].c;
    if (c.y > out.y && zoneDist(x, z, c) < radius) {
      out.y = c.y;
      out.deck = decks[i];
    }
  }
  return out;
}

const _s0 = { y: 0, deck: null };
const _s1 = { y: 0, deck: null };

/**
 * Where a trajectory first touches a surface on the way down.
 * Fills `hit` = { t, point (Vector3, item centre), surfaceY, deck, riser }:
 *   deck  — the deck entry it came down on (null = road / ground)
 *   riser — it struck the front of a raised deck from below (a short throw at
 *           a tall stoop): it drops at the foot instead.
 */
export function solveLanding(traj, decks, radius, hit) {
  const dt = 1 / 120;
  let tPrev = APEX_T;
  traj.at(tPrev, _p);
  surfaceAt(_p.x, _p.z, decks, radius, _s0);
  for (let t = APEX_T + dt; t <= MAX_T; t += dt) {
    traj.at(t, _q);
    surfaceAt(_q.x, _q.z, decks, radius, _s1);
    const above = _q.y - ITEM_R - _s1.y;
    if (above <= 0) {
      // Entering a raised deck's zone while already below its top: the riser.
      const deckEdge = _s1.deck && _s1.deck !== _s0.deck && _p.y - ITEM_R < _s1.y;
      if (deckEdge) {
        hit.riser = true;
        hit.deck = _s1.deck;
        // Drop at the foot of the step, on the ground in front of it.
        hit.t = tPrev;
        hit.point.copy(_p);
        hit.surfaceY = groundY(_p.x);
        hit.point.y = hit.surfaceY + ITEM_R;
        return hit;
      }
      // Bisect between the last sample above and this one.
      let a = tPrev;
      let b = t;
      for (let k = 0; k < 7; k++) {
        const m = (a + b) * 0.5;
        traj.at(m, _q);
        surfaceAt(_q.x, _q.z, decks, radius, _s1);
        if (_q.y - ITEM_R - _s1.y > 0) a = m;
        else b = m;
      }
      traj.at(b, _q);
      surfaceAt(_q.x, _q.z, decks, radius, _s1);
      hit.t = b;
      hit.point.set(_q.x, _s1.y + ITEM_R, _q.z);
      hit.surfaceY = _s1.y;
      hit.deck = _s1.deck;
      hit.riser = false;
      return hit;
    }
    tPrev = t;
    _p.copy(_q);
    _s0.y = _s1.y;
    _s0.deck = _s1.deck;
  }
  // Never came down (cannot happen on a flat world): land where it is.
  hit.t = MAX_T;
  traj.at(MAX_T, hit.point);
  hit.surfaceY = groundY(hit.point.x);
  hit.deck = null;
  hit.riser = false;
  return hit;
}

export const newHit = () => ({ t: 0, point: new THREE.Vector3(), surfaceY: 0, deck: null, riser: false });
