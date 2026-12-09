// Pickups: restock crates (refill ammo) and timed power-up tokens, streamed on
// the engine Spawner. Collision calls into Session; the Magnet power-up eases
// nearby crates toward the rider.
import { POWERUP_IDS } from '../data/powerups.js';
import { rng } from '../core/Rng.js';
import { Spawner } from '../engine/Spawner.js';
import { LANE_HALF, SEGMENT, Z_SCALE } from '../world/layout.js';

const CRATE_R = 0.95;
const TOKEN_R = 1.1;
const MAGNET_RANGE = 3.4; // stretched along Z by Z_SCALE (see _magnetPull)
const CRATE_AHEAD = 26 * Z_SCALE; // crates appear this far ahead of the rider
const TOKEN_AHEAD = 30 * Z_SCALE; // power-up tokens appear this far ahead
const CULL_BEHIND = 12 * Z_SCALE; // pickups are dropped this far behind

// Lane/cadence/bob picks are keyed on the distance in the original (toy-scale)
// units so the pickup pattern is unchanged by Z_SCALE.
const toyDistance = (rider) => rider.distance / Z_SCALE;

export class Pickups {
  constructor({ root, assets, rider }, session) {
    this.root = root;
    this.assets = assets;
    this.rider = rider;
    this.session = session;
    this.crates = null;
    this.tokens = null;
    this.magnet = false;
  }

  begin() {
    this.reset();
    const r = this.rider;
    this._tokenIndex = 0;
    this.crates = new Spawner({
      root: this.root,
      firstZ: -SEGMENT * 1.4, // first crate after you've spent some ammo
      cullMargin: CULL_BEHIND,
      // Scarcer crates so ammo is a real constraint: ~every 2.5-3.3 house rows.
      cadence: () => SEGMENT * (2.5 + Math.abs((toyDistance(r) * 0.0009) % 0.8)),
      spawn: () => this._spawnCrate(),
    });
    this.tokens = new Spawner({
      root: this.root,
      firstZ: -SEGMENT * 3.0, // first power-up a bit into the run
      cullMargin: CULL_BEHIND,
      cadence: () => SEGMENT * (3.5 + Math.abs((toyDistance(r) * 0.001) % 1.5)),
      spawn: () => this._spawnToken(),
    });
  }

  update(dt, { magnet = false } = {}) {
    this.magnet = !!magnet;
    const pz = this.rider.position.z;
    this.crates.update(dt, pz);
    this._collide(this.crates, CRATE_R, (it) => this.session.crate(it.mesh.position.clone()));
    this.tokens.update(dt, pz);
    // (Magnet intentionally does NOT pull power-ups, to avoid self-chaining.)
    this._collide(this.tokens, TOKEN_R, (it) => this.session.powerup(it.id, it.mesh.position.clone()));
  }

  _collide(spawner, radius, onCollect) {
    const pp = this.rider.position;
    for (const it of spawner.items) {
      if (!it.dead && it.mesh.position.distanceTo(pp) < radius) {
        it.dead = true;
        onCollect(it);
      }
    }
  }

  // Magnet power-up: ease a nearby crate toward the rider. The range is kept
  // under a lane-width so you still have to be roughly in the crate's lane.
  _magnetPull(mesh, dt) {
    if (!this.magnet) return;
    const pp = this.rider.position;
    const dx = pp.x - mesh.position.x;
    const dz = pp.z - mesh.position.z;
    // Stretched along Z so the time a crate spends in range is unchanged.
    if (Math.hypot(dx, dz / Z_SCALE) < MAGNET_RANGE) {
      mesh.position.x += dx * Math.min(1, 2.2 * dt);
      mesh.position.z += dz * Math.min(1, 2.2 * dt);
    }
  }

  // A restock crate: bobs, spins, and is drawn in by the magnet.
  _spawnCrate() {
    const r = this.rider;
    const g = this.assets.instance('pickup_crate');
    // Place in a reachable lane, alternating sides so it isn't always centered.
    const lane = (((toyDistance(r) * 7) % (LANE_HALF * 2)) - LANE_HALF) * 0.85;
    g.position.set(lane, 0.5, r.position.z - CRATE_AHEAD);
    this.root.add(g);
    const phase = rng.random() * Math.PI * 2;
    return {
      mesh: g,
      dead: false,
      update: (dt) => {
        g.rotation.y += dt * 2;
        g.position.y = 0.5 + Math.sin(toyDistance(r) * 1.5 + phase) * 0.12; // bob
        this._magnetPull(g, dt);
      },
    };
  }

  // A power-up token (energy drink / star / double tips / shield / magnet).
  _spawnToken() {
    const r = this.rider;
    const id = POWERUP_IDS[this._tokenIndex++ % POWERUP_IDS.length];
    const g = this.assets.instance(`pickup_${id}`);
    const lane = (((toyDistance(r) * 11) % (LANE_HALF * 2)) - LANE_HALF) * 0.8;
    g.position.set(lane, 0.6, r.position.z - TOKEN_AHEAD);
    this.root.add(g);
    const phase = rng.random() * Math.PI * 2;
    return {
      mesh: g,
      id,
      dead: false,
      update: (dt) => {
        g.rotation.y += dt * 2.4;
        g.position.y = 0.6 + Math.sin(toyDistance(r) * 1.5 + phase) * 0.14;
      },
    };
  }

  // Debug/harness: clear both streams and restart them just ahead of `z`.
  teleport(z) {
    this.crates.clear();
    this.tokens.clear();
    this.crates.nextZ = z - SEGMENT * 1.4;
    this.tokens.nextZ = z - SEGMENT * 3.0;
  }

  reset() {
    this.crates?.clear();
    this.tokens?.clear();
  }

  dispose() {
    this.reset();
    this.crates = this.tokens = null;
  }
}
