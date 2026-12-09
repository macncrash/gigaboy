// Smug Prius reversing out of a driveway, nosing into your lane.
import { Z_SCALE } from '../../world/layout.js';

export default {
  id: 'prius',
  label: 'PRIUS!',
  model: 'veh_prius',
  radius: 0.95,
  order: 50,
  damage: { stars: 1.0, cost: 18 },
  spawn(ctx, at) {
    const { side } = at;
    const mesh = ctx.assets.instance(this.model);
    mesh.position.set(side * 5.2, 0, at.z);
    mesh.rotation.y = side * (Math.PI / 2);
    ctx.root.add(mesh);
    let backing = false;
    return {
      mesh,
      radius: this.radius,
      update(dt, c) {
        const dz = mesh.position.z - c.rider.position.z;
        if (dz > -15 * Z_SCALE) backing = true;
        if (backing && Math.abs(mesh.position.x) > 1.3) {
          mesh.position.x -= side * 2.2 * dt; // reverse into the street, then sit
        }
      },
    };
  },
};
