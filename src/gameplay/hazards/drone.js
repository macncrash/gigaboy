// Rival delivery drone: flies in high from far down the street, then (from the
// moment it used to appear) descends toward your lane and drops a competing
// package onto the road as a static obstacle in your path. While it descends
// its shadow and a red target ring mark where the package will land — the
// ring is the package's hit zone.
import * as THREE from 'three';
import { Z_SCALE } from '../../world/layout.js';
import { ACT, fxOf, telegraph } from './lib/ctx.js';
import { DISC, RING } from './lib/decals.js';
import { LIGHT } from './lib/lamps.js';

const SCALE = 1.5; // bigger so it reads from the iso camera (unchanged)
const BODY_Y = 0.2; // the model's body centre above its origin
const IN_RUN = 60; // m it flies in from beyond its activation point
const IN_HIGH = 5; // m higher than its activation altitude when it first shows
const PKG_HIT = 0.5 + 0.7; // the dropped package's radius + the rider pad

export default {
  id: 'drone',
  label: 'DRONE!',
  model: 'bot_drone',
  radius: 0.95, // a real mid-air obstacle while low
  order: 100,
  visibleAhead: 125,
  damage: { stars: 0.75, cost: 12 },
  span: (at) => [at.z - 2, at.z + 6 * Z_SCALE + 10],
  spawn(ctx, at) {
    const g = new THREE.Group(); // collision centre
    const drone = ctx.assets.instance(this.model);
    drone.scale.setScalar(SCALE);
    drone.position.y = -BODY_Y * SCALE; // body centred on the collision point
    g.add(drone);
    const { nodes, anchors, placeholder } = drone.userData.gb;
    const rotors = Object.keys(nodes).filter((k) => k.startsWith('rotor_')).map((k) => nodes[k]);
    // The parcel it carries, hanging under the belly hook.
    let carried = nodes.package || null;
    if (!carried && !placeholder) {
      carried = ctx.assets.instance('prop_package_s');
      const hook = anchors.payload ?? new THREE.Vector3(0, 0.1, 0);
      carried.position.set(hook.x, hook.y - 0.34, hook.z);
      carried.scale.setScalar(0.85);
      drone.add(carried);
    }
    const zAct = at.z + 4 * Z_SCALE;
    const droplane = () => THREE.MathUtils.clamp(ctx.rider.position.x, -2.6, 2.6);
    // Flies IN from well ahead at altitude (visible + in the way), descends
    // slowly to hover height, drops the package, then climbs and zooms off.
    g.position.set(droplane(), 3.2, zAct);
    ctx.root.add(g);

    const { glow, decals } = fxOf(ctx);
    const navR = glow?.add(drone, 0.45, 0.3, 0.45, LIGHT.red, 0.22, 1);
    const navG = glow?.add(drone, -0.45, 0.3, 0.45, LIGHT.green, 0.22, 1);
    const strobe = glow?.add(drone, 0, 0.42, -0.45, LIGHT.white, 0.3, 0);
    const shadow = decals?.add({ follow: g, color: 0x000000, a: 0, w: 1.6, d: 1.6, shape: DISC });
    const ring = decals?.add({ follow: g, color: LIGHT.red, a: 0, w: PKG_HIT * 2, d: PKG_HIT * 2, shape: RING });
    if (shadow) shadow.y = 0.03;
    if (ring) ring.y = 0.035;
    const x0 = at.side * 7;
    const L = Math.max(1, this.visibleAhead - ACT);
    let dropped = false;
    let blink = 0;
    let fade = 0;
    const animate = (dt, pitch) => {
      blink += dt;
      for (let i = 0; i < rotors.length; i++) rotors[i].rotation.y += dt * (i % 2 ? -46 : 46); // spinning blades
      if (nodes.nav_light) nodes.nav_light.visible = Math.sin(blink * 10) > 0;
      if (navR) navR.k = navG.k = 0.9;
      if (strobe) strobe.k = blink % 0.9 < 0.08 ? 1.6 : 0;
      g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, pitch, Math.min(1, dt * 4));
      g.rotation.z = Math.sin(blink * 1.7) * 0.04;
      // Shadow straight below, softer and fainter the higher it flies.
      if (shadow) {
        const h = Math.max(0.5, g.position.y);
        shadow.a = THREE.MathUtils.clamp(0.55 - h * 0.06, 0.12, 0.5);
        shadow.w = shadow.d = 1.3 + h * 0.18;
      }
    };
    return {
      mesh: g,
      radius: this.radius,
      dormant(dt, c, rem) {
        const u = THREE.MathUtils.clamp(1 - rem / L, 0, 1);
        g.position.z = zAct - (1 - u) * IN_RUN;
        g.position.y = 3.2 + (1 - u) * IN_HIGH;
        g.position.x = THREE.MathUtils.lerp(x0, droplane(), u * u);
        animate(dt, 0.28);
      },
      activate(c) {
        g.position.set(droplane(), 3.2, zAct);
        telegraph(c, 'drone', g.position, Math.sign(g.position.x), (3.2 - 1.34) / 0.7);
      },
      update(dt, c) {
        const dz = g.position.z - c.rider.position.z;
        if (!dropped) {
          g.position.z += 1.3 * Z_SCALE * dt; // drift toward the rider
          g.position.y = Math.max(1.3, g.position.y - 0.7 * dt); // settle slowly
          g.position.x = THREE.MathUtils.lerp(g.position.x, c.rider.position.x, 0.6 * dt);
          // Target ring: brighter and quicker as the drop gets close.
          const k = THREE.MathUtils.clamp((3.2 - g.position.y) / (3.2 - 1.34), 0, 1);
          if (ring) ring.a = (0.35 + 0.55 * k) * (0.75 + 0.25 * Math.sin(blink * (6 + 10 * k)));
          if (g.position.y <= 1.34 && dz > -3 * Z_SCALE) {
            dropped = true;
            if (carried) carried.visible = false;
            c.world.hazards.spawn('package', { x: g.position.x, y: 1.1, z: g.position.z });
          }
          animate(dt, 0.1);
        } else {
          fade += dt;
          if (ring) ring.a = Math.max(0, 0.9 - fade * 3);
          g.position.y += 3.5 * dt; // climb away
          g.position.z += 7 * Z_SCALE * dt; // zoom off behind
          animate(dt, 0.32);
        }
      },
    };
  },
};
