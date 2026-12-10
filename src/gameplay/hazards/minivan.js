// Soccer mom coming home — oncoming traffic keeping to a road lane. Visible
// from far down the street; from the moment it used to appear it drives at
// you at its tuned speed. Swerves round anything parked in its lane, stops
// for a closed level crossing. Knocks you down.
import { Z_SCALE } from '../../world/layout.js';
import { ACT, approachVisible, baseSpeed, fxOf, riderSpeed, telegraph } from './lib/ctx.js';
import { makeDriver } from './lib/traffic.js';
import { rigVehicle } from './lib/vehicle.js';

const LANE = 1.8;
const START = 6 * Z_SCALE; // activation pose: this far beyond the spawn point (unchanged)
const VZ = 4.5 * Z_SCALE; // m/s toward the player (unchanged)

export default {
  id: 'minivan',
  label: 'MINIVAN!',
  model: 'veh_minivan',
  radius: 1.0, // legacy circle (the autopilot's estimate); collision is the box
  collide: 'box',
  order: 80,
  visibleAhead: (ctx) => approachVisible(ctx, ACT, START, VZ),
  damage: { knockdown: true, stars: 1.0, cost: 25, label: 'WIPED OUT — MINIVAN' },
  spawn(ctx, at) {
    const mesh = ctx.assets.instance(this.model);
    const zAct = at.z - START;
    mesh.position.set(at.side * LANE, 0, zAct); // faces +z (toward the player)
    ctx.root.add(mesh);
    const fx = fxOf(ctx);
    const rig = rigVehicle(mesh, fx);
    const size = ctx.assets.info?.(this.model)?.size ?? [1.75, 1.75, 4.67];
    const hw = size[0] / 2;
    const hl = size[2] / 2;
    const driver = makeDriver();
    const q = { hazards: fx.hazards, trains: fx.trains, self: mesh, laneX: 0, z: 0, dir: 1, hw, hl, vNom: VZ, canBrake: false };
    let lane = null;
    let prevX = mesh.position.x;
    const steerTo = (dt, x) => {
      const vx = (x - prevX) / Math.max(dt, 1e-3);
      prevX = x;
      mesh.position.x = x;
      mesh.rotation.y = Math.atan2(vx, VZ) * 0.9;
    };
    return {
      mesh,
      rig, // Hazards drives the lights once it has crashed
      radius: this.radius,
      // Approaching out of the distance so it is exactly at its activation
      // pose when the rider reaches the old spawn line.
      dormant(dt, c, rem) {
        mesh.position.z = zAct - (rem / baseSpeed(c)) * VZ;
        q.laneX = at.side * LANE;
        q.z = mesh.position.z;
        q.canBrake = false;
        q.swerve = true;
        driver.update(dt, q);
        steerTo(dt, at.side * LANE + driver.offset);
        rig.update(dt, { lights: 1 });
      },
      activate(c) {
        mesh.position.z = zAct;
        telegraph(c, 'minivan', mesh.position, at.side, (c.rider.position.z - zAct) / (riderSpeed(c) + VZ));
      },
      update(dt) {
        if (lane == null) {
          lane = mesh.position.x - driver.offset; // (respects a harness re-position)
          prevX = mesh.position.x;
          rig.resync();
        }
        q.laneX = lane;
        q.z = mesh.position.z;
        q.canBrake = true;
        q.swerve = false;
        driver.update(dt, q);
        mesh.position.z += VZ * driver.k * dt; // drives toward the player
        steerTo(dt, lane + driver.offset);
        rig.update(dt, { lights: 1, brake: driver.k < 0.9 ? 1 : 0 });
      },
    };
  },
};
