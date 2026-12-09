// FX director: turns gameplay events into feel. Shake only for now (the same
// CSS canvas shake the HUD used to do), plus optional dust particles behind
// the `particles` feature flag. Exposes `cameraOffset` for the camera rigs.
import * as THREE from 'three';
import { EV } from '../core/events.js';
import { features } from '../game/features.js';

const SHAKE_FRAMES = [
  { transform: 'translate(0,0)' },
  { transform: 'translate(-8px,4px)' },
  { transform: 'translate(7px,-5px)' },
  { transform: 'translate(-4px,3px)' },
  { transform: 'translate(0,0)' },
];
const SHAKE_HAZARD = new Set(['blocked', 'fatal', 'knockdown', 'damage']);

export class FxDirector {
  constructor(bus, { canvas, particles = null } = {}) {
    this.canvas = canvas;
    this.particles = particles;
    this.cameraOffset = new THREE.Vector3();
    this._offs = [
      bus.on(EV.DELIVERY, (e) => e.result === 'window' && this.shake()),
      bus.on(EV.HAZARD_HIT, (e) => {
        if (SHAKE_HAZARD.has(e.outcome)) this.shake();
        if (features.particles && e.at) this.particles?.emit('dust', e.at, 10);
      }),
    ];
  }

  shake() {
    this.canvas?.animate?.(SHAKE_FRAMES, { duration: 220 });
  }

  update(dt) {
    if (features.particles) this.particles?.update(dt);
  }

  reset() {
    this.cameraOffset.set(0, 0, 0);
    this.particles?.reset();
  }

  dispose() {
    for (const off of this._offs) off();
    this._offs = [];
    this.particles?.dispose();
  }
}
