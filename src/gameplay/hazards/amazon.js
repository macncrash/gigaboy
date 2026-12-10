// Parcel van double-parked, blocking part of the lane: amber beacon turning,
// hazard flashers going, and as you close in the reversing lights come on
// with the beeper. Big and solid: it knocks you off the bike.
import { fxOf, riderSpeed, telegraph } from './lib/ctx.js';
import { LIGHT, meshesOf, setLit } from './lib/lamps.js';
import { rigVehicle } from './lib/vehicle.js';

export default {
  id: 'amazon',
  label: 'BLOCKED!',
  model: 'veh_van_parcel',
  radius: 1.3, // legacy circle (the autopilot's estimate); collision is the box
  collide: 'box',
  parked: true, // kept out of the stop zone before a rail crossing (Hazards)
  order: 70,
  visibleAhead: 130,
  damage: { knockdown: true, stars: 1.0, cost: 20, label: 'WIPED OUT — AMAZON VAN' },
  spawn(ctx, at) {
    const mesh = ctx.assets.instance(this.model);
    mesh.position.set(at.side * 2.4, 0, at.z);
    // Parked with the traffic on its side of the road: on the rider's side
    // you come up on its tail lights, on the far side on its nose.
    mesh.rotation.y = at.side > 0 ? Math.PI : 0;
    ctx.root.add(mesh);
    const fx = fxOf(ctx);
    const rig = rigVehicle(mesh, { ...fx, pool: false });
    const nodes = mesh.userData.gb.nodes;
    const beacon = nodes.beacon || null;
    const beaconMeshes = meshesOf(beacon);
    const beam = beacon && fx.glow ? fx.glow.add(beacon, 0, 0.05, 0, LIGHT.amber, 0.9, 0) : null;
    let t = 0;
    let reversing = false;
    const tick = (dt) => {
      t += dt;
      const on = Math.sin(t * 8) > 0;
      if (beacon) beacon.rotation.y += dt * 7;
      setLit(beaconMeshes, on);
      if (beam) beam.k = on ? 1.4 : 0.15;
      rig.update(dt, { lights: 0, indicate: 'both', reverse: reversing && Math.sin(t * 6) > -0.2 });
    };
    return {
      mesh,
      rig, // Hazards drives the lights once it has crashed
      radius: this.radius,
      dormant: tick,
      activate(c) {
        reversing = true; // reversing lights + beeper as you come up on it
        telegraph(c, 'amazon', mesh.position, at.side, (c.rider.position.z - mesh.position.z) / riderSpeed(c));
      },
      update: tick,
    };
  },
};
