// Campaign level table. Difficulty ramps via speedScale, delivery target,
// hazard roster, one- vs two-sided streets, and the shift time limit.
//   speedScale  1.0 = base ride speed (Level 1 eases you in at 0.5)
//   deliverSide 1 = one-sided (Paperboy-style); null = both sides
//   timeLimit   seconds to hit the target or the shift fails
//   preset      time-of-day mood (src/render/presets.js)
export const LEVELS = [
  {
    name: 'Level 1 — Sleepy Cul-de-Sac',
    preset: 'golden_morning',
    item: 'Boba Teas',
    target: 12,
    speedScale: 0.5,
    deliverSide: 1,
    timeLimit: 110,
    hazards: ['roomba', 'servebot', 'pothole', 'bump', 'prius', 'amazon'],
  },
  {
    name: 'Level 2 — Rush Hour Heights',
    preset: 'noon',
    item: 'Burrito Bowls',
    target: 18,
    speedScale: 0.8,
    deliverSide: 1,
    timeLimit: 110,
    hazards: ['roomba', 'servebot', 'pothole', 'bump', 'prius', 'sedan', 'amazon', 'minivan', 'drone'],
  },
  {
    name: 'Level 3 — Both-Sides Boulevard',
    preset: 'sunset',
    item: 'Pizza Boxes',
    target: 24,
    speedScale: 1.0,
    deliverSide: null,
    timeLimit: 105,
    hazards: ['roomba', 'servebot', 'pothole', 'bump', 'prius', 'sedan', 'amazon', 'minivan', 'drone', 'cybertruck'],
  },
  {
    name: 'Level 4 — Karen Country Club',
    preset: 'overcast_rain',
    item: 'Kombucha Cases',
    target: 30,
    speedScale: 1.2,
    deliverSide: null,
    timeLimit: 100,
    trains: true,
    hazards: ['roomba', 'servebot', 'pothole', 'bump', 'prius', 'sedan', 'amazon', 'minivan', 'drone', 'cybertruck', 'karen'],
  },
  {
    name: 'Level 5 — Gauntlet Gardens',
    preset: 'night',
    item: 'Everything Orders',
    target: 38,
    speedScale: 1.4,
    deliverSide: null,
    timeLimit: 95,
    trains: true,
    hazards: ['roomba', 'servebot', 'pothole', 'bump', 'prius', 'sedan', 'amazon', 'minivan', 'drone', 'cybertruck', 'karen', 'ring'],
  },
  {
    name: 'Level 6 — Bizarro Boulevard',
    preset: 'bizarro_dusk',
    item: 'Mirror-World Meals',
    target: 30,
    speedScale: 1.1,
    deliverSide: null,
    timeLimit: 100,
    invertSteer: true, // controls are mirrored — left is right!
    hazards: ['roomba', 'servebot', 'pothole', 'bump', 'prius', 'sedan', 'amazon', 'minivan', 'drone', 'karen'],
  },
];
