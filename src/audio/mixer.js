// The mix: one graph built at init, voices with per-category caps, ducking,
// the slow-motion filter, and node accounting (so a harness can prove the
// graph does not grow). Everything here is plumbing — the sounds themselves
// live in sfx.js / ride.js / ambience.js / traffic.js / music.js.
//
//   destination ← clip ← limiter ← glue ← master (volume, mute)
//   master ← front   impacts (the crash itself stays sharp in slow motion)
//   master ← ui      cues, menu sounds, stings (never filtered, never ducked)
//   master ← slowLP ← world
//     world ← sfx, ride, traffic, bedSlow ← bedSting ← bed
//       bed ← music, drums, amb (beds + spot sounds), voice (phone chatter)
//
// A voice is one sound: an output gain (+ optional panner) into its
// category's bus, plus whatever sources and filters the sound builds. When the
// last source ends the voice disconnects and its nodes are counted as freed.
// A category at its cap steals its oldest-quietest voice (a 20 ms fade).

export const CATS = {
  ui: { bus: 'ui', cap: 4, pitch: false },
  cue: { bus: 'ui', cap: 6, pitch: false },
  sting: { bus: 'ui', cap: 2, pitch: false },
  impact: { bus: 'front', cap: 8, pitch: true },
  sfx: { bus: 'sfx', cap: 12, pitch: true },
  hazard: { bus: 'sfx', cap: 6, pitch: true },
  weather: { bus: 'sfx', cap: 3, pitch: true },
  traffic: { bus: 'traffic', cap: 5, pitch: true },
  amb: { bus: 'amb', cap: 8, pitch: true },
  music: { bus: 'music', cap: 40, pitch: true },
  drums: { bus: 'drums', cap: 16, pitch: true },
  voice: { bus: 'voice', cap: 3, pitch: true },
};

// Bus trims (linear). Tuned by measurement in the b7 harness scenario: with
// everything at once the limiter works but never pins.
const BUS_GAIN = {
  front: 0.95,
  ui: 1.25,
  sfx: 0.85,
  ride: 1,
  traffic: 0.8,
  music: 0.22,
  drums: 0.62,
  amb: 0.9,
  voice: 0.13,
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Soft clip: identity below 0.85, then a tanh knee that never reaches 0.99.
// A WaveShaper clamps its input to [-1, 1] before the curve, so no sample
// can leave this node above 0.99 whatever arrives.
function clipCurve(n = 4096) {
  const c = new Float32Array(n);
  const k = 0.85;
  const room = 0.14;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    const y = a <= k ? a : k + room * Math.tanh((a - k) / room);
    c[i] = Math.sign(x) * y;
  }
  return c;
}

export class Mixer {
  constructor(ctx, { offline = false } = {}) {
    this.ctx = ctx;
    this.offline = offline;
    this.active = {};
    for (const k of Object.keys(CATS)) this.active[k] = [];
    this.all = new Set();
    this.stats = { created: 0, released: 0, fixed: 0, stolen: 0, skipped: 0, voices: 0, byCat: {} };
    this._slow = null; // { t0, scale, hold, ease } — the emulated slow-motion envelope
    this._wakeAt = -1e9; // performance.now() of the last resume() request
    this._sweepN = 0;
    this._build();
  }

  get now() {
    return this.ctx.currentTime;
  }

  // ---- graph ------------------------------------------------------------

  _fixed(node) {
    this.stats.fixed++;
    return node;
  }

  _gain(v = 1, to = null) {
    const g = this._fixed(this.ctx.createGain());
    g.gain.value = v;
    if (to) g.connect(to);
    return g;
  }

  _build() {
    const c = this.ctx;
    const clip = this._fixed(c.createWaveShaper());
    clip.curve = clipCurve();
    clip.oversample = 'none'; // oversampling filters could ring past the curve
    clip.connect(c.destination);
    // Brick-wall-ish limiter, then a gentle glue compressor in front of it.
    const lim = this._fixed(c.createDynamicsCompressor());
    lim.threshold.value = -4;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = 0.09;
    lim.connect(clip);
    const glue = this._fixed(c.createDynamicsCompressor());
    glue.threshold.value = -16;
    glue.knee.value = 12;
    glue.ratio.value = 2.5;
    glue.attack.value = 0.008;
    glue.release.value = 0.25;
    glue.connect(lim);
    this.limiter = lim;
    this.glue = glue;
    this.master = this._gain(0.5, glue);

    this.slowLP = this._fixed(c.createBiquadFilter());
    this.slowLP.type = 'lowpass';
    this.slowLP.frequency.value = 20000;
    this.slowLP.Q.value = 0.9;
    this.slowLP.connect(this.master);
    const world = this._gain(1, this.slowLP);
    this.bedSlow = this._gain(1, world);
    this.bedSting = this._gain(1, this.bedSlow);
    const bed = this._gain(1, this.bedSting);

    this.buses = {
      front: this._gain(BUS_GAIN.front, this.master),
      ui: this._gain(BUS_GAIN.ui, this.master),
      sfx: this._gain(BUS_GAIN.sfx, world),
      ride: this._gain(0, world), // faded in while a shift is live
      traffic: this._gain(BUS_GAIN.traffic, world),
      music: this._gain(BUS_GAIN.music, bed),
      drums: this._gain(BUS_GAIN.drums, bed),
      amb: this._gain(0, bed), // faded in while a shift is live
      voice: this._gain(BUS_GAIN.voice, bed),
    };
  }

  /** Fade a bus to `level` (relative to its trim) with time constant `tc`. */
  fadeBus(name, on, tc = 0.3) {
    const b = this.buses[name];
    if (!b) return;
    const target = on ? (BUS_GAIN[name] ?? 1) : 0;
    b.gain.cancelScheduledValues(this.now);
    b.gain.setTargetAtTime(target, this.now, tc);
  }

  setVolume(v) {
    const g = this.master.gain;
    g.cancelScheduledValues(this.now);
    g.setTargetAtTime(v, this.now, 0.015);
  }

  // ---- running state ---------------------------------------------------------

  /** The context can make sound now (or is an offline render). */
  get live() {
    if (this.offline) return true;
    const s = this.ctx.state;
    if (s === 'running') return true;
    // A resume() is in flight from a user gesture: let the sound queue.
    return s === 'suspended' && performance.now() - this._wakeAt < 400;
  }

  woke() {
    this._wakeAt = typeof performance !== 'undefined' ? performance.now() : 0;
  }

  // ---- voices ---------------------------------------------------------------

  /**
   * Open a voice in category `cat`. Returns null (and the sound is skipped)
   * when the context cannot play. opts: pan, gain, pos {x, z} (positional:
   * pan and gain follow the rider, see engine tick), far (extra air filter).
   */
  voice(cat, { pan = 0, gain = 1, pos = null } = {}) {
    const def = CATS[cat] || CATS.sfx;
    if (!this.live) {
      this.stats.skipped++;
      return null;
    }
    if (++this._sweepN >= 24) this.sweep();
    const list = this.active[cat] || (this.active[cat] = []);
    while (list.length >= def.cap) this._steal(list);
    const c = this.ctx;
    const now = this.now;
    const out = c.createGain();
    let g0 = gain;
    if (pos && this.listener) {
      const sp = spatial(pos, this.listener);
      pan = sp.pan;
      g0 = gain * sp.g;
    }
    out.gain.value = g0;
    let tail = out;
    let panner = null;
    if ((pan || pos) && c.createStereoPanner) {
      panner = c.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      out.connect(panner);
      tail = panner;
    }
    tail.connect(this.buses[def.bus]);
    const v = {
      cat,
      t0: now,
      end: now + 0.05,
      peak: 0,
      out,
      panner,
      pos,
      base: gain,
      nodes: panner ? 2 : 1,
      srcs: [],
      live: 0,
      dead: false,
      pitch: def.pitch ? this.pitchAt(now) : 1,
      update: null, // optional fn(v, t, listener) for tracked voices
    };
    this.stats.created += v.nodes;
    this.stats.voices++;
    this.stats.byCat[cat] = (this.stats.byCat[cat] || 0) + v.nodes;
    list.push(v);
    this.all.add(v);
    return v;
  }

  /** Count a node built inside voice `v`. Returns the node. */
  node(v, n) {
    v.nodes++;
    this.stats.created++;
    this.stats.byCat[v.cat]++;
    return n;
  }

  /** Register a scheduled source of `v`: start/stop and free on end. */
  play(v, src, start, stop) {
    src.start(start);
    src.stop(stop);
    v.srcs.push(src);
    v.live++;
    if (stop > v.end) v.end = stop;
    src.onended = () => {
      if (--v.live <= 0) this.release(v);
    };
  }

  /** Fade voice `v` out over `fade` s and stop its sources. */
  stop(v, fade = 0.05, at = this.now) {
    if (!v || v.dead) return;
    const g = v.out.gain;
    try {
      g.cancelScheduledValues(at);
      g.setValueAtTime(g.value, at);
      g.linearRampToValueAtTime(0, at + fade);
      for (const s of v.srcs) s.stop(at + fade + 0.01);
    } catch {
      /* a source already stopped */
    }
    v.end = Math.min(v.end, at + fade + 0.01);
    v.update = null;
    v.stopping = true;
    const list = this.active[v.cat];
    const i = list ? list.indexOf(v) : -1;
    if (i >= 0) list.splice(i, 1);
  }

  release(v) {
    if (v.dead) return;
    v.dead = true;
    try {
      v.out.disconnect();
      v.panner?.disconnect();
    } catch {
      /* already disconnected */
    }
    const list = this.active[v.cat];
    const i = list ? list.indexOf(v) : -1;
    if (i >= 0) list.splice(i, 1);
    this.all.delete(v);
    this.stats.released += v.nodes;
    v.srcs.length = 0;
    v.update = null;
  }

  // The voice that would be missed least: lowest estimated current level,
  // and among similar levels the oldest.
  _steal(list) {
    const now = this.now;
    let best = 0;
    let bestScore = Infinity;
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      const len = Math.max(0.05, v.end - v.t0);
      const level = v.peak * v.base * Math.exp(-(now - v.t0) / (len * 0.35));
      const score = level - (now - v.t0) * 1e-3;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    const v = list[best];
    this.stats.stolen++;
    this.stop(v, 0.02);
    if (list[best] === v) list.splice(best, 1);
  }

  /** Free anything whose sources should long since have ended. */
  sweep() {
    this._sweepN = 0;
    const now = this.now;
    for (const v of this.all) if (!v.update && now > v.end + 1.5) this.release(v);
  }

  /** Stop every voice in the given categories (shift end, quit). */
  stopCats(cats, fade = 0.15) {
    for (const cat of cats) for (const v of [...(this.active[cat] || [])]) this.stop(v, fade);
  }

  /**
   * Re-pan and re-level every positional voice for the listener (the rider)
   * and run tracked voices' update functions. Called from the engine tick.
   */
  follow(listener, dt) {
    this.listener = listener;
    if (!listener) return;
    const now = this.now;
    for (const v of this.all) {
      if (v.dead) continue;
      if (v.update) v.update(v, now, listener, dt);
      if (v.dead || !v.pos || v.end < now) continue;
      const sp = spatial(v.pos, listener);
      v.panner?.pan.setTargetAtTime(sp.pan, now, 0.05);
      if (!v.stopping) v.out.gain.setTargetAtTime(v.base * sp.g, now, 0.05);
    }
  }

  /** Live nodes created by voices and not yet freed. */
  get voiceNodes() {
    return this.stats.created - this.stats.released;
  }

  counts() {
    const out = {};
    for (const [k, l] of Object.entries(this.active)) if (l.length) out[k] = l.length;
    return out;
  }

  // ---- ducking and slow motion ---------------------------------------------

  /** Duck music + ambience to `level` for `hold` s (stings, intro cards). */
  duck(level = 0.35, hold = 1, release = 0.5) {
    const g = this.bedSting.gain;
    const now = this.now;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(level, now, 0.03);
    g.setTargetAtTime(1, now + hold, release / 3);
  }

  /**
   * The slow-motion beat (mirrors core/Time.slowmo): the world low-passes,
   * music and ambience duck, new world sounds drop in pitch. Front (the crash
   * itself) and UI are left alone.
   */
  slowmo(scale = 0.22, hold = 0.2, ease = 0.22) {
    const now = this.now;
    this._slow = { t0: now, scale, hold, ease: Math.max(ease, 0.05) };
    const lp = this.slowLP.frequency;
    const bed = this.bedSlow.gain;
    const back = hold + ease + 0.35; // the ear lags the picture a little
    lp.cancelScheduledValues(now);
    lp.setTargetAtTime(cutoffFor(scale), now, 0.015);
    lp.setTargetAtTime(20000, now + hold, back / 3);
    bed.cancelScheduledValues(now);
    bed.setTargetAtTime(0.25 + 0.5 * scale, now, 0.02);
    bed.setTargetAtTime(1, now + hold, back / 3);
  }

  /** Drive the slow-motion parameters straight from a live time scale. */
  followScale(scale) {
    const now = this.now;
    const s = clamp(scale, 0, 1);
    const slow = s < 0.5;
    if (!slow && !this._following) return;
    this._following = slow;
    this.slowLP.frequency.setTargetAtTime(slow ? cutoffFor(s) : 20000, now, 0.03);
    this.bedSlow.gain.setTargetAtTime(slow ? 0.25 + 0.5 * s : 1, now, 0.05);
    this._liveScale = s;
  }

  /** Pitch multiplier for a world sound starting at time t. */
  pitchAt(t) {
    let scale = 1;
    if (this._liveScale != null && this._following) scale = this._liveScale;
    const s = this._slow;
    if (s) {
      const dt = t - s.t0;
      let k = 1;
      if (dt < s.hold) k = s.scale;
      else if (dt < s.hold + s.ease) k = s.scale + (1 - s.scale) * ((dt - s.hold) / s.ease);
      else this._slow = null;
      scale = Math.min(scale, k);
    }
    return scale >= 0.999 ? 1 : 0.62 + 0.38 * scale;
  }
}

/**
 * Pan and distance gain of a world position for the listener. The rider rides
 * toward −z with +x on the right (both cameras look down the street). Gain
 * falls as 10 / (10 + d) and a little more for things already behind.
 */
export function spatial(pos, L) {
  const dx = pos.x - L.x;
  const dz = pos.z - L.z;
  const d = Math.hypot(dx, dz);
  return { pan: clamp(dx / (Math.abs(dx) + 5), -0.95, 0.95), g: (10 / (10 + d)) * (dz > 6 ? 0.75 : 1), d };
}

function cutoffFor(scale) {
  return 380 + 19600 * scale * scale;
}
