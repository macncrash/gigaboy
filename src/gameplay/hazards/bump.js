// Full-width speed bump: you hop over it and lose a beat. No dodging, no penalty.
import { STREET_W } from '../../world/layout.js';
import { riderSpeed, telegraph } from './lib/ctx.js';

const BRACE = 0.6; // s

export default {
  id: 'bump',
  label: 'BUMP!',
  model: 'prop_speedbump',
  radius: 0.5,
  order: 40,
  collide: 'band',
  solid: false, // traffic rolls over it
  visibleAhead: 100,
  damage: { harmless: true, cost: 0 },
  spawn(ctx, at) {
    const mesh = ctx.assets.instance(this.model, { width: STREET_W });
    // The GLB's origin is on the road surface; the placeholder's is at mid-height.
    mesh.position.set(0, mesh.userData.gb.placeholder ? 0.15 : 0, at.z);
    ctx.root.add(mesh);
    let told = false;
    return {
      mesh,
      radius: this.radius,
      // The courier braces ~0.6 s before the wheels reach it (R4 plays a clip).
      update(dt, c) {
        if (told) return;
        const dz = c.rider.position.z - mesh.position.z;
        const lead = dz / riderSpeed(c);
        if (dz > 0 && lead < BRACE) {
          told = true;
          telegraph(c, 'bump', mesh.position, Math.sign(mesh.position.x - c.rider.position.x), lead);
        }
      },
      onHit: (c) => c.rider.hop(5),
    };
  },
};
