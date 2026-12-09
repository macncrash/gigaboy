// Hazards: streams hazard instances ahead of the rider on the engine Spawner,
// ticks them, and resolves collisions into Session.hazardHit(). The hazard
// kinds themselves live one-per-file in ./hazards/ (auto-registered).
import { Spawner } from '../engine/Spawner.js';
import { SEGMENT } from '../world/layout.js';
import { HAZARDS, HAZARD_KINDS_ALL } from './hazards/index.js';

const SPAWN_AHEAD = 30; // hazards appear this far ahead of the rider
const HIT_PAD = 0.7; // rider radius added to every hazard's radius
const BAND_HALF = 0.7; // half-depth of full-width (band) hazards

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
      // Denser, constant threat: a hazard roughly every ~1 house row.
      cadence: () => SEGMENT * (0.85 + Math.abs((rider.distance * 0.0007) % 0.7)),
      spawn: () => (this.enabled ? this._spawnNext() : null),
    });
  }

  // Kind cycles deterministically with distance.
  _spawnNext() {
    const kinds = this.kinds;
    const kind = kinds[(this.spawner.items.length + Math.round(this.ctx.rider.distance)) % kinds.length];
    return this._make(kind, this._defaultAt());
  }

  _defaultAt() {
    const r = this.ctx.rider;
    // Placed close enough ahead that they're actually reached within a level.
    return { z: r.position.z - SPAWN_AHEAD, side: r.distance % 2 < 1 ? -1 : 1 };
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

  // Speed multiplier from slow-zone hazards (Karen) around `pos`.
  slowFactor(pos) {
    let factor = 1;
    for (const hz of this.items) {
      if (hz.def.slow == null) continue;
      if (hz.mesh.position.distanceTo(pos) < hz.radius) factor = Math.min(factor, hz.def.slow);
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
