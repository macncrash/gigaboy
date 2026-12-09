// Reckless driver: oncoming car that WEAVES across lanes. The weave is wide and
// steady so it's telegraphed and dodgeable.
import { Z_SCALE } from '../../world/layout.js';

export default {
  id: 'sedan',
  label: 'SWERVING CAR!',
  model: 'veh_sedan',
  radius: 1.0,
  order: 60,
  damage: { stars: 1.0, cost: 22, label: 'SWERVING CAR' },
  spawn(ctx, at) {
    const mesh = ctx.assets.instance(this.model);
    mesh.position.set(0, 0, at.z - 8 * Z_SCALE);
    ctx.root.add(mesh);
    const vz = 5 * Z_SCALE;
    let t = 0;
    return {
      mesh,
      radius: this.radius,
      update(dt) {
        t += dt;
        mesh.position.z += vz * dt; // oncoming
        mesh.position.x = Math.sin(t * 1.6) * 2.6; // weave across lanes
        mesh.rotation.y = Math.cos(t * 1.6) * 0.25; // nose into the weave
      },
    };
  },
};
