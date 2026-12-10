// Collision shapes that match the models.
//
// Vehicles collide as oriented boxes (footprint from the catalogue `size`)
// against the rider as a capsule lying along the street: a segment
// ±RIDER_HALF_LEN on Z (the bike's wheelbase) with radius RIDER_R (handlebar /
// shoulder half-width). Small things keep the legacy sphere test
// (radius + HIT_PAD) in Hazards.js.
export const RIDER_R = 0.35;
export const RIDER_HALF_LEN = 0.55;
const SAMPLES = [-1, -0.5, 0, 0.5, 1];

/**
 * Signed gap (m) between the rider capsule centred on (px, pz) and a box of
 * half extents (hx, hz) centred on (cx, cz), turned `yaw` about +Y (three.js
 * rotation.y). < 0 means they overlap.
 */
export function boxGap(px, pz, cx, cz, yaw, hx, hz) {
  const cs = Math.cos(yaw);
  const sn = Math.sin(yaw);
  let best = Infinity;
  for (let i = 0; i < SAMPLES.length; i++) {
    const wx = px - cx;
    const wz = pz + SAMPLES[i] * RIDER_HALF_LEN - cz;
    // world -> box local (inverse of three's Y rotation)
    const lx = Math.abs(cs * wx - sn * wz);
    const lz = Math.abs(sn * wx + cs * wz);
    const ox = lx - hx;
    const oz = lz - hz;
    const d = ox > 0 || oz > 0 ? Math.hypot(Math.max(ox, 0), Math.max(oz, 0)) : Math.max(ox, oz);
    if (d < best) best = d;
  }
  return best - RIDER_R;
}

/** World-space half extent along X of a box (hx, hz) turned `yaw` (for lane planning). */
export function halfX(yaw, hx, hz) {
  return Math.abs(Math.cos(yaw)) * hx + Math.abs(Math.sin(yaw)) * hz;
}

/** World-space half extent along Z of a box (hx, hz) turned `yaw`. */
export function halfZ(yaw, hx, hz) {
  return Math.abs(Math.sin(yaw)) * hx + Math.abs(Math.cos(yaw)) * hz;
}

/** Box half extents (x, z) for a model from the catalogue, or null. */
export function footprint(assets, model, pad = 0) {
  const size = assets?.info?.(model)?.size;
  if (!size) return null;
  return { hx: size[0] / 2 + pad, hz: size[2] / 2 + pad };
}
