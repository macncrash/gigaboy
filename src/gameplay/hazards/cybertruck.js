// Parked nose-out in a driveway; its indicator starts blinking, then it pulls
// out and barrels the WRONG WAY down the street straight at you. You don't
// survive a Cybertruck.
//
// Collider: the oriented box of the model (was a 1.2 m circle). It now parks
// far enough back that its nose and the rider's pad cannot meet while parked,
// and starts pulling out a fraction earlier so that from x = 5.2 on its
// lateral path, its turn and the moment it starts driving are exactly the old
// ones (x(t) = 1.8 + 3.4·e^(−3t) from the old trigger).
import { Z_SCALE } from '../../world/layout.js';
import { RIDER_R } from './lib/collide.js';
import { fxOf, riderSpeed, smooth, telegraph } from './lib/ctx.js';
import { makeDriver } from './lib/traffic.js';
import { rigVehicle } from './lib/vehicle.js';

const TRIGGER = 18 * Z_SCALE; // pulls out when the rider is this close (unchanged)
const LANE = 1.8;
const OLD_PARK = 5.2;
const BLINK = 1.3; // s of indicator before it moves
const ACCEL = 7 * Z_SCALE; // unchanged
const VMAX = 9 * Z_SCALE; // unchanged

export default {
  id: 'cybertruck',
  label: 'CYBERTRUCK!',
  model: 'veh_cyber',
  radius: 1.2, // legacy circle (the autopilot's estimate); collision is the box
  collide: 'box',
  order: 90,
  visibleAhead: 135,
  damage: { fatal: true, cost: 50, label: 'TOTALED BY CYBERTRUCK' },
  spawn(ctx, at) {
    const { side } = at;
    const mesh = ctx.assets.instance(this.model);
    const size = ctx.assets.info?.(this.model)?.size ?? [1.9, 1.7, 5.08];
    const hw = size[0] / 2;
    const hl = size[2] / 2;
    // Parked so its nose (+ the rider's pad) stays outside the ride lane (±3.2).
    const park = Math.max(OLD_PARK, 3.25 + RIDER_R + hl);
    // The old pull-out closed (1 − 3·dt) of the gap per frame; at 60 fps that is
    // e^(−3.077 t): this is how much earlier it must start from `park`.
    const lead = Math.log((park - LANE) / (OLD_PARK - LANE)) / 3.077; // s earlier than the old trigger
    mesh.position.set(side * park, 0, at.z);
    mesh.rotation.y = -side * (Math.PI / 2); // parked, nose toward the street
    ctx.root.add(mesh);
    const fx = fxOf(ctx);
    const rig = rigVehicle(mesh, fx);
    const driver = makeDriver();
    const q = { hazards: fx.hazards, trains: fx.trains, self: mesh, laneX: 0, z: 0, dir: 1, hw, hl, vNom: VMAX, canBrake: true };
    let state = 'parked';
    let vz = 0;
    let blinking = false;
    let lane = null;
    // Up on the driveway apron while parked; down on the road once pulled out.
    const settle = () => {
      mesh.position.y = 0.14 * smooth(park - 1.6, park - 0.2, Math.abs(mesh.position.x));
    };
    settle();
    const indicate = side > 0 ? 'L' : 'R'; // turning toward oncoming (+Z) from a nose-out park
    return {
      mesh,
      radius: this.radius,
      dormant(dt) {
        rig.update(dt, { lights: 0.3 });
      },
      update(dt, c) {
        const dz = mesh.position.z - c.rider.position.z; // <0 = ahead
        const v = riderSpeed(c);
        if (state === 'parked') {
          if (!blinking && dz > -(TRIGGER + v * (lead + BLINK))) {
            blinking = true;
            telegraph(c, 'cybertruck', mesh.position, side, lead + BLINK);
          }
          if (dz > -(TRIGGER + v * lead)) state = 'pulling';
        }
        if (state === 'pulling') {
          // Same approach to the lane as before (lerp 3·dt per frame); the
          // heading follows the old 4·dt turn as a function of x.
          const x = Math.abs(mesh.position.x);
          const nx = LANE + (x - LANE) * Math.max(0, 1 - 3 * dt);
          mesh.position.x = side * nx;
          const f = Math.min(1, Math.pow(Math.max(0, nx - LANE) / (OLD_PARK - LANE), 4 / 3));
          mesh.rotation.y = -side * (Math.PI / 2) * f;
          settle();
          if (Math.abs(nx - LANE) < 0.25) {
            state = 'driving';
            lane = mesh.position.x;
          }
        } else if (state === 'driving') {
          q.laneX = lane;
          q.z = mesh.position.z;
          driver.update(dt, q);
          vz = Math.min(vz + ACCEL * dt, VMAX) * Math.min(1, driver.k + 0.001); // accelerate toward the player (+z)
          mesh.position.z += vz * dt;
          mesh.position.x = lane + driver.offset;
          mesh.rotation.y = 0;
          blinking = false;
        }
        rig.update(dt, { lights: state === 'parked' ? 0.3 : 1, indicate: blinking ? indicate : null, brake: driver.k < 0.9 ? 1 : 0 });
      },
    };
  },
};
