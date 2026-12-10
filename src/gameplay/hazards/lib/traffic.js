// Traffic sense for road vehicles: look down the lane for another hazard or a
// closed railway crossing, steer around what can be passed, brake for what
// cannot. Used by moving vehicles in both their approach (dormant) and active
// phases; it only changes their path when something is actually in the way.
import { clamp, damp } from '../../../core/math.js';
import { halfX, halfZ } from './collide.js';

const ROAD_EDGE = 3.0; // vehicle centre stays within ±3.0 (road half 4.0, car half ~0.9)
const SIDE_RATE = 2.2; // m/s lateral, when swerving around something
const DECEL = 7; // m/s² comfortable stop

/** Footprint of a hazard item in world X/Z half extents. */
export function itemHalf(it) {
  if (it.box) {
    const yaw = it.mesh.rotation.y;
    return { hx: halfX(yaw, it.box.hx, it.box.hz), hz: halfZ(yaw, it.box.hx, it.box.hz) };
  }
  const r = it.solidR ?? it.radius ?? 0.5;
  return { hx: r, hz: r };
}

/**
 * The nearest solid hazard ahead of (x, zFront) along `dir` (+1 = toward +Z)
 * within `look` metres whose footprint overlaps a lane of half width `hw`.
 * -> { ahead, x, hx, it } | null
 */
export function blockerAhead(hazards, self, x, zFront, hw, dir, look) {
  let best = null;
  const list = hazards?.live ?? [];
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (it.mesh === self || it.def.solid === false || (it.hit && !it.contact)) continue; // a crashed car still blocks
    const p = it.mesh.position;
    if (p.y > 1.2) continue; // airborne (drone)
    const h = itemHalf(it);
    const ahead = (p.z - zFront) * dir - h.hz;
    if (ahead < -1.0 || ahead > look) continue;
    if (Math.abs(p.x - x) - h.hx - hw > 0.2) continue;
    if (!best || ahead < best.ahead) best = { ahead, x: p.x, hx: h.hx, it };
  }
  return best;
}

/**
 * A driver: lateral avoidance offset + a speed factor 0..1.
 * update(dt, { hazards, trains, self, laneX, z, dir, hw, hl, vNom, look, canBrake, swerve }) -> this
 *
 * `swerve` (only while the vehicle is far off and harmless, i.e. dormant):
 * pull out round something parked in its lane. Otherwise it never swerves
 * into the other lane (where the rider is) — it finishes a pass it already
 * started, and brakes for anything new in its way or a closed crossing.
 */
export function makeDriver() {
  return {
    offset: 0,
    k: 1,
    update(dt, { hazards, trains, self, laneX, z, dir, hw, hl, vNom, look = 16, canBrake = true, swerve = false }) {
      const zFront = z + dir * hl;
      let targetOffset = 0;
      let stopAt = Infinity;
      const here = laneX + this.offset;
      const inLane = blockerAhead(hazards, self, laneX, zFront, hw, dir, look);
      if (inLane) {
        if (swerve || Math.abs(this.offset) > 0.05) {
          // Pass on whichever side needs the smaller move and stays on the road.
          const need = inLane.hx + hw + 0.45;
          const a = inLane.x - need;
          const b = inLane.x + need;
          const okA = Math.abs(a) <= ROAD_EDGE;
          const okB = Math.abs(b) <= ROAD_EDGE;
          if (okA || okB) targetOffset = (okA && (!okB || Math.abs(a - here) <= Math.abs(b - here)) ? a : b) - laneX;
          else stopAt = inLane.ahead - 1.2;
          if (!swerve) targetOffset = Math.abs(targetOffset) > Math.abs(this.offset) ? this.offset : targetOffset;
        } else stopAt = inLane.ahead - 1.2;
      }
      if (Math.abs(this.offset) > 0.05) {
        const atHere = blockerAhead(hazards, self, here, zFront, hw, dir, look);
        if (atHere && atHere !== inLane && !swerve) stopAt = Math.min(stopAt, atHere.ahead - 1.2);
      }
      // Closed level crossing ahead: stop short of the stop line.
      const rail = trains?.closedAhead?.(zFront, dir, look + 10);
      if (rail != null) stopAt = Math.min(stopAt, rail);
      const step = SIDE_RATE * dt;
      this.offset += clamp(targetOffset - this.offset, -step, step);
      let kT = 1;
      if (canBrake && stopAt < Infinity) kT = clamp(Math.sqrt(2 * DECEL * Math.max(0, stopAt)) / Math.max(vNom, 0.1), 0, 1);
      this.k = kT < this.k ? kT : damp(this.k, kT, 1.5, dt);
      return this;
    },
  };
}
