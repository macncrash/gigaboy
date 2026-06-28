// Upgrade tree (PRD monetization): spend "Tips" soft currency to improve the
// vehicle's battery (boost), thermal bags (ammo), and throwing arm (range).
export const UPGRADES = [
  {
    id: 'bags',
    name: 'Thermal Bags',
    icon: '🎒',
    desc: 'Carry more deliveries before a restock.',
    effect: '+2 🍔 capacity / level',
    baseCost: 25,
    growth: 1.55,
    max: 5,
  },
  {
    id: 'arm',
    name: 'Throwing Arm',
    icon: '💪',
    desc: 'Wider landing zone — easier to nail the mat.',
    effect: '+ bigger catch radius / level',
    baseCost: 30,
    growth: 1.55,
    max: 5,
  },
  {
    id: 'battery',
    name: 'Battery',
    icon: '🔋',
    desc: 'Boost longer before it drains.',
    effect: '-12% boost drain / level',
    baseCost: 28,
    growth: 1.55,
    max: 5,
  },
];

// Cost of the *next* level given the current owned level.
export function upgradeCost(u, level) {
  return Math.round(u.baseCost * Math.pow(u.growth, level));
}

// Fold owned upgrade levels into the bonuses the Game/World read at shift start.
export function upgradeBonuses(levels = {}) {
  return {
    ammoBonus: (levels.bags || 0) * 2,
    // The arm widens the landing catch radius (forgiveness) rather than throw
    // distance — throwing farther actually made aiming harder.
    catchBonus: (levels.arm || 0) * 0.32,
    drainMult: Math.pow(0.88, levels.battery || 0),
  };
}
