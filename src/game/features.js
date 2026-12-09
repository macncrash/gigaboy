// Feature flags. Every later-wave feature ships dark behind one of these and
// defaults to off until it's reviewed. Debug/harness builds may flip them at
// runtime (window.__game.features).
export const features = {
  particles: false, // dust puffs on hazard hits (engine/Particles)
  chaseDefault: true, // default camera = chase instead of iso (R3: on; portrait phones always chase)
};
