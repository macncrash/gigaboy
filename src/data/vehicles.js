// Vehicle / driver definitions. Stats are 1-5 scale per the PRD.
// speed  -> forward velocity & steering responsiveness
// ammo   -> deliveries carried before a reload
// power  -> throw distance / arc strength
export const VEHICLES = [
  {
    id: 'ebike',
    driver: 'The Hustler',
    vehicle: 'Standard E-Bike',
    blurb: 'Balanced speed and throw distance.',
    speed: 3,
    ammo: 5,
    power: 3,
    color: 0x39ff14,
  },
  {
    id: 'euni',
    driver: 'The Zoomer',
    vehicle: 'Electric Unicycle',
    blurb: 'High speed, low durability.',
    speed: 5,
    ammo: 3,
    power: 2,
    color: 0x00e5ff,
  },
  {
    id: 'moped',
    driver: 'The Multi-Apper',
    vehicle: 'Thermal-Bag Moped',
    blurb: 'Carries more, but moves slower.',
    speed: 2,
    ammo: 8,
    power: 4,
    color: 0xff3df0,
  },
];

export function getVehicle(id) {
  return VEHICLES.find((v) => v.id === id) ?? VEHICLES[0];
}
