// Pickups: restock crates (refill ammo) and timed power-up tokens. Each is
// planned ahead and floats in the world (bobbing, spinning, a coloured glow
// on the road under it) from ~100 m out, but only becomes collectable — and
// visible to the magnet — at the distance it used to pop into existence, so
// the pickup pattern and pace are unchanged. Collection calls into Session
// and leaves a short burst (ring + flash) where it was; the Magnet power-up
// shows its reach as a ring round the rider and eases nearby crates in.
import { hashRand } from '../core/Rng.js';
import { POWERUP_IDS } from '../data/powerups.js';
import { Spawner } from '../engine/Spawner.js';
import { disposeObject3D } from '../engine/dispose.js';
import { paletteColor } from '../render/MaterialLibrary.js';
import { LANE_HALF, SEGMENT, Z_SCALE } from '../world/layout.js';
import { DecalField, DISC, RING } from './hazards/lib/decals.js';
import { env } from './hazards/lib/env.js';
import { GlowField } from './hazards/lib/glow.js';

const CRATE_R = 0.95;
const TOKEN_R = 1.1;
const MAGNET_RANGE = 3.4; // stretched along Z by Z_SCALE (see _magnetPull)
// The crate model is a 0.6 m cube; full size it filled the chase camera's
// foreground like a placeholder box as the rider rolled through it. Drawn at
// 70 % it reads as a parcel. (Height and pickup radius are unchanged, so the
// reach is exactly what it was.)
const CRATE_SIZE = 0.7;
const CRATE_Y = 0.5;
const CRATE_AHEAD = 26 * Z_SCALE; // crates become collectable this far ahead of the rider (unchanged)
const TOKEN_AHEAD = 30 * Z_SCALE; // power-up tokens likewise (unchanged)
const VISIBLE = 100; // ... and are in the world from this far ahead
const PLAN_LOOK = 80; // trigger lines are planned this far ahead
const CULL_BEHIND = 12 * Z_SCALE; // pickups are dropped this far behind
const BURST_TIME = 0.45;
const CRATE_REACH = 4.1; // ~ Throws.reach: how far out to the side a throw lands
const CRATE_LEAD = 6; // m: the order a crate serves is thrown to from about this far before it

const COLOR = {
  crate: paletteColor('paint.gig_orange'),
  energy: paletteColor('emit.headlight'),
  star: paletteColor('hazard.yellow'),
  cash: paletteColor('emit.led_green'),
  shield: paletteColor('emit.led_blue'),
  magnet: paletteColor('cloth.purple'),
};
const MAGNET = paletteColor('cloth.purple');

// Lane/cadence/bob picks are keyed on the distance in the original (toy-scale)
// units so the pickup pattern is unchanged by Z_SCALE.
const toyDistance = (rider) => rider.distance / Z_SCALE;

export class Pickups {
  constructor({ root, assets, rider, street = null }, session) {
    this.street = street;
    this.root = root;
    this.assets = assets;
    this.rider = rider;
    this.session = session;
    this.crates = null;
    this.tokens = null;
    this.magnet = false;
    this.glow = new GlowField(48).attach(root);
    this.decals = new DecalField(48).attach(root);
    this.bursts = [];
    this.magnetRing = null;
  }

  begin() {
    this.reset();
    this._tokenIndex = 0;
    const mk = (firstZ, ahead, cadence, make) => ({
      get items() {
        return this.spawner.items; // collectable ones (harness / autopilot read this)
      },
      spawner: new Spawner({ root: this.root, firstZ: -Infinity, cullMargin: CULL_BEHIND, cadence: () => SEGMENT, spawn: () => null }),
      pending: [],
      next: firstZ,
      ahead,
      cadence,
      make,
    });
    // Scarcer crates so ammo is a real constraint: ~every 2.5-3.3 house rows.
    this.crates = mk(-SEGMENT * 1.4, CRATE_AHEAD, (d) => SEGMENT * (2.5 + Math.abs((d * 0.0009) % 0.8)), (at) => this._makeCrate(at));
    // First power-up a bit into the run.
    this.tokens = mk(-SEGMENT * 3.0, TOKEN_AHEAD, (d) => SEGMENT * (3.5 + Math.abs((d * 0.001) % 1.5)), (at) => this._makeToken(at));
    this.glow.attach(this.root);
    this.decals.attach(this.root);
    this.magnetRing = this.rider.object
      ? this.decals.add({ follow: this.rider.object, color: MAGNET, a: 0, w: MAGNET_RANGE * 2, d: MAGNET_RANGE * 2 * Z_SCALE, shape: RING })
      : null;
  }

  update(dt, { magnet = false } = {}) {
    this.magnet = !!magnet;
    const pz = this.rider.position.z;
    this._stream(this.crates, dt, pz);
    this._collide(this.crates.spawner, CRATE_R, (it) => this.session.crate(it.mesh.position.clone()));
    this._stream(this.tokens, dt, pz);
    // (Magnet intentionally does NOT pull power-ups, to avoid self-chaining.)
    this._collide(this.tokens.spawner, TOKEN_R, (it) => this.session.powerup(it.id, it.mesh.position.clone()));
    if (this.magnetRing) {
      this._mt = (this._mt ?? 0) + dt;
      this.magnetRing.a = this.magnet ? 0.3 + 0.12 * Math.sin(this._mt * 5) : 0;
    }
    this._tickBursts(dt);
    this.glow.update();
    this.decals.update();
  }

  // Plan trigger lines ahead; show items from VISIBLE out; make them
  // collectable (move them onto the Spawner) at the old spawn line.
  _stream(s, dt, pz) {
    while (pz - PLAN_LOOK < s.next) {
      const dist = -s.next / Z_SCALE;
      s.pending.push({ trigger: s.next, z: s.next - s.ahead, dist, item: null });
      s.next -= s.cadence(dist);
    }
    let w = 0;
    for (let i = 0; i < s.pending.length; i++) {
      const p = s.pending[i];
      if (!p.item && pz - p.z < VISIBLE) p.item = s.make(p);
      if (pz < p.trigger) {
        if (!p.item) p.item = s.make(p);
        p.item.active = true;
        s.spawner.items.push(p.item);
        continue;
      }
      if (p.item) p.item.update(dt);
      s.pending[w++] = p;
    }
    s.pending.length = w;
    s.spawner.update(dt, pz);
  }

  _collide(spawner, radius, onCollect) {
    const pp = this.rider.position;
    for (const it of spawner.items) {
      if (!it.dead && it.mesh.position.distanceTo(pp) < radius) {
        it.dead = true;
        onCollect(it);
        this._burst(it.mesh.position, it.color);
      }
    }
  }

  // Collect burst: a ring that blooms on the road and a flash where it was.
  _burst(at, color) {
    const ring = this.decals.add({ x: at.x, z: at.z, y: 0.04, color, a: 0.9, w: 0.5, d: 0.5, shape: RING });
    const flash = this.glow.add(null, at.x, at.y, at.z, color, 2.2, 2);
    this.bursts.push({ ring, flash, t: 0 });
  }

  _tickBursts(dt) {
    const B = this.bursts;
    let w = 0;
    for (let i = 0; i < B.length; i++) {
      const b = B[i];
      b.t += dt;
      const k = b.t / BURST_TIME;
      if (k >= 1) {
        b.ring.dead = true;
        b.flash.dead = true;
        continue;
      }
      b.ring.w = b.ring.d = 0.5 + k * 3.2;
      b.ring.a = 0.9 * (1 - k);
      b.flash.k = 2 * (1 - k) * (1 - k);
      b.flash.size = 2.2 + k * 1.5;
      B[w++] = b;
    }
    B.length = w;
  }

  // Magnet power-up: ease a nearby crate toward the rider. The range is kept
  // under a lane-width so you still have to be roughly in the crate's lane.
  _magnetPull(mesh, dt) {
    if (!this.magnet) return false;
    const pp = this.rider.position;
    const dx = pp.x - mesh.position.x;
    const dz = pp.z - mesh.position.z;
    // Stretched along Z so the time a crate spends in range is unchanged.
    if (Math.hypot(dx, dz / Z_SCALE) < MAGNET_RANGE) {
      mesh.position.x += dx * Math.min(1, 2.2 * dt);
      mesh.position.z += dz * Math.min(1, 2.2 * dt);
      return true;
    }
    return false;
  }

  // A floating pickup: bob (keyed on the rider's distance, as before), spin,
  // a soft glow on the road under it and a halo that reads at night.
  _float(g, baseY, amp, spinRate, phase, color, collectable, size = 1) {
    const r = this.rider;
    const pad = this.decals.add({ follow: g, color, a: 0.4, w: 1.5, d: 1.5, shape: DISC });
    const halo = this.glow.add(g, 0, 0, 0, color, 1.1, 0.35);
    let t = phase;
    return (dt, pulled = false) => {
      t += dt;
      g.rotation.y += dt * spinRate * (pulled ? 3 : 1);
      g.position.y = baseY + Math.sin(toyDistance(r) * 1.5 + phase) * amp;
      const s = pulled ? 1 + Math.sin(t * 20) * 0.08 : 1;
      g.scale.setScalar(s * size);
      if (pad) {
        pad.a = (0.28 + 0.12 * Math.sin(t * 3)) * (collectable() ? 1 : 0.7);
        pad.color.copy(pulled ? MAGNET : color);
      }
      if (halo) halo.k = 0.25 + 0.45 * env.emit + (pulled ? 0.4 : 0);
    };
  }

  // A restock crate: bobs, spins, and is drawn in by the magnet.
  // Lane (x) from which the deliverable porch nearest `z` (within a slot) is
  // thrown to, or null.
  _orderLane(z) {
    let best = null;
    for (const lot of this.street?.lots ?? []) {
      if (!lot.deliverable || !lot.porch) continue;
      const dz = Math.abs(lot.porch.z - (z - CRATE_LEAD));
      if (dz < SEGMENT && (!best || dz < best.dz)) best = { dz, lot };
    }
    if (!best) return null;
    const { porch, side } = best.lot;
    const x = porch.x - Math.sign(porch.x || side) * CRATE_REACH;
    return Math.max(-LANE_HALF * 0.85, Math.min(LANE_HALF * 0.85, x));
  }

  _makeCrate(p) {
    const g = this.assets.instance('pickup_crate');
    // In the lane a rider delivering to the nearest order there would be in,
    // so restocking never forces a choice between the crate and that order
    // (else the old pseudo-random lane, alternating sides).
    const lane = this._orderLane(p.z) ?? (((p.dist * 7) % (LANE_HALF * 2)) - LANE_HALF) * 0.85;
    g.position.set(lane, CRATE_Y, p.z);
    this.root.add(g);
    const phase = hashRand(p.z) * Math.PI * 2;
    const item = { mesh: g, dead: false, color: COLOR.crate, active: false };
    const anim = this._float(g, CRATE_Y, 0.1, 2, phase, COLOR.crate, () => item.active, CRATE_SIZE);
    item.update = (dt) => anim(dt, item.active && this._magnetPull(g, dt));
    return item;
  }

  // A power-up token (energy drink / star / double tips / shield / magnet).
  _makeToken(p) {
    const id = POWERUP_IDS[this._tokenIndex++ % POWERUP_IDS.length];
    const g = this.assets.instance(`pickup_${id}`);
    const lane = (((p.dist * 11) % (LANE_HALF * 2)) - LANE_HALF) * 0.8;
    g.position.set(lane, 0.6, p.z);
    this.root.add(g);
    const phase = hashRand(p.z + 0.5) * Math.PI * 2;
    const color = COLOR[id] ?? COLOR.star;
    const item = { mesh: g, id, dead: false, color };
    const anim = this._float(g, 0.6, 0.14, 2.4, phase, color, () => true);
    item.update = (dt) => anim(dt, false);
    return item;
  }

  _clearStream(s) {
    if (!s) return;
    s.spawner.clear();
    for (const p of s.pending) {
      if (!p.item) continue;
      p.item.mesh.removeFromParent();
      disposeObject3D(p.item.mesh);
    }
    s.pending.length = 0;
  }

  // Debug/harness: clear both streams and restart them just ahead of `z`.
  teleport(z) {
    this._clearStream(this.crates);
    this._clearStream(this.tokens);
    this.crates.next = z - SEGMENT * 1.4;
    this.tokens.next = z - SEGMENT * 3.0;
  }

  reset() {
    this._clearStream(this.crates);
    this._clearStream(this.tokens);
    for (const b of this.bursts) b.ring.dead = b.flash.dead = true;
    this.bursts.length = 0;
    this.glow.clear();
    this.decals.clear();
    this.magnetRing = null;
  }

  dispose() {
    this.reset();
    this.crates = this.tokens = null;
    this.glow.dispose();
    this.decals.dispose();
  }
}
