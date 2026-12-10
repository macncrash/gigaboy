// Open ground beside the sidewalk, read from the street plan's parcels
// (feature-detected: any surprise -> null and the caller falls back).
//
// yardAt(street, side, z)                -> { x0, x1, open, kind } | null   (|x| range of free lawn)
// yardNear(street, side, z, maxDz, need) -> { z, x0, x1, open, kind } | null  the nearest one within maxDz
//                                           with at least `need` m of depth
import { LOT_LINE } from '../layout.js';

export function yardAt(street, side, z) {
  try {
    const plan = street?.plan;
    if (!plan?.parcelsIn) return null;
    for (const p of plan.parcelsIn(side, z + 1, z - 1)) {
      if (!(p.z0 > z + 1.5 && p.z1 < z - 1.5)) continue;
      if (p.kind === 'park' || p.kind === 'empty' || p.kind === 'yard') return { x0: LOT_LINE + 0.6, x1: LOT_LINE + 5, open: true, kind: p.kind };
      if (p.kind === 'building' && Number.isFinite(p.setback) && p.setback >= 2.4) return { x0: LOT_LINE + 0.5, x1: LOT_LINE + p.setback - 0.7, open: false, kind: 'front' };
      return null;
    }
  } catch {
    /* plan changed shape */
  }
  return null;
}

export function yardNear(street, side, z, maxDz = 10, need = 1) {
  for (let d = 0; d <= maxDz; d += 1.5) {
    for (const s of d ? [-1, 1] : [1]) {
      const zz = z + s * d;
      const y = yardAt(street, side, zz);
      if (y && y.x1 - y.x0 >= need) return { z: zz, ...y };
    }
  }
  return null;
}
