// Karen: stands on a lawn and projects an AoE slowdown bubble. No contact damage.
import * as THREE from 'three';
import { Z_SCALE } from '../../world/layout.js';

export default {
  id: 'karen',
  label: 'KAREN!',
  model: 'char_karen',
  radius: 2.2,
  order: 110,
  collide: 'none',
  slow: 0.45,
  damage: { stars: 0.5, cost: 6 },
  spawn(ctx, at) {
    const { side } = at;
    const g = ctx.assets.instance(this.model);
    const bubble = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xff4d4d, transparent: true, opacity: 0.12, depthWrite: false })
    );
    bubble.position.y = 0.6;
    // The slow zone is stretched along the street by Z_SCALE (see
    // Hazards.slowFactor) so the time spent slowed is unchanged; show that.
    g.add(bubble);
    g.position.set(side * 3.2, 0, at.z);
    g.rotation.y = side > 0 ? -0.5 : 0.5; // angle toward the street
    bubble.rotation.y = -g.rotation.y; // keep the stretched aura street-aligned
    ctx.root.add(g);
    let t = 0;
    return {
      mesh: g,
      radius: this.radius,
      update(dt) {
        t += dt;
        const k = 1 + Math.sin(t * 4) * 0.05; // pulsing aura
        bubble.scale.set(k, k, k * Z_SCALE);
      },
    };
  },
};
