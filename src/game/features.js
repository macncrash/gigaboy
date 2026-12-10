// Feature flags. Every later-wave feature ships dark behind one of these and
// defaults to off until it's reviewed. Debug/harness builds may flip them at
// runtime (window.__game.features).
export const features = {
  particles: true, // particle juice (engine/Particles via fx/FxDirector)
  chaseDefault: true, // default camera = chase instead of iso (portrait phones always chase)
  customersOnly: false, // two-sided streets: only some houses are orders (awaiting the owner's call)
  crashJuice: true, // B4: tumbling wipe-outs, crash cameras, staggers, near-miss flinch, landing weight
  breakables: true, // B4: windows stay smashed for the shift (gameplay/Breakables.js)
  gazette: true, // B5: the live 3D attract street behind the title / menus (game/Attract.js); off = menus over a plain page
  rain: true, // B3: rain on overcast_rain (streaks, splashes, wet road, lightning)
  nightLights: true, // B3: light pools under streetlights/porch lights, lit windows, dead/flickering lamps
  backdropVariety: true, // B3: a different skyline per mood, with parallax and passing landmarks
  neighbourhood: true, // B2: residents, passers-by, customers at the door, birds, sprinklers (world/ambient)
  neighbourhoodHazards: true, // B2: the chasing dog and the kid's ball join the rosters of the levels they suit
};
