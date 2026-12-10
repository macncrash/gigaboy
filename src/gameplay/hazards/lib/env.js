// Shared, per-frame facts the hazard/pickup/train presentation reads.
// Hazards.update() refreshes `emit` from the atmosphere (ctx.world) once per
// frame, before Pickups and Trains run, so all three agree on how strongly
// head/tail lights, beacons and lamps should glow without each needing a
// reference to the Atmosphere.
export const env = {
  /** 0..1 — how much lamps glow (atmosphere.emit: 0 at noon, 1 at night). */
  emit: 0,
};

/** Read the atmosphere's emit level if the world exposes it (feature-detected). */
export function refreshEnv(world) {
  const e = world?.atmosphere?.emit;
  env.emit = Number.isFinite(e) ? e : 0;
}
