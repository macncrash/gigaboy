// Test autopilot for the harness (harness/dev builds only — imported solely by
// core/Debug.js). It plays through a read-only "view" of the game supplied by
// Debug, so it does not depend on how gameplay code is organised:
//
//   view = { p:{x,y,z}, speed, ammo, knockedDown, invert, deliverSide, reach,
//            lead, catchRadius, laneHalf,
//            houses:[{ref, side, porch:{x,z}, used, deliverable}],
//            landing(sign) -> {result, ref}   // the game's own landing test
//            hazards:[{ref, kind, x, y, z, radius}],   (ref = the live hazard item:
//                                                         vehicles carry ref.box + ref.mesh.rotation)
//            crates:[{x, y, z}], trains:[{railZ, state, t}] }
//
// Strategy: steer so the predicted landing point sits on the next deliverable
// porch (or onto a restock crate when ammo runs low), throw only when the
// game's landing test says porch/mailbox, veto lanes a short forward
// simulation says will collide with a hazard, and brake for lowered crossings.

import { Z_SCALE } from '../world/layout.js';
import { boxGap } from '../gameplay/hazards/lib/collide.js';

const STEER_RATE = 7; // lateral units/s at full steer (matches the rider)
const HIT_PAD = 0.7; // rider collision pad added to every hazard radius
const HORIZON = 1.5; // seconds of look-ahead for collision checks
const SIM_DT = 0.05;
// Sample times: every frame for the first 0.3 s (closing speeds reach
// ~20 m/s, a 0.05 s step would skip a whole car width), then every SIM_DT.
const SAMPLES = [];
for (let t = 0; t < 0.3 - 1e-6; t += 1 / 60) SAMPLES.push([t, 1 / 60]);
for (let t = 0.3; t <= HORIZON + 1e-6; t += SIM_DT) SAMPLES.push([t, SIM_DT]);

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
      // The sedan's weave advances with its own progress (it stops weaving
      // when it brakes): scale the rate by how fast it is coming.
      const k = h.kind === 'sedan' ? clamp(vz / (5 * Z_SCALE), 0, 1) : 1;
      if (k < 0.08) return { x: h.x, y: h.y, z, yaw: h.ref?.mesh?.rotation.y };
      const w = (h.kind === 'ring' ? 3 : 1.6) * k;
      const phi = Math.atan2(clamp(h.x / A, -1, 1), vx / (A * w));
      x = A * Math.sin(phi + w * t);
      if (h.kind === 'sedan') return { x, y: h.y, z, yaw: 0.25 * Math.cos(phi + w * t) }; // nose into the weave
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
      // Vehicles collide as their real oriented box against the rider's
      // capsule (the game's own test), so they need less slack than the
      // sphere estimate everything else gets.
      const box = h.ref?.box && !h.ref.contact ? h.ref.box : null;
      const margin = box ? (w >= 1e5 ? 0.12 : 0.1) : w >= 1e5 ? 0.5 : 0.3;
      const yaw = box ? h.ref.mesh.rotation.y : 0;
      const pad = h.radius + HIT_PAD + margin;
      for (const [t, sdt] of SAMPLES) {
        const dx = cx - p.x;
        const rx = p.x + Math.sign(dx) * Math.min(Math.abs(dx), STEER_RATE * 0.85 * t);
        // Steering costs forward speed in the game (1 − 0.45·|steer|): while
        // still moving across, the rider is slower than `fwd`.
        const tLat = Math.min(t, Math.abs(dx) / (STEER_RATE * 0.85));
        const rz = p.z - fwd * (t - tLat * 0.45);
        const q = predict(h, h.vx, h.vz, t, p);
        // Penetration-weighted, so a lane that is already tight still
        // prefers moving away over moving closer.
        let pen;
        if (box) {
          // The further ahead, the less sure the prediction — mostly for
          // things moving sideways (a weave, a pull-out): widen the margin.
          const m = margin + t * (0.05 + Math.min(0.35, 0.12 * Math.abs(h.vx)) + (h.kind === 'sedan' ? 0.25 : 0));
          pen = (m - boxGap(rx, rz, q.x, q.z, q.yaw ?? yaw, box.hx, box.hz)) / m;
        }
        else pen = (pad - Math.hypot(rx - q.x, p.y - q.y, rz - q.z)) / pad;
        if (pen > 0) risk += w * (1 + pen) * (HORIZON + 0.2 - t) * sdt;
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
    if (crate && (v.ammo === 0 || (v.ammo <= 2 && crate.z > p.z - 18 * Z_SCALE))) {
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
    const pick = (speed) => {
      let best = { x: desired, cost: Infinity, risk: Infinity };
      for (const cx0 of cands) {
        const cx = clamp(cx0, -L, L);
        const risk = laneRisk(cx, p, speed, hz);
        const cost = risk + Math.abs(cx - desired) * (goal ? 3 : 0.5) + Math.abs(cx - p.x) * 0.05;
        if (cost < best.cost) best = { x: cx, cost, risk };
      }
      return best;
    };
    let choice = pick(fwd);
    // No safe lane at speed: a human would brake. Do so if braking (and
    // whatever lane goes with it) is safer.
    if (!out.brake && choice.risk > 50) {
      const slow = pick(fwd * 0.12);
      if (slow.risk < choice.risk * 0.5) {
        choice = slow;
        out.brake = true;
      }
    }
    const bestX = choice.x;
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
          if (!v.deliverSide && Math.sign(steer) !== s) steer = s * 1e-3;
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
