// Street: orchestrates the ground strips, the streaming house lots and their
// scenery. Gameplay reads `street.lots`; Game wires `onMissed`.
import { Ground } from './street/Ground.js';
import { Lots } from './street/Lots.js';
import { Scenery } from './street/Scenery.js';
import { INITIAL_ROWS, SEGMENT, STREAM_AHEAD } from './layout.js';
import { preset } from '../render/presets.js';

export class Street {
  constructor(root, assets) {
    this.root = root;
    this.ground = new Ground(root);
    this.scenery = new Scenery(root, assets);
    this._lots = new Lots(root, assets, this.scenery);
    this.onMissed = null; // (lot) => void
  }

  get lots() {
    return this._lots.lots;
  }

  build(level = {}) {
    this.ground.build();
    this._lots.begin(level.deliverSide ?? null, preset(level.preset).emit ?? 0);
    for (let i = 0; i < INITIAL_ROWS; i++) this._lots.spawnRow();
    this._lots.updateLod(0);
  }

  // Stream in rows ahead, flag missed orders, recycle rows behind.
  update(pz) {
    this._lots.stream(pz, STREAM_AHEAD);
    this._lots.checkMissed(pz, this.onMissed);
    this._lots.cull(pz);
    this._lots.updateLod(pz);
  }

  // Debug/harness: drop every lot and restart streaming just behind `distance`.
  teleport(distance) {
    this._lots.reset();
    this._lots.nextZ = -SEGMENT * Math.floor(distance / SEGMENT - 1);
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
