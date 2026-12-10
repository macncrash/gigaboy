// Same-direction slow traffic: a car pootling along in the right-hand lane
// at under half your speed, brake lights flaring when it has to stop. You
// catch it up from far off and have to go round it. Rear-ending it costs you.
// (New in wave 1 — add 'slowcar' to a level's hazards list to use it.)
import { ACT, baseSpeed, fxOf } from './lib/ctx.js';
import { makeDriver } from './lib/traffic.js';
import { rigVehicle } from './lib/vehicle.js';

const LANE = 1.8; // the rider's right-hand lane (+X)
const PACE = 0.45; // fraction of the rider's base speed
const APPEAR = 150; // m: first seen this far ahead
const MODELS = [
  ['veh_prius', 'paint.prius'],
  ['veh_minivan', 'paint.minivan'],
  ['veh_sedan', 'paint.van_stripe'],
];

export default {
  id: 'slowcar',
  label: 'SLOW CAR!',
  model: 'veh_prius',
  radius: 0.95, // legacy circle (the autopilot's estimate); collision is the box
  collide: 'box',
  order: 65,
  // Closing at (1 − PACE)·v, it is APPEAR m ahead when the rider is this far from at.z.
  visibleAhead: () => ACT + (APPEAR - ACT) / (1 - PACE),
  damage: { stars: 0.75, cost: 12, label: 'REAR-ENDED A CAR' },
  span: (at) => [at.z - 8, at.z + 8],
  spawn(ctx, at) {
    const [model, paint] = MODELS[Math.abs(Math.round(at.dist ?? 0)) % MODELS.length];
    const mesh = ctx.assets.instance(model, { paint: { A: paint } });
    mesh.position.set(LANE, 0, at.z);
    mesh.rotation.y = Math.PI; // driving away from the camera, toward -Z
    ctx.root.add(mesh);
    const fx = fxOf(ctx);
    const rig = rigVehicle(mesh, fx);
    const size = ctx.assets.info?.(model)?.size ?? [1.6, 1.4, 4.2];
    const v = PACE * baseSpeed(ctx);
    const driver = makeDriver();
    const q = { hazards: fx.hazards, trains: fx.trains, self: mesh, laneX: LANE, z: 0, dir: -1, hw: size[0] / 2, hl: size[2] / 2, vNom: v, canBrake: true };
    let lane = null;
    return {
      mesh,
      rig, // Hazards drives the lights once it has crashed
      radius: this.radius,
      box: { hx: size[0] / 2, hz: size[2] / 2 },
      // Driving away ahead of you, so that it is at its activation pose when
      // the rider reaches the old spawn line.
      dormant(dt, c, rem) {
        mesh.position.z = at.z + (rem / baseSpeed(c)) * v;
        rig.update(dt, { lights: 1 });
      },
      update(dt) {
        if (lane == null) {
          lane = mesh.position.x;
          rig.resync();
        }
        q.laneX = lane;
        q.z = mesh.position.z;
        driver.update(dt, q);
        mesh.position.z -= v * driver.k * dt;
        mesh.position.x = lane + driver.offset;
        rig.update(dt, { lights: 1, brake: driver.k < 0.9 ? 1 : 0 });
      },
    };
  },
};
