// Parked nose-out in a driveway. Well before it moves it wakes up: headlights
// on, amber hazard lamps and indicator flashing, and a pulsing amber cue on
// the road where it is about to come out. Then it pulls out and barrels the
// WRONG WAY down the street straight at you. You don't survive a Cybertruck.
//
// It parks on a real driveway (read from the street at spawn time, never a
// fixed offset), nose on the kerb-cut apron, and its wheels stay on the
// surface under them the whole way: each axle follows the ground it is on
// (driveway concrete, the kerb-cut ramp, the road), so it pitches nose-down
// as it rolls off the kerb instead of floating.
//
// Timings (unchanged from the tuned game): it starts pulling out when the
// rider is TRIGGER away, on the old lateral path x(t) = 1.8 + 3.4·e^(−3t)
// from x = 5.2 (it starts `lead` s earlier from where it parks so that path
// is the same), accelerates at ACCEL up to VMAX. The telegraph (TELE s)
// comes on before that, also while it is still dormant, so it is never
// shorter than TELE at the rider's current speed.
import { SEGMENT, Z_SCALE } from '../../world/layout.js';
import { RIDER_R } from './lib/collide.js';
import { fxOf, riderSpeed, telegraph } from './lib/ctx.js';
import { RING, SPOT } from './lib/decals.js';
import { driveSurfaceY, drivewayNear, drivewaysNear } from './lib/driveway.js';
import { LIGHT } from './lib/lamps.js';
import { makeDriver } from './lib/traffic.js';
import { rigVehicle } from './lib/vehicle.js';

const TRIGGER = 18 * Z_SCALE; // pulls out when the rider is this close (unchanged)
// Where it drives: its centre this far out. Half-width 0.95 + the rider's
// 0.35 leaves a 0.6 m rideable band along that kerb (lane edge 3.2) and the
// whole other half of the road (it was 1.8: 0.1 m, no room on the kerb side).
const LANE = 1.3;
const OLD_PARK = 5.2;
const TELE = 1.7; // s of lights + flashers + ground cue before it moves (>= 1.5 s)
const ACCEL = 7 * Z_SCALE; // unchanged
const VMAX = 9 * Z_SCALE; // unchanged

// Where it parks: its centre this far from the street's centre line (nose +
// the rider's pad just outside the ride lane), and how far back it reaches.
const parkOf = (hl) => Math.max(OLD_PARK, 3.25 + RIDER_R + hl);
const sizeOf = (ctx) => ctx.assets.info?.('veh_cyber')?.size ?? [1.9, 1.7, 5.08];

export default {
  id: 'cybertruck',
  label: 'CYBERTRUCK!',
  model: 'veh_cyber',
  radius: 1.2, // legacy circle (the autopilot's estimate); collision is the box
  collide: 'box',
  parked: true, // kept out of the stop zone before a rail crossing (Hazards)
  order: 90,
  visibleAhead: 135,
  damage: { fatal: true, cost: 50, label: 'TOTALED BY CYBERTRUCK' },
  // At planning time: move onto the nearest driveway (either side, within a
  // slot) long enough for it; Hazards moves the trigger line with it.
  place(at, ctx, claims) {
    const hl = sizeOf(ctx)[2] / 2;
    const need = parkOf(hl) + hl;
    let best = null;
    for (const side of [at.side, -at.side]) {
      for (const d of drivewaysNear(ctx, at.z, side, { maxDz: 2 * SEGMENT, clearTo: need })) {
        const key = `${side}:${Math.round(d.z)}`;
        if (claims?.has(key)) continue;
        const score = d.score + (side === at.side ? 0 : 4);
        if (!best || score < best.score) best = { z: d.z, side, key, score };
      }
    }
    if (!best) return null;
    claims?.add(best.key);
    return { z: best.z, side: best.side, drive: true, claim: best.key };
  },
  spawn(ctx, at) {
    const { side } = at;
    const mesh = ctx.assets.instance(this.model);
    mesh.rotation.order = 'YXZ'; // heading, then pitch over the kerb
    const size = sizeOf(ctx);
    const hw = size[0] / 2;
    const hl = size[2] / 2;
    // Parked so its nose (+ the rider's pad) stays outside the ride lane (±3.2).
    const park = parkOf(hl);
    // The old pull-out closed (1 − 3·dt) of the gap per frame; at 60 fps that is
    // e^(−3.077 t): this is how much earlier it must start from `park`.
    const lead = Math.log((park - LANE) / (OLD_PARK - LANE)) / 3.077; // s earlier than the old trigger
    // On a driveway near the planned spot (whose length fits the truck).
    const drive = at.drive ? null : drivewayNear(ctx, at.z, side, { maxDz: 7.5, clearTo: park + hl });
    const z = drive ? drive.z : at.z;
    mesh.position.set(side * park, 0, z);
    mesh.rotation.y = -side * (Math.PI / 2); // parked, nose toward the street
    ctx.root.add(mesh);
    const fx = fxOf(ctx);
    const rig = rigVehicle(mesh, fx);
    const driver = makeDriver();
    const q = { hazards: fx.hazards, trains: fx.trains, self: mesh, laneX: 0, z: 0, dir: 1, hw, hl, vNom: VMAX, canBrake: true };

    // Axles (model-local z) for the ground follow; placeholder: ±1.5.
    const fzs = rig.wheels.filter((w) => w.front).map((w) => w.node.position.z);
    const rzs = rig.wheels.filter((w) => !w.front).map((w) => w.node.position.z);
    const axF = fzs.length ? fzs.reduce((a, b) => a + b, 0) / fzs.length : 1.5;
    const axR = rzs.length ? rzs.reduce((a, b) => a + b, 0) / rzs.length : -1.5;
    const wb = Math.max(0.5, axF - axR);
    const ground = () => {
      const yaw = mesh.rotation.y;
      const sx = Math.sin(yaw);
      const yF = driveSurfaceY(mesh.position.x + sx * axF);
      const yR = driveSurfaceY(mesh.position.x + sx * axR);
      const pitch = Math.asin(Math.max(-0.3, Math.min(0.3, (yR - yF) / wb))); // + = nose down
      mesh.rotation.x = pitch;
      // Origin between the axles on the line joining the two contact points.
      mesh.position.y = yR + ((yF - yR) * -axR) / wb;
    };
    ground();

    // Telegraph: big amber hazard lamps on the front corners and a pulsing
    // ring on the road where it will come out (both read at night, in rain
    // and in daylight). The headlights' own pool lights the road at night.
    const anchors = mesh.userData.gb?.anchors ?? {};
    const hL = anchors.headlight_L;
    const hR = anchors.headlight_R;
    const lampY = (hL?.y ?? 0.8) + 0.12;
    const lampZ = (hL?.z ?? hl) + 0.02;
    const lampX = Math.abs(hL?.x ?? hR?.x ?? hw * 0.75) + 0.08;
    const beacons = fx.glow
      ? [fx.glow.add(mesh, lampX, lampY, lampZ, LIGHT.amber, 1.5, 0), fx.glow.add(mesh, -lampX, lampY, lampZ, LIGHT.amber, 1.5, 0)]
      : [];
    // A filled amber patch across the lane it will take, with a bright rim.
    const cues = fx.decals
      ? [
          fx.decals.add({ follow: mesh, y: 0.03, w: 3.0, d: 4.2, color: LIGHT.amber, a: 0, shape: SPOT }),
          fx.decals.add({ follow: mesh, y: 0.032, w: 3.6, d: 5.0, color: LIGHT.amber, a: 0, shape: RING }),
        ]
      : [];

    let state = 'parked';
    let vz = 0;
    let warned = false;
    let t = 0;
    const indicate = side > 0 ? 'L' : 'R'; // turning toward oncoming (+Z) from a nose-out park
    const warnAt = (c) => TRIGGER + riderSpeed(c) * (lead + TELE);
    const warn = (c) => {
      if (warned) return;
      warned = true;
      t = 0;
      telegraph(c, 'cybertruck', mesh.position, side, lead + TELE);
    };
    // Lamps, cue and rig for this frame.
    const present = (dt, c) => {
      t += dt;
      const on = warned && state !== 'driving';
      // The amber lamps keep flashing until it has passed the rider, so on
      // arrival (at night, in rain) it never reads as just another pair of
      // headlights.
      const passed = c && mesh.position.z - c.rider.position.z > hl + 1;
      const lamps = warned && !passed;
      const blink = (t % 0.5) < 0.3 ? 1 : 0.12;
      for (const b of beacons) b.k = lamps ? 2 * blink : 0;
      for (let i = 0; i < cues.length; i++) {
        // Where it will come out: across the lane, just upstream of its nose.
        const cue = cues[i];
        cue.dx = -side * (Math.abs(mesh.position.x) - (LANE + 0.4));
        cue.dz = 1.4;
        cue.a = on ? (i ? 1 : 0.42 + 0.22 * Math.sin(t * 12.5)) : 0;
      }
      rig.update(dt, {
        lights: warned ? 1 : 0,
        indicate: on ? indicate : lamps ? 'both' : null,
        brake: state === 'driving' && driver.k < 0.9 ? 1 : 0,
      });
    };
    return {
      mesh,
      rig, // Hazards drives the lights once it has crashed
      dormant(dt, c) {
        if (mesh.position.z - c.rider.position.z > -warnAt(c)) warn(c);
        present(dt, c);
      },
      update(dt, c) {
        const dz = mesh.position.z - c.rider.position.z; // <0 = ahead
        if (state === 'parked') {
          if (dz > -warnAt(c)) warn(c);
          if (dz > -(TRIGGER + riderSpeed(c) * lead)) state = 'pulling';
        }
        if (state === 'pulling') {
          // Same approach to the lane as before (lerp 3·dt per frame); the
          // heading follows the old 4·dt turn as a function of x.
          const x = Math.abs(mesh.position.x);
          const nx = LANE + (x - LANE) * Math.max(0, 1 - 3 * dt);
          mesh.position.x = side * nx;
          const f = Math.min(1, Math.pow(Math.max(0, nx - LANE) / (OLD_PARK - LANE), 4 / 3));
          mesh.rotation.y = -side * (Math.PI / 2) * f;
          if (Math.abs(nx - LANE) < 0.25) {
            state = 'driving';
            q.laneX = mesh.position.x;
          }
        } else if (state === 'driving') {
          q.z = mesh.position.z;
          driver.update(dt, q);
          vz = Math.min(vz + ACCEL * dt, VMAX) * Math.min(1, driver.k + 0.001); // accelerate toward the player (+z)
          mesh.position.z += vz * dt;
          mesh.position.x = q.laneX + driver.offset;
          mesh.rotation.y = 0;
        }
        ground();
        present(dt, c);
      },
    };
  },
};
