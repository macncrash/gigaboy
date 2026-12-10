// Karen: waits on the sidewalk on her phone, then — as you come down the
// street — marches off the kerb into the road and projects an AoE slowdown
// bubble. No contact damage. The bubble fades in as she walks out, so it is
// at full strength (and the zone is live) exactly when it used to appear.
//
// B2: the real character (char_karen, one draw call, pooled) driven by clips:
// on the phone while she waits (`phone_talk`), a brisk `walk` off the kerb at
// her walking speed (feet planted), then planted in the road filming you and
// shaking her fist (`film_fist`, `shake_fist`, `yell`). Her rules and timing
// are unchanged. Without the model she falls back to the old node pose.
import * as THREE from 'three';
import { paletteColor } from '../../render/MaterialLibrary.js';
import { Z_SCALE } from '../../world/layout.js';
import { bodies } from '../../world/ambient/Body.js';
import { baseSpeed, groundY, riderSpeed, smooth, telegraph } from './lib/ctx.js';

const STAND_X = 3.2; // where she plants herself (unchanged)
const WAIT_X = 5.6; // on the sidewalk
const WALK = 1.3; // m/s
const RANTS = ['film_fist', 'shake_fist', 'film_fist', 'yell'];

export default {
  id: 'karen',
  label: 'KAREN!',
  model: 'char_karen',
  radius: 2.2,
  order: 110,
  collide: 'none',
  slow: 0.45,
  visibleAhead: 100,
  damage: { stars: 0.5, cost: 6 },
  spawn(ctx, at) {
    const { side } = at;
    const real = bodies.real(ctx.assets, this.model);
    if (real) bodies.sweep();
    const body = real ? bodies.get(ctx.assets, this.model) : null;
    const g = body ? new THREE.Group() : ctx.assets.instance(this.model);
    if (body) {
      body.selfTick = true;
      body.setLook({ A: 'cloth.pink', B: 'cloth.white', skin: 'skin.a' });
      g.add(body.obj);
    }
    const bubble = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 20, 14),
      new THREE.MeshBasicMaterial({ color: paletteColor('emit.led_red'), transparent: true, opacity: 0.12, depthWrite: false })
    );
    bubble.position.y = 0.6;
    // The slow zone is stretched along the street by Z_SCALE (see
    // Hazards.slowFactor) so the time spent slowed is unchanged; show that.
    g.add(bubble);
    g.position.set(side * STAND_X, 0, at.z);
    const faceYaw = side > 0 ? -0.5 : 0.5; // angle toward the street (unchanged)
    g.rotation.y = faceYaw;
    bubble.rotation.y = -g.rotation.y; // keep the stretched aura street-aligned
    ctx.root.add(g);
    const { arm, head, phone } = body ? {} : g.userData.gb.nodes;
    const armZ = arm ? arm.rotation.z : 0;
    let t = 0;
    let marching = false;
    let rant = 0;
    let rantT = 0;
    let clip = null;
    const walkTime = (WAIT_X - STAND_X) / WALK;
    const play = (name, opts) => {
      if (clip === name || !body) return;
      clip = name;
      body.play(name, { fade: 0.25, ...opts });
    };
    // Animation by state: phone, walking out, planted and ranting.
    const animate = (dt, w, walking) => {
      if (!body) return;
      if (walking) play('walk', { timeScale: WALK / Math.max(0.1, body.ground('walk')) });
      else if (w <= 0) play('phone_talk');
      else {
        rantT -= dt;
        if (rantT <= 0 || clip === 'walk' || clip === 'phone_talk') {
          const name = RANTS[rant++ % RANTS.length];
          clip = null;
          play(body.has(name) ? name : 'shake_fist');
          rantT = name === 'film_fist' ? 2.4 : 1.6;
        }
      }
      body.frozen = false;
      body.tick(dt);
    };
    const pose = (dt, w, walking, move = true) => {
      t += dt;
      if (move) {
        const x = THREE.MathUtils.lerp(WAIT_X, STAND_X, w);
        g.position.x = side * x;
        g.position.y = groundY(x);
      }
      // Walk out facing the road, then turn to glare up the street at you.
      const walkYaw = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      g.rotation.y = THREE.MathUtils.lerp(walkYaw, faceYaw, smooth(0.75, 1, w));
      if (!walking && w <= 0) g.rotation.y = faceYaw + Math.sin(t * 0.7) * 0.3; // pacing on the phone
      bubble.rotation.y = -g.rotation.y;
      const k = 1 + Math.sin(t * 4) * 0.05; // pulsing aura
      const grow = smooth(0, 1, w);
      bubble.scale.set(k * grow + 1e-3, k * grow + 1e-3, k * Z_SCALE * grow + 1e-3);
      bubble.visible = grow > 0.01;
      bubble.material.opacity = 0.12 * grow;
      animate(dt, w, walking);
      if (arm) arm.rotation.z = armZ + (walking ? Math.sin(t * 9) * 0.35 : Math.sin(t * 2) * 0.12);
      if (head) head.rotation.y = Math.sin(t * 1.3) * 0.25;
      if (phone) phone.visible = true;
    };
    pose(0, 1, false);
    return {
      mesh: g,
      radius: this.radius,
      dormant(dt, c, rem) {
        const tau = rem / baseSpeed(c);
        const w = THREE.MathUtils.clamp(1 - tau / walkTime, 0, 1);
        if (w > 0 && !marching) {
          marching = true;
          telegraph(c, 'karen', g.position, side, rem / riderSpeed(c));
        }
        pose(dt, w, w > 0 && w < 1);
      },
      update(dt) {
        pose(dt, 1, false, false); // planted (a harness re-position sticks)
      },
    };
  },
};
