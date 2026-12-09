// Ring doorbell: a laser beam scans laterally across the street. Cross it and
// the homeowner comes out to complain. Dodge by steering clear of the beam's
// current position as you ride through.
import * as THREE from 'three';
import { LANE_HALF } from '../../world/layout.js';

export default {
  id: 'ring',
  label: 'RING CAM!',
  model: 'prop_ringcam_post',
  radius: 0.7,
  order: 120,
  damage: { stars: 1.0, cost: 15 },
  spawn(ctx, at) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 0.18), new THREE.MeshBasicMaterial({ color: 0xff2d2d }));
    beam.position.set(0, 1.1, at.z);
    ctx.root.add(beam);
    // Fixed emitter pucks on the doorposts so the beam reads as a scan. They
    // live in root (not under the sweeping beam) and are cleaned up on cull.
    const pucks = [];
    for (const sx of [-1, 1]) {
      const puck = ctx.assets.instance(this.model);
      puck.position.set(sx * (LANE_HALF + 0.3), 0.9, at.z);
      ctx.root.add(puck);
      pucks.push(puck);
    }
    let t = 0;
    return {
      mesh: beam,
      radius: this.radius,
      extra: pucks,
      update(dt) {
        t += dt;
        beam.position.x = Math.sin(t * 3) * LANE_HALF;
      },
    };
  },
};
