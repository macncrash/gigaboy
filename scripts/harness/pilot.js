// Harness pilot (bundled by pilot.mjs and injected into the harness page as
// window.__pilot). It wraps the test autopilot (src/core/Autopilot.js) with:
//
//   dog sense   a dog that is chasing (inst.chasing()) and close: boost away
//               if there is energy, else steer to the far half of the road.
//               The base autopilot only sees hazards ahead of the rider.
//   --human     a human-ish player:
//                 - a hazard is known only RT s (default 0.5) after it first
//                   shows on screen (dormant or active)
//                 - each throw is aimed at the ideal moment (the landing
//                   point level with the porch) and released 0..JIT s late
//                   or early (uniform in ±JIT, default 0.1); the rider holds
//                   the line until the throw is gone
//                 - a throw that missed (event `miss`) is thrown again while
//                   the same porch is still a 'perfect' landing
//
// Usage in the page:
//   const decide = __pilot.create(window.__game, { human: true, seed: 3 });
//   for (...) d.step(1, dt, decide(d.view(), dt));
//   decide.dispose();
import { createAutopilot } from '../../src/core/Autopilot.js';

const DOG_NEAR = 18; // m: a chasing dog closer than this is a problem

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function create(game, { human = false, seed = 1, rt = 0.5, jit = 0.1, dogSense = true } = {}) {
  const base = createAutopilot();
  const r = rng(seed * 7919 + 17);
  const v3 = new game.debug.THREE.Vector3();
  const seen = new Map(); // hazard item -> clock it first showed on screen
  let clock = 0;
  let pending = null; // a late throw waiting { at, side }
  let lastMiss = null; // { lot, t }
  const stats = { throws: 0, late: 0, early: 0, retries: 0, dogBoost: 0 };
  const offMiss = game.bus.on('miss', (e) => {
    if (e?.nearestLot != null) lastMiss = { id: e.nearestLot, t: clock };
  });

  const onScreen = (o) => {
    const W = innerWidth;
    const H = innerHeight;
    o.getWorldPosition(v3);
    v3.y += 0.5;
    const s = game.cameras.worldToScreen(v3);
    if (!s || !(s.x >= 0 && s.x <= W && s.y >= 0 && s.y <= H)) return false;
    const c = game.cameras.camera;
    return c.position.distanceTo(v3) < (c.far || 220);
  };

  const sideOf = (out, v) => (Math.sign(out.steer) || 1) * (v.invert ? -1 : 1); // world throw side of an input

  function decide(v, dt) {
    clock += dt;
    let view = v;
    if (human) {
      for (const it of game.hazards.live) {
        if (!seen.has(it) && onScreen(it.mesh)) seen.set(it, clock);
      }
      for (const k of seen.keys()) if (!game.hazards.live.includes(k)) seen.delete(k);
      const hazards = v.hazards.filter((h) => {
        const t = seen.get(h.ref);
        return t != null && clock - t >= rt;
      });
      view = { ...v, hazards };
    }
    const out = base(view, dt);
    if (out.throw) {
      stats.throws++;
      if (human && !pending) {
        // The ideal moment: when the landing point is level with the porch.
        const side = sideOf(out, v);
        const hit = v.landing(side);
        const land = game.throws.predictedLanding(side);
        const tc = hit.ref ? (land.z - hit.ref.porch.z) / Math.max(1, v.speed) : 0;
        const e = (r() * 2 - 1) * jit;
        if (e > 0) stats.late++;
        else stats.early++;
        pending = { at: clock + Math.max(0, tc + e), side };
        out.throw = false;
      }
    }
    if (pending) {
      // Hold the line (and the throw side) until it is thrown.
      out.steer = v.deliverSide ? 0 : pending.side * 1e-3 * (v.invert ? -1 : 1);
      if (pending.at <= clock + 1e-6) {
        out.throw = true;
        pending = null;
      }
    }
    // A missed throw: go again while the same porch is still on.
    if (human && !out.throw && !pending && lastMiss && clock - lastMiss.t < 1.2 && v.ammo > 0 && !v.knockedDown) {
      const signs = v.deliverSide ? [v.deliverSide] : [1, -1];
      for (const s of signs) {
        const hit = v.landing(s);
        if (hit.ref?.id !== lastMiss.id || hit.ref.used || hit.ref.pending) continue;
        if (hit.result !== 'perfect' && hit.result !== 'bonus') continue;
        out.throw = true;
        if (!v.deliverSide) out.steer = s * 1e-3 * (v.invert ? -1 : 1);
        stats.retries++;
        lastMiss = null;
        break;
      }
    }
    // Dog sense.
    if (dogSense && !v.knockedDown) {
      for (const h of game.hazards.items) {
        if (h.kind !== 'dog' || h.hit || !h.inst.chasing?.()) continue;
        if (human) {
          const t = seen.get(h);
          if (t == null || clock - t < rt) continue;
        }
        const m = h.mesh.position;
        if (Math.hypot(m.x - v.p.x, m.z - v.p.z) > DOG_NEAR) continue;
        if (v.stamina > 0.05 && !out.brake) {
          // (never into a lowered crossing: braking for a train wins)
          out.boost = true;
          stats.dogBoost++;
        } else if (!out.throw) {
          // Away from the dog's side of the road.
          const want = -Math.sign(m.x || 1) * 2.4;
          const steer = Math.max(-1, Math.min(1, (want - v.p.x) / (7 * dt)));
          out.steer = v.invert ? -steer : steer;
        }
        break;
      }
    }
    return out;
  }
  decide.stats = stats;
  decide.dispose = () => offMiss?.();
  return decide;
}
