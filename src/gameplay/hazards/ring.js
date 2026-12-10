// Ring doorbell: two camera posts at the kerbs sweep a red laser curtain
// laterally across the street. Cross it and the homeowner comes out to
// complain. Dodge by steering clear of the beam's current position as you
// ride through. You can see it scanning (dimmed) from far off; at the
// distance it used to appear it switches to full power with the same sweep.
//
// Collision is unchanged: a 0.7 m sphere around the beam's centre 1.1 m up,
// which on the road is a disc of radius ~0.87 m around the beam's foot —
// the bright spot drawn under the beam is that disc less the rider's
// half-width, so touching it with the bike is what hits.
import * as THREE from 'three';
import { paletteColor } from '../../render/MaterialLibrary.js';
import { KERB_H, LANE_HALF } from '../../world/layout.js';
import { baseSpeed, fxOf, riderSpeed, telegraph } from './lib/ctx.js';
import { RING, SPOT } from './lib/decals.js';
import { LIGHT } from './lib/lamps.js';

const POST_X = 4.6; // park strip
const BEAM_Y = 1.1; // collision centre height (unchanged)
const BEAM_H = 2.2;
const W = 3; // sweep rate (unchanged)

export default {
  id: 'ring',
  label: 'RING CAM!',
  model: 'prop_ringcam_post',
  radius: 0.7,
  order: 120,
  visibleAhead: 105,
  solid: false, // light, not an obstacle for traffic
  damage: { stars: 1.0, cost: 15 },
  spawn(ctx, at) {
    const red = paletteColor('emit.led_red');
    const beamMat = new THREE.MeshBasicMaterial({ color: red, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.07, BEAM_H, 0.07), beamMat);
    beam.position.set(0, BEAM_Y, at.z);
    ctx.root.add(beam);
    // Fixed camera posts on the park strips, lenses facing the road. They
    // live in root (not under the sweeping beam) and are cleaned up on cull.
    const posts = [];
    const lens = [];
    for (const sx of [-1, 1]) {
      const post = ctx.assets.instance(this.model);
      post.position.set(sx * POST_X, KERB_H, at.z);
      post.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      ctx.root.add(post);
      posts.push(post);
      const e = post.userData.gb.anchors.emitter ?? new THREE.Vector3(0, 1.19, 0.14);
      lens.push({ post, e });
    }
    // The scan fan: a thin red sheet from the active camera's lens down to
    // the beam (both ends move, so the 3 vertices are rewritten per frame).
    const fanGeo = new THREE.BufferGeometry();
    const fanPos = new THREE.BufferAttribute(new Float32Array(9), 3).setUsage(THREE.DynamicDrawUsage);
    fanGeo.setAttribute('position', fanPos);
    const fanMat = new THREE.MeshBasicMaterial({ color: red, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }); // one pass: no back/front double draw
    const fan = new THREE.Mesh(fanGeo, fanMat);
    fan.frustumCulled = false;
    ctx.root.add(fan);

    const { glow, decals } = fxOf(ctx);
    const lamps = glow ? lens.map(({ post, e }) => glow.add(post, e.x, e.y, e.z + 0.03, LIGHT.red, 0.35, 1)) : [];
    const top = glow?.add(beam, 0, BEAM_H / 2, 0, LIGHT.red, 0.35, 1);
    const spot = decals?.add({ follow: beam, color: red, a: 0.8, w: 1.04, d: 1.04, shape: SPOT });
    const halo = decals?.add({ follow: beam, color: red, a: 0.5, w: 1.75, d: 1.75, shape: RING });
    const line = decals?.add({ follow: beam, color: red, a: 0.25, w: 8.2, d: 0.1, shape: SPOT });
    if (spot) spot.y = 0.03;
    if (halo) halo.y = 0.032;
    const _e = new THREE.Vector3();
    let t = 0;
    let power = 0.45;

    const present = () => {
      beam.position.x = Math.sin(t * W) * LANE_HALF;
      // Whichever camera is farther from the beam "owns" the sweep.
      const src = lens[beam.position.x > 0 ? 0 : 1];
      src.post.updateWorldMatrix(true, false);
      _e.copy(src.e).applyMatrix4(src.post.matrixWorld);
      const a = fanPos.array;
      a[0] = _e.x; a[1] = _e.y; a[2] = _e.z;
      a[3] = beam.position.x; a[4] = BEAM_Y + BEAM_H / 2; a[5] = beam.position.z;
      a[6] = beam.position.x; a[7] = 0.02; a[8] = beam.position.z;
      fanPos.needsUpdate = true;
      const flick = 0.85 + 0.15 * Math.sin(t * 37);
      beamMat.opacity = 0.9 * power * flick;
      fanMat.opacity = 0.22 * power;
      if (spot) spot.a = 0.8 * power * flick;
      if (halo) halo.a = 0.45 * power;
      if (line) {
        line.dx = -beam.position.x; // the scan line stays centred on the road
        line.a = 0.22 * power;
      }
      for (const l of lamps) l.k = power * (0.8 + 0.4 * Math.sin(t * 6));
      if (top) top.k = power;
    };
    present();
    return {
      mesh: beam,
      radius: this.radius,
      extra: [...posts, fan],
      // Scanning at low power; the sweep is phase-locked so it reaches the
      // old starting phase (beam at the centre, moving +X) at activation.
      dormant(dt, c, rem) {
        t = -rem / baseSpeed(c);
        power = 0.45;
        present();
      },
      activate(c) {
        t = 0;
        power = 1;
        telegraph(c, 'ring', beam.position, 0, (c.rider.position.z - beam.position.z) / riderSpeed(c));
      },
      update(dt) {
        t += dt;
        present();
      },
    };
  },
};
