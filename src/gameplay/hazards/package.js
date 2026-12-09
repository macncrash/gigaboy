// A package falling from a drone, becoming a static road obstacle. Only ever
// spawned by the drone (not part of the random roster).
export default {
  id: 'package',
  label: 'PACKAGE!',
  model: 'prop_package_s',
  radius: 0.5,
  spawnable: false,
  damage: { stars: 0.5, cost: 8 },
  spawn(ctx, at) {
    const pkg = ctx.assets.instance(this.model);
    pkg.position.set(at.x, at.y ?? 1.1, at.z);
    ctx.root.add(pkg);
    let vy = 0;
    return {
      mesh: pkg,
      radius: this.radius,
      update(dt) {
        if (pkg.position.y > 0.28) {
          vy -= 22 * dt;
          pkg.position.y = Math.max(0.28, pkg.position.y + vy * dt);
          pkg.rotation.y += dt * 3;
        }
      },
    };
  },
};
