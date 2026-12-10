// Hazards: plans hazard instances far ahead of the rider, shows them early in
// a harmless "dormant" pose (parked, idling, approaching out of the fog), and
// switches each one to its hand-tuned behaviour at exactly the distance it
// used to pop into existence (def.activateDz, default 30·Z_SCALE m), so the
// time the player has to react once it acts is unchanged. Active instances
// are ticked and culled on the engine Spawner, collide (spheres for small
// things, oriented boxes for vehicles), and pay a near miss when slipped past.
// The hazard kinds live one-per-file in ./hazards/ (auto-registered).
import { EV } from '../core/events.js';
import { Spawner } from '../engine/Spawner.js';
import { disposeObject3D } from '../engine/dispose.js';
import { LANE_HALF, ROAD_HALF, SEGMENT, Z_SCALE } from '../world/layout.js';
import { HAZARDS, HAZARD_KINDS_ALL } from './hazards/index.js';
import { RIDER_HALF_LEN, RIDER_R, boxGap, footprint, halfX, halfZ } from './hazards/lib/collide.js';
import { DecalField } from './hazards/lib/decals.js';
import { refreshEnv } from './hazards/lib/env.js';
import { GlowField } from './hazards/lib/glow.js';

import { ACT } from './hazards/lib/ctx.js';

export const ACTIVATE_DZ = ACT; // hazards used to appear (and act) this far ahead
const VISIBLE_AHEAD = 120; // default: a hazard is in the world (dormant) from this far ahead
const PLAN_LOOK = 260; // trigger lines are planned this far ahead of the rider
const HIT_PAD = 0.7; // rider radius added to every point hazard's radius
const BAND_HALF = 0.7; // half-depth of full-width (band) hazards (matches the model, not scaled)
const CULL_BEHIND = 12 * Z_SCALE; // hazards are dropped this far behind the rider
const NEAR_MARGIN = 0.6; // a pass this close (m of clear air) without a hit is a near miss
const RAIL_CLEAR = 9; // keep hazards (and their approach runs) this far from a railway
const STOP_ZONE = 25; // m before a crossing kept free of parked vehicles (def.parked)
const SAFE_START = 15; // s: no fatal hazard reaches the rider this early in a shift
const RADIUS_SLACK = 0; // extra on box hazards' equivalent radius (see _equivalentRadii)
// Vehicle contact: the two bodies always end up apart. The rider is shoved
// sideways off the vehicle (and held back while its nose is against it); the
// vehicle brakes to a stop with its hazard flashers on, deflecting away.
const CONTACT_GAP = 0.06; // m of air left between rider and vehicle after a contact
const SHOVE_V = 3.2; // m/s sideways the impact gives the rider (decays)
const SHOVE_DECAY = 7; // 1/s
const SHOVE_MAX = 4.5; // never search further than this for clear air
const DIRS = [[1, 0], [0.8, 0.6], [0.45, 0.9], [0, 1]]; // (side, back) push-out directions
const DIRS_BACK = [[0, 1], [0.3, 0.95]]; // knocked down: no sideways shove
const CRASH_STOP = 5.5; // 1/s: how fast a hit vehicle sheds its speed
const DEFLECT_V = 1.6; // m/s sideways, away from the rider, at contact

export class Hazards {
  // ctx = { root, assets, bus, time, rider, street, level, world }
  constructor(ctx, session) {
    this.ctx = ctx;
    this.session = session;
    this.spawner = null;
    this.kinds = HAZARD_KINDS_ALL;
    this.enabled = true;
    this.pending = []; // planned, not yet active: { def, at, triggerZ, item }
    this.live = []; // every instance in the world (active + dormant), for traffic queries
    this.glow = new GlowField(192).attach(ctx.root);
    this.decals = new DecalField(64).attach(ctx.root);
    this._seq = 0;
    this._claims = new Set(); // street spots taken by planned hazards (def.place)
  }

  /** Active hazards (the ones that act and collide). */
  get items() {
    return this.spawner ? this.spawner.items : [];
  }

  begin(kinds) {
    this.reset();
    this.kinds = kinds && kinds.length ? kinds.filter((k) => HAZARDS[k]) : HAZARD_KINDS_ALL;
    this.enabled = true;
    this._seq = 0;
    this._claims.clear();
    this.nextTrigger = -SEGMENT * 0.8; // first hazard acts early in the run
    this.spawner = new Spawner({
      root: this.ctx.root,
      firstZ: -Infinity, // planning is ours; the Spawner only ticks and culls
      cullMargin: CULL_BEHIND,
      cadence: () => SEGMENT,
      spawn: () => null,
    });
    this.glow.attach(this.ctx.root);
    this.decals.attach(this.ctx.root);
  }

  // Cadence and the deterministic kind/side picks are keyed on the toy-scale
  // distance at the trigger line, so the plan does not depend on frame timing.
  _plan(triggerZ) {
    const dist = -triggerZ / Z_SCALE;
    const kinds = this.kinds;
    // Keyed on the plan's own sequence number and the distance only — never
    // on how many hazards happen to be acting right now — so a level's
    // hazards are the same for every rider, whatever their pace.
    this._seq++;
    let kind = kinds[(this._seq + Math.round(dist)) % kinds.length];
    // No one-hit kill in the opening seconds of a shift: a fatal kind planned
    // to matter within SAFE_START s (at base speed) gives way to the next
    // non-fatal kind in the roster.
    const v = Math.max(1, this.ctx.rider?.baseSpeed || 1);
    if (HAZARDS[kind].damage?.fatal && (-triggerZ + (HAZARDS[kind].activateDz ?? ACTIVATE_DZ)) / v < SAFE_START) {
      for (let k = 1; k < kinds.length; k++) {
        const alt = kinds[(this._seq + Math.round(dist) + k) % kinds.length];
        if (!HAZARDS[alt].damage?.fatal) {
          kind = alt;
          break;
        }
      }
      if (HAZARDS[kind].damage?.fatal) return;
    }
    const def = HAZARDS[kind];
    const at = { z: triggerZ - (def.activateDz ?? ACTIVATE_DZ), side: dist % 2 < 1 ? -1 : 1, dist };
    // A definition may move its spot to where it belongs in the street (the
    // cyber-pickup onto a real driveway); the trigger line moves with it, so
    // its activation distance is unchanged.
    const placed = def.place?.(at, this.ctx, this._claims);
    if (placed) {
      triggerZ += placed.z - at.z;
      Object.assign(at, placed);
    }
    // Nothing parks, waits or approaches across a railway crossing.
    const [z0, z1] = def.span ? def.span(at, this.ctx) : [at.z - 6, at.z + 6];
    const trains = this.ctx.world?.trains;
    if (trains?.railBetween?.(Math.min(z0, z1) - RAIL_CLEAR, Math.max(z0, z1) + RAIL_CLEAR) != null) return;
    // Nothing parks in the stop zone before a crossing (the rider waits at
    // the gates there; a parked van filled the view): the rails may not lie
    // within STOP_ZONE m beyond (−z of) a parked / lane-blocking vehicle.
    if (def.parked && trains?.railBetween?.(Math.min(z0, z1) - STOP_ZONE, Math.max(z0, z1)) != null) return;
    this.pending.push({ def, at, triggerZ, item: null });
  }

  _make(kind, at) {
    const def = HAZARDS[kind];
    if (!def) throw new Error(`unknown hazard: ${kind}`);
    const inst = def.spawn(this.ctx, at);
    const ctx = this.ctx;
    const box = inst.box ?? (def.collide === 'box' ? footprint(ctx.assets, def.model) : null);
    return {
      def,
      kind: def.id,
      label: def.label,
      mesh: inst.mesh,
      extra: inst.extra,
      radius: inst.radius ?? def.radius,
      solidR: inst.solidR,
      box,
      inst,
      onHit: inst.onHit,
      hit: false,
      active: false,
      nearGap: Infinity,
      nearDone: false,
      contact: null, // set when a vehicle (box) hazard touched the rider
      update(dt) {
        if (this.contact) crashTick(this, dt);
        else inst.update(dt, ctx);
      },
    };
  }

  _activate(item) {
    item.active = true;
    this._activating = item;
    try {
      item.inst.activate?.(this.ctx);
    } finally {
      this._activating = null;
    }
  }

  // Add a hazard straight into the live stream, active (the drone drops
  // `package` this way; the harness spawns with it). `at` defaults to the
  // usual activation point ahead of the rider.
  spawn(kind, at = this._defaultAt()) {
    const item = this._make(kind, { ...this._defaultAt(), ...at });
    this._activate(item);
    this.spawner.items.push(item);
    return item;
  }

  _defaultAt() {
    const r = this.ctx.rider;
    const dist = r.distance / Z_SCALE;
    return { z: r.position.z - ACTIVATE_DZ, side: dist % 2 < 1 ? -1 : 1, dist };
  }

  /**
   * Emit `hazard:telegraph` (helper for the definitions). The payload also
   * carries `rank` (3 fatal, 2 knockdown, 1 damage, 0 harmless: the HUD keeps
   * the most dangerous warnings) and `ref`, the hazard's live Object3D (the
   * HUD keeps the warning up until it has passed the rider).
   */
  telegraph(kind, at, side = 0, lead = null, extra = null) {
    const item = this._itemAt(at);
    const d = (item?.def ?? HAZARDS[kind])?.damage || {};
    const rank = d.fatal ? 3 : d.knockdown ? 2 : d.harmless ? 0 : 1;
    this.ctx.bus.emit(EV.HAZARD_TELEGRAPH, {
      kind,
      at: at?.clone?.() ?? at,
      side,
      lead: lead == null ? null : +lead.toFixed(2),
      rank,
      ref: item?.mesh ?? null,
      ...extra,
    });
  }

  // The live or dormant item a telegraph's position belongs to.
  _itemAt(at) {
    const owns = (it) => it && (it.mesh.position === at || it.extra?.some?.((o) => o.position === at));
    for (const it of this.spawner?.items ?? []) if (owns(it)) return it;
    for (const p of this.pending) if (owns(p.item)) return p.item;
    return this._activating ?? null;
  }

  // Speed multiplier from slow-zone hazards (Karen) around `pos`. The zone is
  // stretched along Z by Z_SCALE so the time spent slowed in it is unchanged.
  slowFactor(pos) {
    let factor = 1;
    for (const hz of this.items) {
      if (hz.def.slow == null) continue;
      const c = hz.mesh.position;
      const d = Math.hypot(c.x - pos.x, c.y - pos.y, (c.z - pos.z) / Z_SCALE);
      if (d < hz.radius) factor = Math.min(factor, hz.def.slow);
    }
    return factor;
  }

  update(dt) {
    const ctx = this.ctx;
    refreshEnv(ctx.world);
    const pz = ctx.rider.position.z;
    // The harness may switch hazards off or change the roster right after
    // begin(): forget whatever was planned (but not yet acting) and re-plan.
    if (this.pending.length && (!this.enabled || this.kinds !== this._planKinds)) {
      this.nextTrigger = this.pending[0].triggerZ;
      this._seq -= this.pending.length;
      for (const p of this.pending) {
        this._drop(p.item);
        if (p.at.claim) this._claims.delete(p.at.claim);
      }
      this.pending.length = 0;
    }
    this._planKinds = this.kinds;
    if (this.enabled && this.spawner) {
      while (pz - PLAN_LOOK < this.nextTrigger) {
        const dist = -this.nextTrigger / Z_SCALE;
        this._plan(this.nextTrigger);
        // Denser, constant threat: a hazard roughly every ~1 house row.
        this.nextTrigger -= SEGMENT * (0.85 + Math.abs((dist * 0.0007) % 0.7));
      }
    }
    // Planned -> dormant (in the world, harmless) -> active.
    const P = this.pending;
    let w = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (p.visible == null) {
        const v = p.def.visibleAhead;
        p.visible = typeof v === 'function' ? v(ctx, p.at) : (v ?? VISIBLE_AHEAD);
      }
      if (!p.item && pz - p.at.z < p.visible) p.item = this._make(p.def.id, p.at);
      if (pz < p.triggerZ) {
        if (!p.item) p.item = this._make(p.def.id, p.at);
        this._activate(p.item);
        this.spawner.items.push(p.item);
        continue;
      }
      if (p.item) p.item.inst.dormant?.(dt, ctx, pz - p.triggerZ);
      P[w++] = p;
    }
    P.length = w;
    this._gatherLive();
    this.spawner?.update(dt, pz);
    this._collide();
    this._contacts(dt);
    this._equivalentRadii(dt);
    this.glow.update();
    this.decals.update();
  }

  _gatherLive() {
    const L = this.live;
    L.length = 0;
    for (const it of this.items) L.push(it);
    for (const p of this.pending) if (p.item) L.push(p.item);
  }

  // Each hazard collides at most once (hz.hit). Misses within NEAR_MARGIN
  // pay a near miss once the hazard is behind the rider.
  _collide() {
    if (!this.spawner) return;
    const pp = this.ctx.rider.position;
    const down = this.ctx.rider.down;
    for (const hz of this.spawner.items) {
      if (hz.hit) continue;
      const m = hz.mesh.position;
      const mode = hz.def.collide || (hz.box ? 'box' : 'point');
      let gap = null;
      let hit = false;
      if (mode === 'band') hit = Math.abs(m.z - pp.z) < BAND_HALF;
      else if (mode === 'point') {
        gap = m.distanceTo(pp) - (hz.radius + HIT_PAD);
        hit = gap < 0;
      } else if (mode === 'box') {
        gap = boxGap(pp.x, pp.z, m.x, m.z, hz.mesh.rotation.y, hz.box.hx, hz.box.hz);
        hit = gap < 0;
      }
      if (hit && hz.inst.harmless?.()) hit = false; // e.g. a drone still climbing in
      if (hit) {
        hz.hit = true;
        hz.onHit?.(this.ctx);
        const outcome = this.session.hazardHit(hz.def, m.clone());
        if (mode === 'box') this._contact(hz, outcome);
        continue;
      }
      if (gap == null || hz.nearDone || hz.def.nearMiss === false || hz.def.damage?.harmless) continue;
      if (!down && gap < hz.nearGap) hz.nearGap = gap;
      const reach = hz.box ? halfZ(hz.mesh.rotation.y, hz.box.hx, hz.box.hz) : hz.radius;
      if (m.z - pp.z > reach + 1.5) {
        hz.nearDone = true;
        if (hz.nearGap < NEAR_MARGIN) this.session.nearMiss?.(hz.kind, m.clone(), +hz.nearGap.toFixed(2));
      }
    }
  }

  // A vehicle touched the rider: from now on it is a crashed car (brakes to a
  // stop, flashers, deflects away) and the two bodies are pushed apart.
  _contact(hz, outcome) {
    const r = this.ctx.rider;
    const p = r.position;
    const m = hz.mesh.position;
    const dt = this.ctx.time?.dt || 1 / 60;
    // Velocity the vehicle had (from last frame's pose, see _equivalentRadii).
    const vx = hz._px == null ? 0 : (m.x - hz._px) / dt;
    const vz = hz._pz == null ? 0 : (m.z - hz._pz) / dt;
    // Shove the rider toward the side with more room beside the vehicle.
    let side = Math.sign(p.x - m.x);
    const hx = halfX(hz.mesh.rotation.y, hz.box.hx, hz.box.hz);
    const roomPlus = LANE_HALF - (m.x + hx);
    const roomMinus = m.x - hx + LANE_HALF;
    if (side === 0 || (side > 0 ? roomPlus : roomMinus) < 0.4) side = roomPlus >= roomMinus ? 1 : -1;
    hz.contact = { t: 0, vx: clampAbs(vx, 25), vz: clampAbs(vz, 25), side, spin: -side * 0.7, dvx: -side * DEFLECT_V, shove: r.down ? 0 : side * SHOVE_V };
    if (outcome === 'fatal') return; // the shift is over; leave the frame as it is
    if (r.down) {
      // Knocked down: no shove (the stun freezes the sim). Back off to clear
      // air now, and let the bike skid only as far as the vehicle allows.
      this._separate(hz, 0, false);
      const k = r._down; // feature-detected (Rider internals): see contractRequests
      if (k && Number.isFinite(k.slide)) {
        const free = this._freeAhead(hz);
        k.slide = Math.max(0, Math.min(k.slide, (free - 0.45) / 1.25));
      }
    } else {
      r.hop?.(2.4); // the jolt of the impact
      this._separate(hz, dt, true);
    }
  }

  // Keep every crashed vehicle and the rider apart: lateral shove (damped),
  // then hold the rider back for whatever overlap is left.
  _contacts(dt) {
    const r = this.ctx.rider;
    if (r.down) return;
    for (const hz of this.items) if (hz.contact) this._separate(hz, dt, true);
  }

  // Push the rider out of the vehicle along the shortest of a few directions
  // (sideways, diagonally back, straight back), after the shove impulse has
  // carried them sideways. Each frame's overlap is the vehicle's own advance,
  // so the correction is a few centimetres, never a jump.
  _separate(hz, dt, lateral) {
    const p = this.ctx.rider.position;
    const m = hz.mesh.position;
    const yaw = hz.mesh.rotation.y;
    const { hx, hz: hzz } = hz.box;
    const c = hz.contact;
    const gap = (x, z) => boxGap(x, z, m.x, m.z, yaw, hx, hzz);
    if (lateral && dt > 0 && Math.abs(c.shove) > 0.05) {
      p.x = Math.max(-LANE_HALF, Math.min(LANE_HALF, p.x + c.shove * dt));
      c.shove *= Math.exp(-SHOVE_DECAY * dt);
    }
    if (gap(p.x, p.z) >= CONTACT_GAP) return;
    const back = m.z < p.z ? 1 : -1; // vehicle ahead: back off toward +z
    let best = null;
    for (const [ux, uz] of lateral ? DIRS : DIRS_BACK) {
      const dx = ux * c.side;
      const dz = uz * back;
      let d = 0;
      while (d < SHOVE_MAX && gap(p.x + dx * d, p.z + dz * d) < CONTACT_GAP) d += 0.01;
      if (Math.abs(p.x + dx * d) > LANE_HALF + 1e-6) continue; // no room that way
      if (!best || d < best.d) best = { d, dx, dz };
    }
    if (!best) {
      // Pinned against the lane edge: hold the rider back, and the vehicle
      // edges away from them.
      let d = 0;
      while (d < SHOVE_MAX && gap(p.x, p.z + back * d) < CONTACT_GAP) d += 0.01;
      best = { d, dx: 0, dz: back };
      const lim = ROAD_HALF + 1.5 - halfX(yaw, hx, hzz);
      m.x = Math.max(-lim, Math.min(lim, m.x - c.side * 2 * (dt || 1 / 60)));
    }
    p.x += best.dx * best.d;
    p.z += best.dz * best.d;
  }

  // Clear distance ahead of the rider (toward -z) before the vehicle.
  _freeAhead(hz) {
    const p = this.ctx.rider.position;
    const m = hz.mesh.position;
    const { hx, hz: hzz } = hz.box;
    let d = 0;
    while (d < 3.5 && boxGap(p.x, p.z - d, m.x, m.z, hz.mesh.rotation.y, hx, hzz) > 0.05) d += 0.05;
    return d >= 3.5 ? Infinity : d;
  }

  // Box hazards also carry `radius`: the sphere a circle-based reader (the
  // harness autopilot, Debug's view) should treat them as: the distance to the
  // edge of the box-plus-rider region in the direction of closest approach of
  // their relative motion (the current direction once they separate), plus a
  // little slack — so a car reads as wide as it is when you are about to pass
  // it, and as long as it is when you are behind or ahead of it.
  _equivalentRadii(dt) {
    const r = this.ctx.rider;
    const p = r.position;
    const vrz = -(r.speed || 0);
    for (const hz of this.items) {
      if (!hz.box) continue;
      const m = hz.mesh.position;
      const vx = hz._px == null || dt <= 0 ? 0 : (m.x - hz._px) / dt;
      const vz = hz._pz == null || dt <= 0 ? 0 : (m.z - hz._pz) / dt;
      hz._px = m.x;
      hz._pz = m.z;
      const yaw = hz.mesh.rotation.y;
      const HX = halfX(yaw, hz.box.hx, hz.box.hz) + RIDER_R;
      const HZ = halfZ(yaw, hz.box.hx, hz.box.hz) + RIDER_R + RIDER_HALF_LEN;
      const rx = p.x - m.x;
      const rz = p.z - m.z;
      const wx = -vx;
      const wz = vrz - vz;
      const ww = wx * wx + wz * wz;
      const ts = ww > 1e-6 ? Math.max(0, -(rx * wx + rz * wz) / ww) : 0;
      const cx = rx + wx * ts;
      const cz = rz + wz * ts;
      const len = Math.hypot(cx, cz);
      const ux = len > 1e-3 ? Math.abs(cx) / len : 1;
      const uz = len > 1e-3 ? Math.abs(cz) / len : 0;
      const edge = Math.min(ux > 1e-4 ? HX / ux : Infinity, uz > 1e-4 ? HZ / uz : Infinity);
      const d = hz.def.damage || {};
      hz.radius = Math.max(0.2, edge - HIT_PAD + RADIUS_SLACK + (d.fatal ? 0.6 : d.knockdown ? 0.3 : 0));
    }
  }

  _drop(item) {
    if (!item) return;
    for (const o of [item.mesh, ...(item.extra || [])]) {
      o.removeFromParent();
      disposeObject3D(o);
    }
  }

  // Debug/harness: clear the stream and restart planning just ahead of `z`.
  teleport(z) {
    this.spawner?.clear();
    for (const p of this.pending) this._drop(p.item);
    this.pending.length = 0;
    this.live.length = 0;
    this._claims.clear();
    this.nextTrigger = z - SEGMENT * 0.8;
  }

  reset() {
    this.spawner?.clear();
    for (const p of this.pending) this._drop(p.item);
    this.pending.length = 0;
    this.live.length = 0;
    this.glow.clear();
    this.decals.clear();
  }

  dispose() {
    this.reset();
    this.spawner = null;
    this.glow.dispose();
    this.decals.dispose();
  }
}

const clampAbs = (v, a) => Math.max(-a, Math.min(a, v));

// A crashed vehicle: sheds its speed, swings a little away from the rider and
// sits with its flashers and brake lights on until it is culled behind.
function crashTick(item, dt) {
  const c = item.contact;
  const m = item.mesh;
  c.t += dt;
  const k = Math.exp(-CRASH_STOP * dt);
  c.vx *= k;
  c.vz *= k;
  c.dvx *= Math.exp(-4 * dt);
  c.spin *= Math.exp(-4 * dt);
  m.position.x += (c.vx + c.dvx) * dt;
  m.position.z += c.vz * dt;
  m.rotation.y += c.spin * dt;
  const lim = ROAD_HALF + 1.5 - halfX(m.rotation.y, item.box?.hx ?? 1, item.box?.hz ?? 2);
  m.position.x = Math.max(-lim, Math.min(lim, m.position.x));
  item.inst.rig?.update(dt, { lights: 1, brake: 1, indicate: 'both' });
}
