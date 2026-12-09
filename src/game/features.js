// Feature flags. Every later-wave feature ships dark behind one of these and
// defaults to off until it's reviewed. Debug/harness builds may flip them at
// runtime (window.__game.features).
export const features = {
  particles: true, // particle juice (engine/Particles via fx/FxDirector) — on since wave 1 (R6)
  chaseDefault: false, // default camera = chase instead of iso
};
