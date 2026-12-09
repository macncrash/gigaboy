// Frame clock: raw frame delta -> clamped real dt and scaled sim dt.
//   time.tick(raw)  call once per frame with the raw delta in seconds
//   time.realDt     clamped wall-clock delta (cameras, UI)
//   time.dt         realDt * scale (simulation)
//   time.scale      current time scale (1 = normal)
//   time.slowmo(scale, hold, ease)  dip to `scale` for `hold` s, ease back over `ease` s
//   time.paused     when true, dt is 0
export const MAX_DT = 0.05; // never step more than this (tab switches, hitches)

export class Time {
  constructor() {
    this.dt = 0;
    this.realDt = 0;
    this.scale = 1;
    this.paused = false;
    this.elapsed = 0;
    this._slow = null;
  }

  tick(raw) {
    this.realDt = Math.min(Math.max(raw, 0), MAX_DT);
    if (this._slow) {
      const s = this._slow;
      s.t += this.realDt;
      if (s.t < s.hold) this.scale = s.scale;
      else if (s.t < s.hold + s.ease) this.scale = s.scale + (1 - s.scale) * ((s.t - s.hold) / s.ease);
      else {
        this.scale = 1;
        this._slow = null;
      }
    }
    this.dt = this.paused ? 0 : this.realDt * this.scale;
    this.elapsed += this.dt;
    return this.dt;
  }

  slowmo(scale = 0.3, hold = 0.4, ease = 0.4) {
    this._slow = { scale, hold, ease: Math.max(ease, 1e-3), t: 0 };
    this.scale = scale;
  }

  reset() {
    this.scale = 1;
    this.paused = false;
    this.elapsed = 0;
    this._slow = null;
  }
}
