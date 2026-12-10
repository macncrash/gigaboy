// A dodgeable crater on the road. Clip it and the bike hops + you take a small
// ding and your aim is thrown off.
import { Z_SCALE } from '../../world/layout.js';
import { fxOf, riderSpeed, telegraph } from './lib/ctx.js';
import { RING } from './lib/decals.js';
import { env } from './lib/env.js';
import { LIGHT } from './lib/lamps.js';

const BRACE = 0.6; // s

export default {
  id: 'pothole',
  label: 'POTHOLE!',
  model: 'prop_pothole',
  radius: 0.55,
  order: 30,
  visibleAhead: 85,
  solid: false, // traffic drives over it
  damage: { stars: 0.25, cost: 4, label: 'POTHOLE' },
  spawn(ctx, at) {
    const mesh = ctx.assets.instance(this.model);
    // Lane keyed on the toy-scale distance so the pattern is unchanged by Z_SCALE.
    const dist = at.dist ?? ctx.rider.distance / Z_SCALE;
    // The model's origin is on the road surface.
    mesh.position.set(((dist * 17) % 6) - 3, 0, at.z);
    mesh.rotation.y = (dist * 2.3) % (Math.PI * 2); // not every crater the same way round
    ctx.root.add(mesh);
    // Road crews ring a pothole in orange spray paint: it reads on a dark road
    // at night (and in rain) where the crater itself is black on black.
    const paint = fxOf(ctx).decals?.add({ follow: mesh, y: 0.028, w: 2.0, d: 2.0, color: LIGHT.amber, a: 0.6, shape: RING }) ?? null;
    let told = false;
    return {
      mesh,
      radius: this.radius,
      // The courier braces ~0.6 s before the wheels reach it (R4 plays a clip).
      dormant() {
        if (paint) paint.a = 0.55 + 0.35 * env.emit;
      },
      update(dt, c) {
        if (paint) paint.a = 0.55 + 0.35 * env.emit;
        if (told) return;
        const dz = c.rider.position.z - mesh.position.z;
        const lead = dz / riderSpeed(c);
        if (dz > 0 && lead < BRACE && Math.abs(mesh.position.x - c.rider.position.x) < 1.6) {
          told = true;
          telegraph(c, 'pothole', mesh.position, Math.sign(mesh.position.x - c.rider.position.x), lead);
        }
      },
      onHit: (c) => c.rider.hop(5),
    };
  },
};
