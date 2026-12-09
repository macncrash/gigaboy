// Rival delivery drone: swoops in from ahead, descends, and drops a competing
// package onto the road as a static obstacle in your path.
import * as THREE from 'three';
import { Z_SCALE } from '../../world/layout.js';

export default {
  id: 'drone',
  label: 'DRONE!',
  model: 'bot_drone',
  radius: 0.95, // a real mid-air obstacle while low
  order: 100,
  damage: { stars: 0.75, cost: 12 },
  spawn(ctx, at) {
    const g = new THREE.Group();
    const drone = ctx.assets.instance(this.model);
    const { nodes } = drone.userData.gb;
    const rotors = [0, 1, 2, 3].map((i) => nodes[`rotor_${i}`]).filter(Boolean);
    const navLight = nodes.nav_light;
    const carried = nodes.package;
    drone.position.y = 0;
    drone.scale.setScalar(1.5); // bigger so it reads from the iso camera
    g.add(drone);

    // Flies IN from well ahead at altitude (visible + in the way), descends
    // slowly to hover height, drops the package, then climbs and zooms off.
    const droplaneX = THREE.MathUtils.clamp(ctx.rider.position.x, -2.6, 2.6);
    g.position.set(droplaneX, 3.2, at.z + 4 * Z_SCALE);
    ctx.root.add(g);
    let dropped = false;
    let blink = 0;
    return {
      mesh: g,
      radius: this.radius,
      update(dt, c) {
        for (const r of rotors) r.rotation.y += dt * 40; // spinning blades
        blink += dt;
        if (navLight) navLight.visible = Math.sin(blink * 10) > 0;
        const dz = g.position.z - c.rider.position.z;
        if (!dropped) {
          g.position.z += 1.3 * Z_SCALE * dt; // drift toward the rider
          g.position.y = Math.max(1.3, g.position.y - 0.7 * dt); // settle slowly
          g.position.x = THREE.MathUtils.lerp(g.position.x, c.rider.position.x, 0.6 * dt);
          if (g.position.y <= 1.34 && dz > -3 * Z_SCALE) {
            dropped = true;
            if (carried) carried.visible = false;
            c.world.hazards.spawn('package', { x: g.position.x, y: 1.1, z: g.position.z });
          }
        } else {
          g.position.y += 3.5 * dt; // climb away
          g.position.z += 7 * Z_SCALE * dt; // zoom off behind
        }
      },
    };
  },
};
