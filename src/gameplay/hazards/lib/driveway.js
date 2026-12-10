// Where the street actually put its driveways, read at spawn time (the street
// package varies setbacks and driveways, so nothing here assumes an offset).
//
// drivewayNear(ctx, z, side, { maxDz, clearTo }) -> { z, x, clear } | null
//   z      world z of the driveway's centre line
//   x      world x where the driveway meets the road (side · kerb)
//   clear  |x| up to which the driveway is free (lot line + setback + the gap
//          the street leaves before a parked car); Infinity if unknown
//
// Sources, in order: `lot.driveway` (the contract the street may publish:
// { x, z, clear? } in world space) and, failing that, the scenery's own
// building layouts (feature-detected; any surprise -> null, and the caller
// keeps its old placement).
import { KERB_H, LOT_LINE, ROAD_HALF, SEGMENT } from '../../../world/layout.js';

const CAR_GAP = 1.2; // the street parks a driveway car at least this far behind the setback

export function drivewayNear(ctx, z, side, { maxDz = 9, clearTo = 0, _all = null } = {}) {
  const street = ctx.street;
  const cands = [];
  for (const lot of street?.lots ?? []) {
    const d = lot?.driveway;
    if (lot.side !== side || !d || !Number.isFinite(d.z) || Math.abs(d.z - z) > maxDz + SEGMENT) continue;
    cands.push({ z: d.z, x: side * ROAD_HALF, clear: Number.isFinite(d.clear) ? d.clear : Infinity });
  }
  if (!cands.length) {
    try {
      const plan = street?.plan;
      const sc = street?.scenery;
      if (plan?.row && sc?.layout && sc?.anchorIn) {
        const i0 = typeof plan.indexAt === 'function' ? plan.indexAt(z) : Math.round((plan.row(0).z - z) / SEGMENT);
        const span = Math.ceil(maxDz / SEGMENT) + 1;
        for (let i = Math.max(0, i0 - span); i <= i0 + span; i++) {
          const L = sc.layout(plan, i, side);
          if (!L) continue;
          const set = typeof L.setOf === 'function' && L.setOf(i) === 1 ? 'driveway_2' : 'driveway';
          const a = sc.anchorIn(L, i, set);
          if (!a || !Number.isFinite(a.x)) continue;
          const setback = Number.isFinite(L.setback) ? L.setback : 0;
          cands.push({ z: plan.row(i).z + side * a.x, x: side * ROAD_HALF, clear: LOT_LINE + setback + CAR_GAP - 0.1 });
        }
      }
    } catch {
      return null;
    }
  }
  let best = null;
  for (const c of scored(cands, z, maxDz, clearTo)) {
    _all?.push(c);
    if (!best || c.score < best.score) best = c;
  }
  return best;
}

/** Every driveway within maxDz of z on `side`, each with a `score` (lower = better). */
export function drivewaysNear(ctx, z, side, opts = {}) {
  const all = [];
  const one = drivewayNear(ctx, z, side, { ...opts, _all: all });
  return one ? all : [];
}

function scored(cands, z, maxDz, clearTo) {
  const out = [];
  for (const c of cands) {
    const dz = Math.abs(c.z - z);
    if (dz > maxDz) continue;
    // A driveway long enough comes first; then the nearest.
    out.push({ ...c, score: dz + (c.clear >= clearTo ? 0 : 100) });
  }
  return out;
}

/** Surface height at lateral position x: road 0, a kerb-cut ramp, then driveway concrete. */
export function driveSurfaceY(x) {
  const a = Math.abs(x);
  const top = KERB_H + 0.035;
  if (a <= ROAD_HALF - 0.1) return 0;
  if (a >= ROAD_HALF + 0.4) return top;
  return (top * (a - (ROAD_HALF - 0.1))) / 0.5;
}
