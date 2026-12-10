// Where people may be: stretches of sidewalk / front edge that keep clear of
// every fair throw. Nothing ambient stands in an open order's throw corridor
// (between the kerb and its porch target, a little either side of it, or on
// its mailbox), at a cross street or at a rail crossing. Read only through
// the street's public objects (lot.porch / porchCenter / porchHalf / mailbox,
// plan.crossings / plan.rails), every one feature-detected.
import { SEGMENT } from '../layout.js';

// A throw is released before the porch and flies forward (toward -z): its
// path crosses the sidewalk on the rider's side of the porch, and the chase
// camera looks past that side too, so the corridor reaches further toward +z.
const PORCH_BEFORE = 3.6; // m on the rider's side (+z) of an open porch target
const PORCH_AFTER = 2.0; // m beyond it (-z)
const MAILBOX_PAD = 1.1;
const CROSS_PAD = 7.5; // the corner: sidewalk turns, people would step into the road
const RAIL_PAD = 8;

export class Sidewalk {
  constructor(street) {
    this.street = street;
    this._cache = { '-1': [], 1: [] };
    this._stamp = -1;
  }

  /** Invalidate (call once a frame or whenever lots change). */
  touch(frame) {
    this._stamp = frame;
    this._built = -1;
  }

  // Blocked intervals [lo, hi] (lo < hi) on each side, near the window.
  _build(riderZ) {
    if (this._built === this._stamp) return;
    this._built = this._stamp;
    const B = this._cache;
    B[-1].length = 0;
    B[1].length = 0;
    const lots = this.street?.lots ?? [];
    for (const lot of lots) {
      if (!lot?.deliverable || !lot.porch || lot.used || lot.missed) continue;
      if (lot.porch.z > riderZ + 3) continue; // already passed: no longer a throw
      const s = lot.side ?? Math.sign(lot.porch.x);
      const deck = (lot.porchHalf?.z ?? 0) + 0.6;
      const cz = lot.porchCenter?.z ?? lot.porch.z;
      B[s]?.push([Math.min(lot.porch.z - PORCH_AFTER, cz - deck), Math.max(lot.porch.z + PORCH_BEFORE, cz + deck)]);
      if (lot.mailbox) B[s]?.push([lot.mailbox.z - MAILBOX_PAD, lot.mailbox.z + MAILBOX_PAD]);
    }
    const plan = this.street?.plan;
    const near = riderZ + 40;
    const far = riderZ - 200;
    try {
      for (const c of plan?.crossings?.(near, far) ?? []) for (const s of c.sides ?? [-1, 1]) B[s]?.push([c.z - CROSS_PAD, c.z + CROSS_PAD]);
      for (const r of plan?.rails?.(near, far) ?? []) for (const s of [-1, 1]) B[s].push([r.z - RAIL_PAD, r.z + RAIL_PAD]);
    } catch {
      /* the plan changed shape: porches alone still keep throws clear */
    }
    for (const s of [-1, 1]) B[s].sort((a, b) => a[0] - b[0]);
  }

  /** Is z free on `side` (with `pad` m to spare)? */
  free(side, z, riderZ, pad = 0) {
    this._build(riderZ);
    for (const [lo, hi] of this._cache[side]) if (z > lo - pad && z < hi + pad) return false;
    return true;
  }

  /** The middle of the nearest free stretch at least `need` m long within ±reach of z, or null. */
  nearest(side, z, riderZ, need = 2, reach = 7) {
    for (let d = 0; d <= reach; d += 0.75) {
      for (const s of d ? [1, -1] : [1]) {
        const zz = z + s * d;
        const sp = this.span(side, zz, riderZ, need * 2);
        if (sp && sp[1] - sp[0] >= need) return Math.max(sp[0] + need / 2, Math.min(sp[1] - need / 2, zz));
      }
    }
    return null;
  }

  /** The free stretch [lo, hi] around z on `side` (limited to ±maxHalf), or null. */
  span(side, z, riderZ, maxHalf = SEGMENT * 2) {
    this._build(riderZ);
    let lo = z - maxHalf;
    let hi = z + maxHalf;
    for (const [a, b] of this._cache[side]) {
      if (z > a && z < b) return null;
      if (b <= z && b > lo) lo = b;
      if (a >= z && a < hi) hi = a;
    }
    return [lo, hi];
  }
}
