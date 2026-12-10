// Reckless driver: oncoming car that WEAVES across lanes. You see it wobbling
// down the middle of the street from far off; from the moment it used to
// appear it swings into its wide, steady weave (unchanged), so it is
// telegraphed and dodgeable.
import { Z_SCALE } from '../../world/layout.js';
import { ACT, approachVisible, baseSpeed, fxOf, riderSpeed, smooth, telegraph } from './lib/ctx.js';
import { makeDriver } from './lib/traffic.js';
import { rigVehicle } from './lib/vehicle.js';

const START = 8 * Z_SCALE; // activation pose beyond the spawn point (unchanged)
const VZ = 5 * Z_SCALE; // m/s toward the player (unchanged)
const W = 1.6; // weave rate (unchanged)
const A = 2.6; // weave amplitude (unchanged)

export default {
  id: 'sedan',
  label: 'SWERVING CAR!',
  model: 'veh_sedan',
  radius: 1.0, // legacy circle (the autopilot's estimate); collision is the box
  collide: 'box',
  order: 60,
  visibleAhead: (ctx) => approachVisible(ctx, ACT, START, VZ),
  damage: { stars: 1.0, cost: 22, label: 'SWERVING CAR' },
  spawn(ctx, at) {
    const mesh = ctx.assets.instance(this.model);
    const zAct = at.z - START;
    mesh.position.set(0, 0, zAct);
    mesh.rotation.y = 0.25;
    ctx.root.add(mesh);
    const fx = fxOf(ctx);
    const rig = rigVehicle(mesh, fx);
    const size = ctx.assets.info?.(this.model)?.size ?? [1.65, 1.35, 4.2];
    const driver = makeDriver();
    const q = { hazards: fx.hazards, trains: fx.trains, self: mesh, laneX: 0, z: 0, dir: 1, hw: size[0] / 2, hl: size[2] / 2, vNom: VZ, canBrake: false };
    let t = 0;
    let wob = 0;
    return {
      mesh,
      rig, // Hazards drives the lights once it has crashed
      radius: this.radius,
      // Drifting down the centre line with a drunken wobble that settles to
      // the weave's starting pose (x = 0, nose 0.25 rad right) at activation.
      dormant(dt, c, rem) {
        wob += dt;
        const tau = rem / baseSpeed(c);
        mesh.position.z = zAct - tau * VZ;
        const k = smooth(0, 2.5, tau); // 0 at activation
        q.laneX = Math.sin(wob * 2.1) * 0.45 * k;
        q.z = mesh.position.z;
        q.canBrake = false;
        q.swerve = true;
        driver.update(dt, q);
        mesh.position.x = q.laneX + driver.offset;
        mesh.rotation.y = 0.25 * (1 - k) + Math.cos(wob * 2.1) * 0.12 * k;
        rig.update(dt, { lights: 1 });
      },
      activate(c) {
        mesh.position.z = zAct;
        telegraph(c, 'sedan', mesh.position, 0, (c.rider.position.z - zAct) / (riderSpeed(c) + VZ));
      },
      update(dt) {
        // The weave follows the car's own progress: a car braking behind
        // something in its way stops weaving too (a stopped car cannot slide
        // sideways). At full speed (k = 1) this is the tuned weave, unchanged.
        t += dt * driver.k;
        q.laneX = Math.sin(t * W) * A; // weave across lanes
        q.z = mesh.position.z;
        q.canBrake = true;
        q.swerve = false;
        driver.update(dt, q);
        mesh.position.z += VZ * driver.k * dt; // oncoming
        mesh.position.x = q.laneX + driver.offset;
        mesh.rotation.y = Math.cos(t * W) * 0.25; // nose into the weave
        rig.update(dt, { lights: 1, brake: driver.k < 0.9 ? 1 : 0 });
      },
    };
  },
};
