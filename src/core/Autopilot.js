// Test autopilot for the harness (harness/dev builds only — imported solely by
// core/Debug.js). It plays through a read-only "view" of the game supplied by
// Debug, so it does not depend on how gameplay code is organised:
//
//   view = { p:{x,y,z}, speed, ammo, knockedDown, invert, deliverSide, reach,
//            lead, catchRadius, laneHalf,
//            houses:[{ref, side, porch:{x,z}, used, deliverable}],
//            landing(sign) -> {result, ref}   // the game's own landing test
//            hazards:[{ref, kind, x, y, z, radius}],
//            crates:[{x, y, z}], trains:[{railZ, state, t}] }
//
// Strategy: steer so the predicted landing point sits on the next deliverable
// porch (or onto a restock crate when ammo runs low), throw only when the
// game's landing test says porch/mailbox, veto lanes a short forward
// simulation says will collide with a hazard, and brake for lowered crossings.

import { Z_SCALE } from '../world/layout.js';

const STEER_RATE = 7; // lateral units/s at full steer (matches the rider)
const HIT_PAD = 0.7; // rider collision pad added to every hazard radius
const HORIZON = 1.5; // seconds of look-ahead for collision checks
const SIM_DT = 0.05;

const WEIGHT = {
  cybertruck: 1e6,
  amazon: 1e5,
  minivan: 1e5,
  karen: 40,
  bump: 0,
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createAutopilot() {
  const last = new Map(); // hazard ref -> {x, z}
  const targeted = new WeakSet(); // houses already thrown at
  const lastDist = new WeakMap(); // house -> landing distance last frame
  let cooldown = 0;

  function predict(h, vx, vz, t, p) {
    let x = h.x;
    let z = h.z + vz * t;
    if (h.kind === 'ring' || h.kind === 'sedan') {
      const A = h.kind === 'ring' ? 3.2 : 2.6;
      const w = h.kind === 'ring' ? 3 : 1.6;
      const phi = Math.atan2(clamp(h.x / A, -1, 1), vx / (A * w));
      x = A * Math.sin(phi + w * t);
    } else if (h.kind === 'cybertruck') {
      // Pessimistic: once you're within ~22 (toy) units it pulls into the lane
      // at ±1.8 and accelerates toward you.
      if (p.z - h.z < 22 * Z_SCALE) x = Math.sign(h.x || 1) * Math.min(Math.abs(h.x), 1.8);
      z = h.z + Math.max(vz, 0) * t + 3.5 * Z_SCALE * t * t;
    } else if (h.kind === 'roomba') {
      x = h.x + vx * t;
      if (x > 3) x = 6 - x;
      if (x < -3) x = -6 - x;
    } else if (h.kind === 'prius') {
      x = h.x + vx * t;
      if (Math.abs(h.x) > 1.3 && Math.abs(x) < 1.3) x = Math.sign(h.x) * 1.3;
    } else {
      x = h.x + vx * t;
    }
    return { x, y: h.y, z };
  }

  // Cost of committing to lane `cx` over the horizon given the hazard field.
  function laneRisk(cx, p, fwd, hz) {
    let risk = 0;
    for (const h of hz) {
      const w = WEIGHT[h.kind] ?? 1e4;
      if (!w) continue;
      const pad = h.radius + HIT_PAD + (w >= 1e5 ? 0.5 : 0.3);
      for (let t = 0; t <= HORIZON; t += SIM_DT) {
        const dx = cx - p.x;
        const rx = p.x + Math.sign(dx) * Math.min(Math.abs(dx), STEER_RATE * 0.85 * t);
        const rz = p.z - fwd * t;
        const q = predict(h, h.vx, h.vz, t, p);
        const d = Math.hypot(rx - q.x, p.y - q.y, rz - q.z);
        // Penetration-weighted, so a lane that is already tight still
        // prefers moving away over moving closer.
        if (d < pad) risk += w * (1 + (pad - d) / pad) * (HORIZON + 0.2 - t) * SIM_DT;
      }
    }
    return risk;
  }

  return function decide(v, dt) {
    const out = { steer: 0, boost: false, brake: false, throw: false };
    const p = v.p;
    cooldown -= dt;
    if (v.knockedDown) return out;

    // Hazard velocities from the previous frame.
    const hz = [];
    const seen = new Set();
    for (const h of v.hazards) {
      const prev = last.get(h.ref);
      const vx = prev ? (h.x - prev.x) / dt : 0;
      const vz = prev ? (h.z - prev.z) / dt : 0;
      last.set(h.ref, { x: h.x, z: h.z });
      seen.add(h.ref);
      if (h.z > p.z + 3 * Z_SCALE || h.z < p.z - 30 * Z_SCALE) continue;
      hz.push({ ...h, vx, vz });
    }
    for (const k of last.keys()) if (!seen.has(k)) last.delete(k);

    // Railroad crossings: brake while a lowered gate would still be down when
    // we reach the tracks.
    for (const c of v.trains) {
      const dz = p.z - c.railZ;
      if (c.state === 'down' && dz > 0 && dz < 16 * Z_SCALE) {
        const travel = (dz - 2.2) / Math.max(v.speed, 0.1);
        if (travel < 3.8 - c.t + 0.4) out.brake = true;
      }
    }
    const fwd = out.brake ? v.speed * 0.12 : v.speed;

    // Desired lane: crate when low on ammo, else line up on the next porch.
    let desired = p.x;
    let goal = null;
    const crate = v.crates
      .filter((c) => c.z < p.z - 0.5 && c.z > p.z - 30 * Z_SCALE)
      .sort((a, b) => b.z - a.z)[0];
    if (crate && (v.ammo === 0 || (v.ammo <= 1 && crate.z > p.z - 18 * Z_SCALE))) {
      desired = crate.x;
      goal = 'crate';
    } else if (v.ammo > 0) {
      let best = null;
      for (const h of v.houses) {
        if (!h.deliverable || h.used || targeted.has(h.ref)) continue;
        const side = v.deliverSide || h.side;
        const landZ = p.z - v.lead;
        const ahead = landZ - h.porch.z; // >0: porch still ahead of the landing point
        if (ahead < -v.catchRadius * 0.6 * Z_SCALE || ahead > 30 * Z_SCALE) continue;
        const x = clamp(h.porch.x - side * v.reach, -v.laneHalf + 0.05, v.laneHalf - 0.05);
        const tArrive = Math.max(0, ahead) / Math.max(fwd, 0.1);
        const tLat = Math.abs(x - p.x) / (STEER_RATE * 0.8);
        if (tLat > tArrive + 0.25) continue; // can't get there in time
        const score = ahead / Z_SCALE + Math.abs(x - p.x) * 0.3;
        if (!best || score < best.score) best = { score, x };
      }
      if (best) {
        desired = best.x;
        goal = 'porch';
      } else if (crate && v.ammo <= 2) {
        desired = crate.x;
        goal = 'crate';
      }
    }

    // Choose the safest lane near the desired one.
    const L = v.laneHalf;
    const cands = [desired];
    for (let x = -L; x <= L + 1e-6; x += 0.2) cands.push(x);
    let bestX = desired;
    let bestCost = Infinity;
    for (const cx0 of cands) {
      const cx = clamp(cx0, -L, L);
      const cost = laneRisk(cx, p, fwd, hz) + Math.abs(cx - desired) * (goal ? 3 : 0.5) + Math.abs(cx - p.x) * 0.05;
      if (cost < bestCost) {
        bestCost = cost;
        bestX = cx;
      }
    }
    let steer = clamp((bestX - p.x) / (STEER_RATE * dt), -1, 1);
    if (Math.abs(steer) < 1e-4) steer = 0;

    // Throw when the game's own landing test says porch or mailbox.
    if (v.ammo > 0 && cooldown <= 0) {
      const signs = v.deliverSide ? [v.deliverSide] : [Math.sign(steer) || 1, -(Math.sign(steer) || 1)];
      for (const s of signs) {
        const hit = v.landing(s);
        const ok = hit.result === 'perfect' || hit.result === 'bonus';
        if (!ok || (hit.ref && targeted.has(hit.ref))) continue;
        // The game's test passes anywhere inside the catch radius, but the
        // real landing drifts a few cm from the prediction: wait until the
        // landing point is well inside, or as close as it is going to get.
        const prev = hit.ref ? lastDist.get(hit.ref) : null;
        if (hit.ref) lastDist.set(hit.ref, hit.dist);
        const good =
          hit.result === 'bonus' || hit.dist == null || hit.dist < v.catchRadius * 0.55 || (prev != null && hit.dist > prev && prev < v.catchRadius * 0.85);
        if (good) {
          out.throw = true;
          if (hit.ref) targeted.add(hit.ref);
          cooldown = 0.12;
          // The throw side follows the steer sign (0 counts as right).
          if (!v.deliverSide && (Math.sign(steer) || 1) !== s) steer = s * 1e-3;
          break;
        }
      }
    }

    // Light boost when the road ahead is clear and we're not lining up a shot.
    const clear = hz.every((h) => (WEIGHT[h.kind] ?? 1) === 0 || h.z < p.z - 22 * Z_SCALE);
    out.boost = !out.brake && clear && goal !== 'porch' && v.stamina > 0.5;

    // Mirrored-controls levels flip the input; feed the inverse.
    out.steer = v.invert ? -steer : steer;
    return out;
  };
}
