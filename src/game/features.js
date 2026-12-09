// Feature flags. Every later-wave feature ships dark behind one of these and
// defaults to off until it's reviewed. Debug/harness builds may flip them at
// runtime (window.__game.features).
export const features = {
  particles: true, // particle juice (engine/Particles via fx/FxDirector)
  chaseDefault: true, // default camera = chase instead of iso (portrait phones always chase)
};
