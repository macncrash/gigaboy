// In-run, temporary power-ups picked up off the road (distinct from the 🍔
// restock crates, which only refill ammo). Each has a duration in seconds; the
// effects are applied in Game while the timer is active.
export const POWERUPS = {
  energy: {
    id: 'energy',
    name: 'Energy Drink',
    icon: '🥤',
    color: 0xeaf6ff, // white-monster white/cyan
    duration: 7,
    blurb: 'Full energy + unlimited boost',
  },
  star: {
    id: 'star',
    name: 'Star Power',
    icon: '⭐',
    color: 0xffd23f,
    duration: 5,
    blurb: 'Invincible — plow through anything',
  },
  cash: {
    id: 'cash',
    name: 'Double Tips',
    icon: '💸',
    color: 0x39ff14,
    duration: 9,
    blurb: '2× payouts',
  },
  shield: {
    id: 'shield',
    name: 'Shield',
    icon: '🛡️',
    color: 0x6ad1ff,
    duration: 14, // lasts until it blocks one hit, or this many seconds
    blurb: 'Blocks the next hit',
  },
  magnet: {
    id: 'magnet',
    name: 'Magnet',
    icon: '🧲',
    color: 0xb15bff,
    duration: 8,
    blurb: 'Reels in nearby 🍔 crates',
  },
};

export const POWERUP_IDS = Object.keys(POWERUPS);
