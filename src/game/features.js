// Feature flags. Every later-wave feature ships dark behind one of these and
// defaults to off until it's reviewed. Debug/harness builds may flip them at
// runtime (window.__game.features).
export const features = {
  particles: true, // particle juice (engine/Particles via fx/FxDirector)
  chaseDefault: true, // default camera = chase instead of iso (portrait phones always chase)
  customersOnly: true, // two-sided streets: only marked customers are orders (S1a: on by default, owner's call)
  crashJuice: true, // B4: tumbling wipe-outs, crash cameras, staggers, near-miss flinch, landing weight
  breakables: true, // B4: windows stay smashed for the shift (gameplay/Breakables.js)
};
