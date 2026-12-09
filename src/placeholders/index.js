// Registers today's procedural builders as placeholder assets under their
// canonical names. Import once at startup (main.js) before any instance().
import { assets } from '../assets/AssetLibrary.js';
import rider from './rider.js';
import house from './house.js';
import props from './props.js';
import vehicles from './vehicles.js';
import rail from './rail.js';
import bots from './bots.js';
import pickups from './pickups.js';

for (const group of [rider, house, props, vehicles, rail, bots, pickups]) {
  for (const [name, factory] of Object.entries(group)) assets.definePlaceholder(name, factory);
}
