// A package falling from a drone, becoming a static road obstacle. Only ever
// spawned by the drone (not part of the random roster).
import * as THREE from 'three';

const REST = 0.28; // collision centre height once it has landed (unchanged)

export default {
  id: 'package',
  label: 'PACKAGE!',
  model: 'prop_package_s',
  radius: 0.5,
  spawnable: false,
  damage: { stars: 0.5, cost: 8 },
  spawn(ctx, at) {
    const g = new THREE.Group(); // collision centre; the box hangs below it
    const pkg = ctx.assets.instance(this.model);
    if (!pkg.userData.gb.placeholder) pkg.position.y = -REST; // GLB origin is its base
    g.add(pkg);
    g.position.set(at.x, at.y ?? 1.1, at.z);
    ctx.root.add(g);
    let vy = 0;
    let spin = 3;
    return {
      mesh: g,
      radius: this.radius,
      update(dt) {
        if (g.position.y > REST) {
          vy -= 22 * dt;
          g.position.y = Math.max(REST, g.position.y + vy * dt);
          g.rotation.y += dt * spin;
          pkg.rotation.x = Math.sin(g.position.y * 5) * 0.25; // tumbling
          if (g.position.y === REST) pkg.rotation.x = 0;
        } else if (spin > 0) {
          spin = 0;
          pkg.rotation.z = 0.06; // landed a little askew
        }
      },
    };
  },
};
