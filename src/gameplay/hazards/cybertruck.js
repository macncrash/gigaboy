// Parked in a driveway, then pulls out and barrels the WRONG WAY down the
// street straight at you. You don't survive a Cybertruck.
import * as THREE from 'three';
import { Z_SCALE } from '../../world/layout.js';

export default {
  id: 'cybertruck',
  label: 'CYBERTRUCK!',
  model: 'veh_cyber',
  radius: 1.2,
  order: 90,
  damage: { fatal: true, cost: 50, label: 'TOTALED BY CYBERTRUCK' },
  spawn(ctx, at) {
    const { side } = at;
    const mesh = ctx.assets.instance(this.model);
    mesh.position.set(side * 5.2, 0, at.z);
    mesh.rotation.y = -side * (Math.PI / 2); // parked, nose toward the street
    ctx.root.add(mesh);
    let state = 'parked';
    let vz = 0;
    return {
      mesh,
      radius: this.radius,
      update(dt, c) {
        const dz = mesh.position.z - c.rider.position.z; // <0 = ahead
        if (state === 'parked' && dz > -18 * Z_SCALE) state = 'pulling';
        if (state === 'pulling') {
          mesh.position.x = THREE.MathUtils.lerp(mesh.position.x, side * 1.8, 3 * dt);
          mesh.rotation.y = THREE.MathUtils.lerp(mesh.rotation.y, 0, 4 * dt); // face down-street
          if (Math.abs(mesh.position.x - side * 1.8) < 0.25) state = 'driving';
        } else if (state === 'driving') {
          vz = Math.min(vz + 7 * Z_SCALE * dt, 9 * Z_SCALE); // accelerate toward the player (+z)
          mesh.position.z += vz * dt;
        }
      },
    };
  },
};
