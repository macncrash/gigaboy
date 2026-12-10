// Feature flags. Every later-wave feature ships dark behind one of these and
// defaults to off until it's reviewed. Debug/harness builds may flip them at
// runtime (window.__game.features).
export const features = {
  particles: true, // particle juice (engine/Particles via fx/FxDirector)
  chaseDefault: true, // default camera = chase instead of iso (portrait phones always chase)
  customersOnly: false, // two-sided streets: only some houses are orders (awaiting the owner's call)
  rain: true, // B3: rain on overcast_rain (streaks, splashes, wet road, lightning)
  nightLights: true, // B3: light pools under streetlights/porch lights, lit windows, dead/flickering lamps
  backdropVariety: true, // B3: a different skyline per mood, with parallax and passing landmarks
};
