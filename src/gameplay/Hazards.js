// Hazards: streams hazard instances ahead of the rider on the engine Spawner,
// ticks them, and resolves collisions into Session.hazardHit(). The hazard
// kinds themselves live one-per-file in ./hazards/ (auto-registered).
import { Spawner } from '../engine/Spawner.js';
import { SEGMENT, Z_SCALE } from '../world/layout.js';
import { HAZARDS, HAZARD_KINDS_ALL } from './hazards/index.js';

const SPAWN_AHEAD = 30 * Z_SCALE; // hazards appear this far ahead of the rider
const HIT_PAD = 0.7; // rider radius added to every hazard's radius
const BAND_HALF = 0.7; // half-depth of full-width (band) hazards (matches the model, not scaled)
const CULL_BEHIND = 12 * Z_SCALE; // hazards are dropped this far behind the rider

// The deterministic kind/side/cadence picks are keyed on the distance in the
// original (toy-scale) units so the hazard sequence is unchanged by Z_SCALE.
const toyDistance = (rider) => rider.distance / Z_SCALE;

export class Hazards {
  // ctx = { root, assets, bus, time, rider, street, level, world }
  constructor(ctx, session) {
    this.ctx = ctx;
    this.session = session;
    this.spawner = null;
    this.kinds = HAZARD_KINDS_ALL;
    this.enabled = true;
  }

  get items() {
    return this.spawner ? this.spawner.items : [];
  }

  begin(kinds) {
    this.reset();
    this.kinds = kinds && kinds.length ? kinds.filter((k) => HAZARDS[k]) : HAZARD_KINDS_ALL;
    this.enabled = true;
    const rider = this.ctx.rider;
    this.spawner = new Spawner({
      root: this.ctx.root,
      firstZ: -SEGMENT * 0.8, // first hazard appears early in the run
      cullMargin: CULL_BEHIND,
      // Denser, constant threat: a hazard roughly every ~1 house row.
      cadence: () => SEGMENT * (0.85 + Math.abs((toyDistance(rider) * 0.0007) % 0.7)),
      spawn: () => (this.enabled ? this._spawnNext() : null),
    });
  }

  // Kind cycles deterministically with distance.
  _spawnNext() {
    const kinds = this.kinds;
    const kind = kinds[(this.spawner.items.length + Math.round(toyDistance(this.ctx.rider))) % kinds.length];
    return this._make(kind, this._defaultAt());
  }

  _defaultAt() {
    const r = this.ctx.rider;
    // Placed close enough ahead that they're actually reached within a level.
    return { z: r.position.z - SPAWN_AHEAD, side: toyDistance(r) % 2 < 1 ? -1 : 1 };
  }

  _make(kind, at) {
    const def = HAZARDS[kind];
    if (!def) throw new Error(`unknown hazard: ${kind}`);
    const inst = def.spawn(this.ctx, at);
    const ctx = this.ctx;
    return {
      def,
      kind: def.id,
      label: def.label,
      mesh: inst.mesh,
      extra: inst.extra,
      radius: inst.radius ?? def.radius,
      onHit: inst.onHit,
      hit: false,
      update: (dt) => inst.update(dt, ctx),
    };
  }

  // Add a hazard straight into the live stream (the Spawner ticks + culls it).
  // `at` defaults to the usual spawn point ahead of the rider.
  spawn(kind, at = this._defaultAt()) {
    const item = this._make(kind, { ...this._defaultAt(), ...at });
    this.spawner.items.push(item);
    return item;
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
    this.spawner.update(dt, this.ctx.rider.position.z);
    this._collide();
  }

  // Each hazard collides at most once (hz.hit).
  _collide() {
    const pp = this.ctx.rider.position;
    for (const hz of this.spawner.items) {
      if (hz.hit) continue;
      const mode = hz.def.collide || 'point';
      const hit =
        mode === 'band'
          ? Math.abs(hz.mesh.position.z - pp.z) < BAND_HALF
          : mode === 'point' && hz.mesh.position.distanceTo(pp) < hz.radius + HIT_PAD;
      if (hit) {
        hz.hit = true;
        hz.onHit?.(this.ctx);
        this.session.hazardHit(hz.def, hz.mesh.position.clone());
      }
    }
  }

  // Debug/harness: clear the stream and restart spawning just ahead of `z`.
  teleport(z) {
    this.spawner.clear();
    this.spawner.nextZ = z - SEGMENT * 0.8;
  }

  reset() {
    this.spawner?.clear();
  }

  dispose() {
    this.reset();
    this.spawner = null;
  }
}
