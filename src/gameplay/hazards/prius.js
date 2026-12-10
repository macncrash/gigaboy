// Smug Prius reversing out of a driveway, backing its tail into your lane.
//
// Collider: the oriented box of the model (was a 0.95 m circle). The parked
// and stopped positions are chosen so the edge of the danger zone moves
// exactly as before: it starts reversing at the same distance, at the same
// 2.2 m/s, and stops with its danger edge at the same x (0.35 m past the
// centre line) — see the R5 report for the numbers.
import { Z_SCALE } from '../../world/layout.js';
import { RIDER_R } from './lib/collide.js';
import { fxOf, riderSpeed, smooth, telegraph } from './lib/ctx.js';
import { rigVehicle } from './lib/vehicle.js';

const TRIGGER = 15 * Z_SCALE; // starts backing when the rider is this close (unchanged)
const BACK_SPEED = 2.2; // m/s (unchanged)
const OLD_EDGE_PARK = 5.2 - 0.95 - 0.7; // old circle's inner edge while parked (3.55)
const OLD_EDGE_STOP = 1.3 - 0.95 - 0.7; // ... and once it stopped (-0.35)
const PRE_LIGHT = 0.8; // s of reversing lights before it moves

export default {
  id: 'prius',
  label: 'PRIUS!',
  model: 'veh_prius',
  radius: 0.95, // legacy circle (the autopilot's estimate); collision is the box
  collide: 'box',
  order: 50,
  visibleAhead: 120,
  damage: { stars: 1.0, cost: 18 },
  spawn(ctx, at) {
    const { side } = at;
    const mesh = ctx.assets.instance(this.model);
    const size = ctx.assets.info?.(this.model)?.size ?? [1.55, 1.4, 4.07];
    const reach = size[2] / 2 + RIDER_R; // box half-length (it lies across the road) + rider
    const park = OLD_EDGE_PARK + reach;
    const stop = OLD_EDGE_STOP + reach;
    mesh.position.set(side * park, 0, at.z);
    mesh.rotation.y = side * (Math.PI / 2); // nose toward the house, tail toward the road
    ctx.root.add(mesh);
    const rig = rigVehicle(mesh, fxOf(ctx));
    let backing = false;
    let warned = false;
    let stopped = false;
    // Parked on the driveway apron: up on the kerb until it rolls off it.
    const settle = () => {
      mesh.position.y = 0.14 * smooth(park - 1.4, park - 0.1, Math.abs(mesh.position.x));
    };
    settle();
    return {
      mesh,
      rig, // Hazards drives the lights once it has crashed
      radius: this.radius,
      dormant(dt) {
        rig.update(dt, { lights: 0 });
      },
      update(dt, c) {
        const dz = mesh.position.z - c.rider.position.z;
        const v = riderSpeed(c);
        if (!warned && dz > -(TRIGGER + v * PRE_LIGHT)) {
          warned = true;
          telegraph(c, 'prius', mesh.position, side, (-dz - TRIGGER) / v + 0.3);
        }
        if (dz > -TRIGGER) backing = true;
        if (backing && !stopped) {
          const x = Math.abs(mesh.position.x) - BACK_SPEED * dt; // reverse into the street, then sit
          if (x <= stop) stopped = true;
          mesh.position.x = side * Math.max(stop, x);
          settle();
        }
        rig.update(dt, { lights: 0.4, reverse: warned && !stopped, brake: stopped ? 1 : 0 });
      },
    };
  },
};
