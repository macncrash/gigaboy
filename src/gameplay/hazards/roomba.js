// A runaway robot vacuum shuttling back and forth across the road.
import * as THREE from 'three';
import { damp } from '../../core/math.js';
import { Z_SCALE } from '../../world/layout.js';
import { fxOf } from './lib/ctx.js';
import { LIGHT } from './lib/lamps.js';

const Y = 0.2; // collision centre height (unchanged); the model sits on the road under it

export default {
  id: 'roomba',
  label: 'ROOMBA!',
  model: 'bot_roomba',
  radius: 0.45,
  order: 10,
  visibleAhead: 80,
  damage: { stars: 0.5, cost: 6 },
  spawn(ctx, at) {
    const g = new THREE.Group();
    const bot = ctx.assets.instance(this.model);
    bot.position.y = -Y;
    g.add(bot);
    // Lane keyed on the toy-scale distance so the pattern is unchanged by Z_SCALE.
    const dist = at.dist ?? ctx.rider.distance / Z_SCALE;
    g.position.set(((dist * 13) % 6) - 3, Y, at.z);
    ctx.root.add(g);
    const { glow } = fxOf(ctx);
    const led = glow?.add(bot, 0.11, 0.21, -0.17, LIGHT.green, 0.22, 1);
    let dir = 1;
    let t = 0;
    const face = (target, rate, dt) => {
      let d = target - bot.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      bot.rotation.y = damp(bot.rotation.y, bot.rotation.y + d, rate, dt);
    };
    return {
      mesh: g,
      radius: this.radius,
      // Idle: parked on the road, slowly turning on the spot, status LED blinking.
      dormant(dt) {
        t += dt;
        bot.rotation.y += dt * 0.8;
        if (led) led.k = Math.sin(t * 3) > 0 ? 0.9 : 0.15;
      },
      update(dt) {
        t += dt;
        g.position.x += dir * 2.2 * dt;
        if (Math.abs(g.position.x) > 3) dir *= -1;
        // Drive nose-first: snap round at each end of the run.
        face(dir > 0 ? Math.PI / 2 : -Math.PI / 2, 12, dt);
        bot.position.y = -Y + Math.abs(Math.sin(t * 22)) * 0.008;
        if (led) led.k = Math.sin(t * 9) > 0 ? 1.2 : 0.2;
      },
    };
  },
};
