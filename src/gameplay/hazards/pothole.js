// A dodgeable crater on the road. Clip it and the bike hops + you take a small
// ding and your aim is thrown off.
export default {
  id: 'pothole',
  label: 'POTHOLE!',
  model: 'prop_pothole',
  radius: 0.55,
  order: 30,
  damage: { stars: 0.25, cost: 4, label: 'POTHOLE' },
  spawn(ctx, at) {
    const mesh = ctx.assets.instance(this.model);
    mesh.position.set(((ctx.rider.distance * 17) % 6) - 3, 0.03, at.z);
    ctx.root.add(mesh);
    return { mesh, radius: this.radius, update() {}, onHit: (c) => c.rider.hop(5) };
  },
};
