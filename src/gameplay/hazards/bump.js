// Full-width speed bump: you hop over it and lose a beat. No dodging, no penalty.
import { STREET_W } from '../../world/layout.js';

export default {
  id: 'bump',
  label: 'BUMP!',
  model: 'prop_speedbump',
  radius: 0.5,
  order: 40,
  collide: 'band',
  damage: { harmless: true, cost: 0 },
  spawn(ctx, at) {
    const mesh = ctx.assets.instance(this.model, { width: STREET_W });
    mesh.position.set(0, 0.15, at.z);
    ctx.root.add(mesh);
    return { mesh, radius: this.radius, update() {}, onHit: (c) => c.rider.hop(5) };
  },
};
