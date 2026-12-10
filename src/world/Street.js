// Street: orchestrates the ground, the streaming lots and their scenery.
// Gameplay reads `street.lots`; Game wires `onMissed`.
//
// The street is planned per level (world/street/plan.js: districts, parcels,
// paint, cross streets, the rail corridor), drawn through a few BatchedMeshes
// (world/street/Batcher.js) and streamed row by row (world/street/Lots.js).
import { Ground } from './street/Ground.js';
import { Lots } from './street/Lots.js';
import { Scenery } from './street/Scenery.js';
import { topSpeed } from './street/plan.js';
import { GROUND_BEHIND, GROUND_MARGIN, INITIAL_ROWS, STREAM_AHEAD } from './layout.js';
import { preset } from '../render/presets.js';

const BOOST = 1.85;

export class Street {
  constructor(root, assets) {
    this.root = root;
    this.ground = new Ground(root);
    this.scenery = new Scenery(root, assets);
    this._lots = new Lots(root, assets, this.scenery);
    this.onMissed = null; // (lot) => void
    this._groundLen = 0;
  }

  get lots() {
    return this._lots.lots;
  }

  /** The level's street plan (rows, districts, parcels, cross streets, rails). */
  get plan() {
    return this._lots.plan;
  }

  build(level = {}) {
    this._lots.begin(level.deliverSide ?? null, preset(level.preset).emit ?? 0, level);
    // The ground reaches as far as the fastest vehicle can boost for the whole
    // shift (plus a margin); update() extends it should anyone get further.
    this._groundLen = topSpeed(level) * BOOST * (level.timeLimit ?? 120) + GROUND_MARGIN;
    this.ground.build(this._lots.plan, GROUND_BEHIND, -this._groundLen);
    for (let i = 0; i < INITIAL_ROWS; i++) this._lots.spawnRow();
    this._lots.updateLod(0);
  }

  // Stream in rows ahead, flag missed orders, recycle rows behind.
  update(pz, dt = 1 / 60) {
    if (pz - STREAM_AHEAD - GROUND_MARGIN < this.ground.zFar) this._extendGround(pz);
    this._lots.stream(pz, STREAM_AHEAD);
    this._lots.checkMissed(pz, this.onMissed);
    this._lots.cull(pz);
    this._lots.updateLod(pz);
    this.scenery.tick(dt);
  }

  _extendGround(pz) {
    if (this.plan) this.ground.build(this.plan, pz + GROUND_BEHIND, pz - Math.max(this._groundLen, 1000));
  }

  // Debug/harness: drop every lot and restart streaming just behind `distance`.
  teleport(distance) {
    this._lots.restartAt(-distance + 15);
    if (-distance - STREAM_AHEAD - GROUND_MARGIN < this.ground.zFar || -distance + GROUND_BEHIND > this.ground.zNear) this._extendGround(-distance);
  }

  /** Debug: instance counts per batch. */
  batchStats() {
    return this.scenery.batcher.stats();
  }

  reset() {
    this._lots.reset();
    this.ground.reset();
  }

  dispose() {
    this._lots.dispose();
    this.ground.dispose();
  }
}
