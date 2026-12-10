// Dog chase: a dog in a front yard (or sitting by the sidewalk) that, as you
// come down the street, barks and bolts into the road after the bike. It
// chases for a few seconds; if it reaches you it nips (a bump-class hit, not
// a knockdown) and is satisfied. Boost away or out-ride it (weave: every turn
// costs it ground) and it gives up and trots home.
//
// Timing follows the other point hazards: it acts (barks, telegraphs and
// bolts) at the usual activation line ACT ahead, runs to the kerb and waits
// there barking; only as you draw level does it go for the back wheel, so it
// always chases from behind. It keeps to its own half of the road (a dog
// does not cross the centre line after a bike), so the fair answers are:
// ride the far half as you pass, steer away when it bolts, or boost. Hugging
// its kerb gets you nipped. While it chases it barks (positional, so you hear
// it behind you) and the HUD keeps its warning up with what to do.
import * as THREE from 'three';
import { EV } from '../../core/events.js';
import { KERB_H, LOT_LINE, SIDEWALK_X } from '../../world/layout.js';
import { bodies } from '../../world/ambient/Body.js';
import { DOG_COATS } from '../../world/ambient/looks.js';
import { yardNear } from '../../world/ambient/spots.js';
import { baseSpeed, groundY, riderSpeed, telegraph } from './lib/ctx.js';

const V_MAX = 12; // m/s, a dog flat out
const V_RIDE = 1.3; // ... or this much faster than the level's base ride speed, whichever is less (a boost, x1.85, outruns it)
const ACCEL = 9; // m/s² (turning costs it ground: velocity eases toward the wanted one)
const BOLT_DELAY = 0.45; // s of barking before it runs
const CHASE_T = 3.2; // s it keeps after you once it is close
const CLOSE = 7; // m: the chase clock starts this close
const LOSE = 16; // m behind you: gave up
const KERB_WAIT = 3.95; // |x| where it waits at the road's edge, barking
const ENGAGE = 0.8; // m: it goes for the bike only once you are this close to level with it (then it chases from behind)
const OWN_HALF = 1.0; // |x| it never comes inside of: it stays on its own half of the road (reach 1.1 → x ≈ −0.1)
const BARK_EVERY = 0.8; // s between barks while it chases (the cue for a dog behind the camera)

const yawTo = (dx, dz) => Math.atan2(dx, dz);

export default {
  id: 'dog',
  label: 'DOG!',
  model: 'char_dog',
  radius: 0.4,
  order: 25,
  nearMiss: false,
  visibleAhead: 95,
  damage: { stars: 0.25, cost: 5, label: 'NIPPED BY A DOG' },
  // Levels whose roster gains it (world/ambient/Ambient.js reads this; see contractRequests).
  moods: ['golden_morning', 'sunset', 'overcast_rain', 'bizarro_dusk'],
  // At planning time: a front yard with room, near the planned spot.
  place(at, ctx) {
    const y = yardNear(ctx.street, at.side, at.z, 9, 1.0);
    if (!y) return null;
    return { z: y.z, x: at.side * Math.min(y.x1, LOT_LINE + 1.4), yard: true };
  },
  spawn(ctx, at) {
    const side = at.side || 1;
    const real = bodies.real(ctx.assets, this.model);
    if (real) bodies.sweep();
    const g = new THREE.Group();
    const body = real ? bodies.get(ctx.assets, this.model) : null;
    const seed = Math.abs(Math.round(at.z * 7.3));
    if (body) {
      body.selfTick = true;
      body.setLook({ A: DOG_COATS[seed % DOG_COATS.length] });
      const s = 1.05 + (seed % 5) * 0.06; // a decent-sized dog
      body.obj.scale.setScalar(s);
      g.add(body.obj);
    } else {
      g.add(ctx.assets.instance(this.model));
    }
    const homeX = at.yard ? at.x : side * (SIDEWALK_X + 0.3);
    const home = new THREE.Vector3(homeX, KERB_H, at.z);
    g.position.copy(home);
    g.rotation.y = yawTo(-side, 0);
    ctx.root.add(g);
    const vel = new THREE.Vector3();
    let state = 'home';
    let t = 0;
    let chaseT = 0;
    let barkT = 0;
    let clip = null;
    const play = (name, ts = 1, fade = 0.2) => {
      if (!body) return;
      if (clip === name) {
        if (body.anim?.current) body.anim.current.timeScale = ts;
        return;
      }
      clip = name;
      body.play(name, { fade, timeScale: ts });
    };
    const gr = () => (body ? body.ground('run') : 5.5);
    const bark = (c, kind) => c.bus?.emit(EV.AMBIENT_BARK, { at: g.position.clone(), kind, side });
    play('sit', 1, 0);
    const tick = (dt) => {
      if (!body) return;
      body.frozen = false;
      body.tick(dt);
    };
    const moveTo = (dt, tx, tz, v) => {
      const dx = tx - g.position.x;
      const dz = tz - g.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.05) return true;
      const s = Math.min(v, d / Math.max(dt, 1e-3));
      g.position.x += (dx / d) * s * dt;
      g.position.z += (dz / d) * s * dt;
      g.rotation.y = yawTo(dx, dz);
      return false;
    };
    const give = (c, why) => {
      if (state === 'home' || state === 'back') return;
      state = 'back';
      bark(c, why);
    };
    return {
      mesh: g,
      radius: this.radius,
      // In its yard: sitting, then up and watching the street as you come.
      dormant(dt, c, rem) {
        t += dt;
        const tau = rem / baseSpeed(c);
        if (tau < 2.5) {
          play('idle', 1, 0.3);
          g.rotation.y = yawTo(-side, 0.6);
        }
        tick(dt);
      },
      activate(c) {
        state = 'bolt';
        t = 0;
        play('bark', 1, 0.1);
        const lead = (c.rider.position.z - g.position.z) / riderSpeed(c);
        telegraph(c, 'dog', g.position, side, lead);
        bark(c, 'chase');
      },
      // Collisions only while it is actually after you.
      harmless() {
        return state !== 'chase';
      },
      /** True while it is running at the bike (the HUD and the harness pilot read it). */
      chasing() {
        return state === 'chase';
      },
      onHit(c) {
        give(c, 'nip');
      },
      update(dt, c) {
        t += dt;
        const r = c.rider.position;
        const vmax = Math.min(V_MAX, baseSpeed(c) * V_RIDE);
        if (state === 'bolt') {
          g.rotation.y = yawTo(r.x - g.position.x, r.z - g.position.z);
          if (t > BOLT_DELAY) state = 'out';
        } else if (state === 'out' || state === 'wait') {
          // Out of the yard to the edge of the road, then wait there barking.
          const there = state === 'wait' || moveTo(dt, side * KERB_WAIT, home.z, Math.min(vmax, 6));
          if (there) {
            state = 'wait';
            g.rotation.y = yawTo(r.x - g.position.x, r.z - g.position.z);
            play('bark', 1, 0.2);
          } else play('run', Math.max(0.5, Math.min(vmax, 6) / gr()), 0.15);
          // Go for the bike only as it draws level (the rider rides toward −z).
          if (r.z - g.position.z < ENGAGE) {
            state = 'chase';
            chaseT = 0;
            barkT = BARK_EVERY;
            vel.set(0, 0, 0);
            // The warning stays up while it chases, and says what to do.
            telegraph(c, 'dog', g.position, side, CHASE_T, { phase: 'chase', hold: () => state === 'chase' });
          }
        } else if (state === 'chase') {
          // Run at the back wheel, easing the velocity toward that: it lunges
          // in behind the bike and gains slowly; a weaving rider makes it lose
          // ground, a boost leaves it behind.
          const tx = r.x;
          const tz = r.z + 0.5;
          const dx = tx - g.position.x;
          const dz = tz - g.position.z;
          const d = Math.hypot(dx, dz) || 1;
          const k = Math.min(1, (ACCEL / vmax) * dt * 2.2);
          vel.x += ((dx / d) * vmax - vel.x) * k;
          vel.z += ((dz / d) * vmax - vel.z) * k;
          const sp = Math.hypot(vel.x, vel.z);
          if (sp > vmax) vel.multiplyScalar(vmax / sp);
          g.position.x += vel.x * dt;
          g.position.z += vel.z * dt;
          if (g.position.x * side < OWN_HALF) g.position.x = OWN_HALF * side; // never past its own half
          g.rotation.y = yawTo(vel.x, vel.z);
          const dist = Math.hypot(r.x - g.position.x, r.z - g.position.z);
          if (dist < CLOSE) chaseT += dt;
          barkT += dt;
          if (barkT >= BARK_EVERY) {
            barkT = 0;
            bark(c, 'chase');
          }
          if (chaseT > CHASE_T || g.position.z - r.z > LOSE) give(c, 'give_up');
          play('run', Math.max(0.5, Math.hypot(vel.x, vel.z) / gr()), 0.15);
        } else if (state === 'back') {
          const done = moveTo(dt, home.x, home.z, 2.3);
          if (done) {
            state = 'home';
            g.rotation.y = yawTo(-side, 0);
            play('sit', 1, 0.4);
          } else play('trot', 2.3 / (body ? body.ground('trot') : 1.9), 0.3);
        }
        g.position.y = Math.abs(g.position.x) > 4.1 ? KERB_H : groundY(g.position.x);
        tick(dt);
      },
    };
  },
};
