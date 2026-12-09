// Soccer mom coming home — oncoming traffic in a road lane. Knocks you down.
import { Z_SCALE } from '../../world/layout.js';

export default {
  id: 'minivan',
  label: 'MINIVAN!',
  model: 'veh_minivan',
  radius: 1.0,
  order: 80,
  damage: { knockdown: true, stars: 1.0, cost: 25, label: 'WIPED OUT — MINIVAN' },
  spawn(ctx, at) {
    const mesh = ctx.assets.instance(this.model);
    mesh.position.set(at.side * 1.8, 0, at.z - 6 * Z_SCALE); // faces +z (toward the player)
    ctx.root.add(mesh);
    const vz = 4.5 * Z_SCALE;
    return {
      mesh,
      radius: this.radius,
      update(dt) {
        mesh.position.z += vz * dt; // drives toward the player
      },
    };
  },
};
