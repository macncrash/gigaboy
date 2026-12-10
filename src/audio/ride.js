// The rider's own sound, built once and re-tuned every tick (no nodes are made
// after init): tyres on the road (and a wet hiss in the rain), the wind
// rising with speed², the drivetrain ticking with the pedal cadence (e-bike),
// the motor (e-bike hub whine, moped two-stroke, e-unicycle whine with its
// balance warble), and a scrape layer for the kerb and for a bike sliding on
// its side after a wipe-out.
//
// One looping noise source feeds every noisy layer through its own filter.

const VEH = {
  // f(v) motor fundamental, partial ratio, filter, level, cadence?, warble cents
  ebike: { type: 'triangle', f0: 170, f1: 560, boostF: 220, ratio: 3.02, lp: 2600, level: 0.018, boostLevel: 0.05, pedal: true, warble: 0, bType: 'sine' },
  moped: { type: 'sawtooth', f0: 38, f1: 104, boostF: 30, ratio: 2.003, lp: 600, lpV: 1300, level: 0.055, boostLevel: 0.085, pedal: false, warble: 0, rough: 7, bType: 'square' },
  euni: { type: 'triangle', f0: 260, f1: 900, boostF: 300, ratio: 1.5, lp: 3500, level: 0.016, boostLevel: 0.045, pedal: false, warble: 22, bType: 'sine' },
};

export class Ride {
  constructor(mixer, synth) {
    this.m = mixer;
    const c = mixer.ctx;
    const fx = (n) => mixer._fixed(n);
    const g = (v, to) => mixer._gain(v, to);
    const bq = (type, f, q = 0.7) => {
      const b = fx(c.createBiquadFilter());
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      return b;
    };
    const osc = (type, f) => {
      const o = fx(c.createOscillator());
      o.type = type;
      o.frequency.value = f;
      return o;
    };
    const out = mixer.buses.ride;
    const src = fx(c.createBufferSource());
    src.buffer = synth.buf.pink; // tyre roar and wind are pink-ish, not white
    src.loop = true;
    this.src = src;

    // Tyres: rolling roar (lowpass) and, in the rain, a wet hiss.
    this.tyreF = bq('lowpass', 300);
    this.tyreG = g(0, out);
    src.connect(this.tyreF).connect(this.tyreG);
    this.wetF = bq('bandpass', 3200, 0.8);
    this.wetG = g(0, out);
    src.connect(this.wetF).connect(this.wetG);
    // Wind.
    this.windF = bq('bandpass', 600, 0.6);
    this.windG = g(0, out);
    src.connect(this.windF).connect(this.windG);
    // Drivetrain: chain whirr gated by the pedal cadence.
    this.chainF = bq('bandpass', 2300, 3);
    this.chainAM = g(0.5);
    this.chainG = g(0, out);
    src.connect(this.chainF).connect(this.chainAM).connect(this.chainG);
    this.cadence = osc('sine', 1.5);
    this.cadenceDepth = g(0.5);
    this.cadence.connect(this.cadenceDepth).connect(this.chainAM.gain);
    // Scrape: kerb grit / steel on tarmac, with a fast juddering gate.
    this.scrapeF = bq('bandpass', 1500, 2);
    this.scrapeAM = g(0.6);
    this.scrapeG = g(0, out);
    src.connect(this.scrapeF).connect(this.scrapeAM).connect(this.scrapeG);
    this.jitter = osc('square', 23);
    this.jitterDepth = g(0.4);
    this.jitter.connect(this.jitterDepth).connect(this.scrapeAM.gain);
    // Motor: two oscillators, a filter, a roughness/warble LFO on detune.
    this.motorA = osc('triangle', 170);
    this.motorB = osc('sine', 510);
    this.motorBG = g(0.25);
    this.motorF = bq('lowpass', 2600);
    this.motorG = g(0, out);
    this.motorA.connect(this.motorF);
    this.motorB.connect(this.motorBG).connect(this.motorF);
    this.motorF.connect(this.motorG);
    this.wob = osc('sine', 2.7);
    this.wobDepth = g(0);
    this.wob.connect(this.wobDepth);
    this.wobDepth.connect(this.motorA.detune);
    this.wobDepth.connect(this.motorB.detune);

    const t = c.currentTime;
    for (const s of [src, this.cadence, this.jitter, this.motorA, this.motorB, this.wob]) s.start(t);
    this.veh = VEH.ebike;
    this.vehicle = 'ebike';
    this.wet = false;
    this._lastSpeed = 0;
    this._skidAt = -1;
  }

  setVehicle(id = 'ebike') {
    this.vehicle = VEH[id] ? id : 'ebike';
    const v = (this.veh = VEH[this.vehicle]);
    const t = this.m.now;
    this.motorA.type = v.type;
    this.motorB.type = v.bType;
    this.wob.frequency.setValueAtTime(v.rough || 2.7, t);
    this.wobDepth.gain.setValueAtTime(v.rough ? 35 : v.warble, t);
  }

  setWet(on) {
    this.wet = !!on;
  }

  /**
   * Follow the rider. r = { speed, baseSpeed, down, scrape, crashFx }, boost bool.
   * Returns 'skid' when a hard stop should fire a skid one-shot.
   */
  update(r, boost) {
    const t = this.m.now;
    const k = 0.06;
    const down = !r || r.down;
    const base = r?.baseSpeed || 1;
    const v = down ? 0 : Math.min(1.2, (r.speed || 0) / (base * 1.85)); // 0..1 (1 = full boost)
    const moving = v > 0.02;
    const V = this.veh;
    const set = (p, val, tc = k) => p.setTargetAtTime(val, t, tc);

    set(this.tyreF.frequency, 200 + 900 * v);
    set(this.tyreG.gain, moving ? (0.04 + 0.08 * v) * (this.wet ? 1.25 : 1) : 0);
    set(this.wetF.frequency, 2600 + 1800 * v);
    set(this.wetG.gain, this.wet && moving ? 0.05 + 0.16 * v : 0);
    set(this.windF.frequency, 400 + 1800 * v);
    set(this.windG.gain, 0.1 * v * v + (boost && !down ? 0.025 : 0));

    // Pedalling: e-bike only; cadence follows speed (about 45–100 rpm, two strokes a turn).
    const cad = 1.5 + 1.9 * Math.min(1, v);
    set(this.cadence.frequency, cad, 0.2);
    set(this.chainG.gain, V.pedal && moving && !boost ? 0.012 + 0.03 * v : V.pedal && boost ? 0.008 : 0);

    // Motor.
    const f = V.f0 + (V.f1 - V.f0) * Math.min(1, v) + (boost ? V.boostF : 0);
    set(this.motorA.frequency, f);
    set(this.motorB.frequency, f * V.ratio);
    set(this.motorF.frequency, V.lpV ? V.lp + V.lpV * v + (boost ? 900 : 0) : V.lp + (boost ? 1500 : 0));
    const lvl = moving ? (boost ? V.boostLevel : V.level * (0.6 + 0.6 * v)) : this.vehicle === 'moped' && !down ? V.level * 0.5 : 0;
    set(this.motorG.gain, lvl);

    // Scrape: the bike sliding on its side after a crash, or the kerb.
    const c = r?.crashFx;
    let sc = 0;
    let sf = 1500;
    let sq = 2;
    let jit = 23;
    if (down && c?.active) {
      const bv = c.bikeGround ? Math.hypot(c.bikeVel?.x || 0, c.bikeVel?.z || 0) : 0;
      const bodyV = c.bodyGround ? Math.hypot(c.bodyVel?.x || 0, c.bodyVel?.z || 0) : 0;
      if (bv > 0.5) {
        sc = Math.min(0.3, 0.06 + bv * 0.04);
        sf = 3200;
        sq = 5;
        jit = 37;
      } else if (bodyV > 0.5) {
        sc = Math.min(0.12, bodyV * 0.03);
        sf = 900;
        sq = 0.8;
        jit = 11;
      }
    } else if (!down && r?.scrape && moving) {
      sc = 0.1 + 0.08 * v;
      sf = 1400;
      sq = 1.5;
    }
    set(this.scrapeG.gain, sc, sc ? 0.02 : 0.08);
    set(this.scrapeF.frequency, sf, 0.02);
    this.scrapeF.Q.setTargetAtTime(sq, t, 0.02);
    set(this.jitter.frequency, jit, 0.05);

    // A hard stop (speed falls in one step): one skid.
    const speed = down ? 0 : r?.speed || 0;
    const skid = !down && this._lastSpeed - speed > base * 0.4 * 0.5 && t - this._skidAt > 0.8;
    this._lastSpeed = speed;
    if (skid) this._skidAt = t;
    return skid;
  }

  silence() {
    const t = this.m.now;
    for (const p of [this.tyreG, this.wetG, this.windG, this.chainG, this.scrapeG, this.motorG]) p.gain.setTargetAtTime(0, t, 0.05);
    this._lastSpeed = 0;
  }
}
