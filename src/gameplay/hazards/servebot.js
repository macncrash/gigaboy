// Rival sidewalk delivery bot: trundles down the sidewalk toward you, turns,
// and crawls across the road.
import * as THREE from 'three';
import { damp } from '../../core/math.js';
import { Z_SCALE } from '../../world/layout.js';
import { baseSpeed, fxOf, groundY, telegraph } from './lib/ctx.js';
import { LIGHT } from './lib/lamps.js';

const START_X = 6; // the crossing starts at the lot line
const WALK = 1.1; // m/s along the sidewalk before it crosses
const TURN = 0.7; // s: it turns to face the road this long before it sets off

export default {
  id: 'servebot',
  label: 'SERVE BOT!',
  model: 'bot_servebot',
  radius: 0.6,
  order: 20,
  visibleAhead: 95,
  damage: { stars: 0.75, cost: 14, label: 'SERVE BOT' },
  spawn(ctx, at) {
    const { side } = at;
    const g = new THREE.Group(); // collision point (on the road plane, as before)
    const bot = ctx.assets.instance(this.model);
    g.add(bot);
    g.position.set(side * START_X, 0, at.z);
    const crossYaw = side > 0 ? -Math.PI / 2 : Math.PI / 2; // face the way it crosses
    bot.rotation.y = crossYaw;
    ctx.root.add(g);
    const nodes = bot.userData.gb.nodes;
    const flag = nodes.flag;
    const lid = nodes.lid;
    const wheels = Object.keys(nodes).filter((k) => k.startsWith('wheel_')).map((k) => nodes[k]);
    const { glow } = fxOf(ctx);
    const eyes = glow ? [glow.add(bot, 0.12, 0.5, 0.5, LIGHT.blue, 0.2, 0.8), glow.add(bot, -0.12, 0.5, 0.5, LIGHT.blue, 0.2, 0.8)] : [];
    const tip = glow?.add(bot, 0.2, 1.6, -0.3, LIGHT.amber, 0.28, 0);
    // Cross at a rate tied to the ride speed so the bot is reliably mid-road
    // when the player arrives — on slow levels a fixed rate let it finish
    // crossing and leave the lane before the (slow) player ever reached it.
    // (baseSpeed includes Z_SCALE; the crossing is lateral, so divide it out.)
    const cross = (0.2 * ctx.rider.baseSpeed) / Z_SCALE;
    let t = 0;
    let lastX = g.position.x;
    let lastZ = g.position.z;
    const roll = (dt) => {
      const d = Math.hypot(g.position.x - lastX, g.position.z - lastZ);
      lastX = g.position.x;
      lastZ = g.position.z;
      if (d < 1) for (const w of wheels) w.rotation.x += d / 0.105;
      bot.position.y = groundY(g.position.x) + Math.abs(Math.sin(t * 9)) * (d > 1e-4 ? 0.02 : 0);
      if (flag) flag.rotation.z = Math.sin(t * 5) * (0.15 + Math.min(0.2, d / Math.max(dt, 1e-3) * 0.2));
      if (tip) tip.k = Math.sin(t * 7) > 0.2 ? 1 : 0.1;
      if (lid) lid.rotation.x = -Math.abs(Math.sin(t * 1.3)) * 0.02;
    };
    return {
      mesh: g,
      radius: this.radius,
      // Trundling down the sidewalk toward its crossing point, then turning.
      dormant(dt, c, rem) {
        t += dt;
        const tau = rem / baseSpeed(c);
        g.position.z = at.z - WALK * tau;
        const k = Math.min(1, tau / TURN); // 1 = still walking, 0 = facing the road
        bot.rotation.y = crossYaw * (1 - k);
        roll(dt);
        for (const e of eyes) e.k = 0.8;
      },
      activate(c) {
        bot.rotation.y = crossYaw;
        telegraph(c, 'servebot', g.position, side, Math.abs(g.position.x - c.rider.position.x) / cross);
      },
      update(dt) {
        t += dt;
        g.position.x -= side * cross * dt; // crawl across the road
        bot.rotation.y = damp(bot.rotation.y, crossYaw, 8, dt);
        roll(dt);
      },
    };
  },
};
