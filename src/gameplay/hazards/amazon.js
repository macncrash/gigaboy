// Parcel van double-parked, blocking part of the lane. Big and solid: it
// knocks you off the bike.
import { uniqueMaterial } from '../../engine/dispose.js';

export default {
  id: 'amazon',
  label: 'BLOCKED!',
  model: 'veh_van_parcel',
  radius: 1.3,
  order: 70,
  damage: { knockdown: true, stars: 1.0, cost: 20, label: 'WIPED OUT — AMAZON VAN' },
  spawn(ctx, at) {
    const mesh = ctx.assets.instance(this.model);
    mesh.position.set(at.side * 2.4, 0, at.z);
    mesh.rotation.y = 0;
    ctx.root.add(mesh);
    const flasher = mesh.userData.gb.nodes.flasher;
    const mat = flasher ? uniqueMaterial(flasher) : null;
    let t = 0;
    return {
      mesh,
      radius: this.radius,
      update(dt) {
        t += dt;
        if (mat) mat.emissiveIntensity = 0.3 + (Math.sin(t * 8) > 0 ? 0.9 : 0);
      },
    };
  },
};
