import { Z_SCALE } from '../../world/layout.js';

export default {
  id: 'roomba',
  label: 'ROOMBA!',
  model: 'bot_roomba',
  radius: 0.45,
  order: 10,
  damage: { stars: 0.5, cost: 6 },
  spawn(ctx, at) {
    const mesh = ctx.assets.instance(this.model);
    // Lane keyed on the toy-scale distance so the pattern is unchanged by Z_SCALE.
    mesh.position.set((((ctx.rider.distance / Z_SCALE) * 13) % 6) - 3, 0.2, at.z);
    ctx.root.add(mesh);
    let dir = 1;
    return {
      mesh,
      radius: this.radius,
      update(dt) {
        mesh.position.x += dir * 2.2 * dt;
        if (Math.abs(mesh.position.x) > 3) dir *= -1;
        mesh.rotation.y += dt * 4;
      },
    };
  },
};
