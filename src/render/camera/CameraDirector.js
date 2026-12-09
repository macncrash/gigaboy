// Owns the cameras and which one is active. Game calls update() once per frame
// (also while knocked down or paused-held); UI projects via worldToScreen().
import { EV } from '../../core/events.js';
import { ChaseCam } from './ChaseCam.js';
import { IsoCam } from './IsoCam.js';

export const CAMERA_MODES = ['iso', 'chase'];

export class CameraDirector {
  // opts.bus: EventBus for `camera:mode` (optional).
  constructor(renderer, opts = {}) {
    this.renderer = renderer;
    this.bus = opts.bus || null;
    this.rigs = { iso: new IsoCam(), chase: new ChaseCam() };
    this.mode = 'iso';
    this._w = window.innerWidth;
    this._h = window.innerHeight;
    this._lastRider = null;
  }

  /** The active THREE camera. */
  get camera() {
    return this.rigs[this.mode].camera;
  }

  set(mode) {
    if (!this.rigs[mode] || mode === this.mode) return this.mode;
    this.mode = mode;
    this.rigs[mode].resize(this._w, this._h);
    this.rigs[mode].reset(this._lastRider);
    this.bus?.emit(EV.CAMERA_MODE, { mode });
    return this.mode;
  }

  toggle() {
    return this.set(this.mode === 'iso' ? 'chase' : 'iso');
  }

  resize(w, h) {
    this._w = w;
    this._h = h;
    for (const r of Object.values(this.rigs)) r.resize(w, h);
  }

  reset(rider) {
    this._lastRider = rider;
    for (const r of Object.values(this.rigs)) r.reset(rider);
  }

  update(realDt, rider, fx) {
    this._lastRider = rider;
    this.rigs[this.mode].update(realDt, rider, fx);
  }

  /** Project a world position to CSS pixels; null if behind the camera. */
  worldToScreen(v3) {
    const cam = this.camera;
    cam.updateMatrixWorld();
    if (cam.isPerspectiveCamera) {
      const local = v3.clone().applyMatrix4(cam.matrixWorldInverse);
      if (local.z > -cam.near) return null;
    }
    const v = v3.clone().project(cam);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  dispose() {
    this.bus = null;
  }
}

