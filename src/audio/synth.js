// Synth primitives. Every sound in the game is built from these, inside a
// mixer voice (mixer.js): oscillators with an envelope, filtered noise,
// modal "rings" (sets of decaying partials for metal, glass, wood, bells) and
// a small formant voice for barks, shouts and kids. Nothing here loads a file:
// the few buffers (white / pink noise, a cricket chorus, rain patter) are
// computed once at init from a fixed seed.
//
// All frequencies are multiplied by the voice's pitch (slow motion drops it).

const MAX_PARTIAL_HZ = 14000; // ring(): partials above this are dropped

export const rand = (a, b) => a + Math.random() * (b - a); // audio variety only (never gameplay)
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Formants (F1, F2, F3 in Hz) of a few vowels, adult voice.
const VOWELS = {
  a: [800, 1150, 2900],
  e: [500, 1750, 2500],
  i: [300, 2200, 3000],
  o: [450, 800, 2830],
  u: [325, 700, 2530],
  er: [500, 1350, 1700],
};

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Synth {
  constructor(mixer) {
    this.m = mixer;
    this.ctx = mixer.ctx;
    this.sr = this.ctx.sampleRate;
    this.buf = { white: this._white(2, 1), pink: this._pink(4, 2) };
  }

  // ---- buffers (computed once) -----------------------------------------

  _white(sec, seed) {
    const n = Math.floor(this.sr * sec);
    const b = this.ctx.createBuffer(1, n, this.sr);
    const d = b.getChannelData(0);
    const r = seeded(seed);
    for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
    return b;
  }

  // Pink-ish noise (Paul Kellet's economy filter): wind, rain beds, rumble.
  _pink(sec, seed) {
    const n = Math.floor(this.sr * sec);
    const b = this.ctx.createBuffer(1, n, this.sr);
    const d = b.getChannelData(0);
    const r = seeded(seed);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) {
      const w = r() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = b0 + b1 + b2 + w * 0.1848;
    }
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
    for (let i = 0; i < n; i++) d[i] /= peak;
    return b;
  }

  /** A stereo chorus of field crickets: short 4.6–5.3 kHz pulse trains. */
  crickets() {
    if (this.buf.crickets) return this.buf.crickets;
    const sec = 7;
    const n = Math.floor(this.sr * sec);
    const b = this.ctx.createBuffer(2, n, this.sr);
    const L = b.getChannelData(0);
    const R = b.getChannelData(1);
    const r = seeded(7);
    for (let k = 0; k < 9; k++) {
      const f = 4400 + r() * 900;
      const amp = 0.08 + r() * 0.22;
      const pan = r() * 2 - 1;
      const gl = amp * Math.sqrt(0.5 * (1 - pan));
      const gr = amp * Math.sqrt(0.5 * (1 + pan));
      const period = 0.45 + r() * 0.6; // one chirp per period
      const pulses = 2 + Math.floor(r() * 3);
      let t = r() * period;
      while (t < sec - 0.3) {
        for (let p = 0; p < pulses; p++) {
          const s0 = Math.floor((t + p * 0.032) * this.sr);
          const len = Math.floor(0.018 * this.sr);
          for (let i = 0; i < len && s0 + i < n; i++) {
            const e = Math.sin((Math.PI * i) / len) ** 2;
            const x = Math.sin((2 * Math.PI * f * (s0 + i)) / this.sr) * e;
            L[s0 + i] += x * gl;
            R[s0 + i] += x * gr;
          }
        }
        t += period * (0.9 + r() * 0.2);
      }
    }
    return (this.buf.crickets = b);
  }

  /** Stereo rain: a hiss bed plus thousands of tiny drop transients and a few plinks. */
  rain() {
    if (this.buf.rain) return this.buf.rain;
    const sec = 4;
    const n = Math.floor(this.sr * sec);
    const b = this.ctx.createBuffer(2, n, this.sr);
    const ch = [b.getChannelData(0), b.getChannelData(1)];
    const r = seeded(11);
    // Hiss: lowpassed white, a little different per channel.
    for (let c = 0; c < 2; c++) {
      let y = 0;
      for (let i = 0; i < n; i++) {
        y += 0.35 * (r() * 2 - 1 - y);
        ch[c][i] = y * 0.18;
      }
    }
    // Drops on roofs and leaves: 1–4 ms decaying noise ticks, power-law sizes.
    const drops = Math.floor(sec * 1400);
    for (let k = 0; k < drops; k++) {
      const s0 = Math.floor(r() * (n - 400));
      const amp = 0.04 + 0.5 * Math.pow(r(), 4);
      const len = Math.floor((0.001 + r() * 0.003) * this.sr);
      const pan = r();
      for (let i = 0; i < len; i++) {
        const x = (r() * 2 - 1) * amp * Math.exp((-5 * i) / len);
        ch[0][s0 + i] += x * (1 - pan);
        ch[1][s0 + i] += x * pan;
      }
    }
    // Gutter / sill plinks: short ringing sines.
    for (let k = 0; k < sec * 6; k++) {
      const s0 = Math.floor(r() * (n - 3000));
      const f = 1800 + r() * 2600;
      const len = Math.floor(0.05 * this.sr);
      const c = r() < 0.5 ? 0 : 1;
      const amp = 0.05 + r() * 0.08;
      for (let i = 0; i < len; i++) ch[c][s0 + i] += Math.sin((2 * Math.PI * f * i) / this.sr) * amp * Math.exp((-8 * i) / len);
    }
    // Seamless loop: crossfade the last 50 ms into the start.
    const x = Math.floor(0.05 * this.sr);
    for (let c = 0; c < 2; c++) {
      const d = ch[c];
      for (let i = 0; i < x; i++) {
        const w = i / x;
        d[i] = d[i] * w + d[n - x + i] * (1 - w);
      }
    }
    return (this.buf.rain = b);
  }

  // ---- primitives ------------------------------------------------------------

  _env(v, g, t, peak, attack, hold, dur) {
    const p = Math.max(1e-4, peak);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(p, t + attack);
    if (hold > 0) g.gain.setValueAtTime(p, t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + hold + 0.005));
    if (p > v.peak) v.peak = p;
  }

  /**
   * Oscillator note. o: f, dur, type, peak, to (glide target), glide (s, default
   * dur), attack, hold, vib (cents), vibRate, detune (cents), lp (Hz), lpTo, q.
   */
  tone(v, t, o) {
    if (!v) return null;
    const c = this.ctx;
    const m = this.m;
    const { f, dur = 0.2, type = 'sine', peak = 0.2, to = 0, glide = 0, attack = 0.005, hold = 0, vib = 0, vibRate = 6, detune = 0, lp = 0, lpTo = 0, q = 0.7 } = o;
    const p = v.pitch;
    const osc = m.node(v, c.createOscillator());
    osc.type = type;
    osc.frequency.setValueAtTime(f * p, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to * p), t + (glide || dur));
    if (detune) osc.detune.value = detune;
    if (vib) {
      const lfo = m.node(v, c.createOscillator());
      const depth = m.node(v, c.createGain());
      lfo.frequency.value = vibRate;
      depth.gain.value = vib;
      lfo.connect(depth).connect(osc.detune);
      m.play(v, lfo, t, t + dur + 0.05);
    }
    let node = osc;
    if (lp) {
      const bq = m.node(v, c.createBiquadFilter());
      bq.type = 'lowpass';
      bq.frequency.setValueAtTime(lp, t);
      if (lpTo) bq.frequency.exponentialRampToValueAtTime(lpTo, t + dur);
      bq.Q.value = q;
      osc.connect(bq);
      node = bq;
    }
    const g = m.node(v, c.createGain());
    this._env(v, g, t, peak, attack, hold, dur);
    node.connect(g).connect(v.out);
    m.play(v, osc, t, t + dur + 0.03);
    return osc;
  }

  /**
   * Filtered noise burst. o: dur, peak, filter ('lowpass'|'highpass'|'bandpass'|null),
   * f, f2 (sweep target), q, attack, hold, rate (playback rate), buf ('white'|'pink'),
   * steep (two filters in series: 12 dB/oct skirts on a bandpass instead of 6).
   * Low thuds and rumbles default to pink noise — real ones are not white.
   */
  noise(v, t, o) {
    if (!v) return null;
    const c = this.ctx;
    const m = this.m;
    const { dur = 0.2, peak = 0.2, filter = null, f = 1000, f2 = 0, q = 0.7, attack = 0.004, hold = 0, rate = 1, steep = false } = o;
    const buf = o.buf || (filter === 'lowpass' && f <= 1200 ? 'pink' : 'white');
    const src = m.node(v, c.createBufferSource());
    src.buffer = this.buf[buf] || this.buf.white;
    src.loop = true;
    src.loopStart = 0;
    src.playbackRate.value = rate * v.pitch;
    let node = src;
    if (filter) {
      for (let i = 0; i < (steep ? 2 : 1); i++) {
        const bq = m.node(v, c.createBiquadFilter());
        bq.type = filter;
        bq.frequency.setValueAtTime(f * v.pitch, t);
        if (f2) bq.frequency.exponentialRampToValueAtTime(f2 * v.pitch, t + dur);
        bq.Q.value = q;
        node.connect(bq);
        node = bq;
      }
    }
    const g = m.node(v, c.createGain());
    this._env(v, g, t, peak, attack, hold, dur);
    node.connect(g).connect(v.out);
    // Random offset into the buffer so repeats do not sound identical.
    src.start(t, Math.random() * (src.buffer.duration - 0.05));
    src.stop(t + dur + 0.05);
    v.srcs.push(src);
    v.live++;
    if (t + dur + 0.05 > v.end) v.end = t + dur + 0.05;
    src.onended = () => {
      if (--v.live <= 0) m.release(v);
    };
    return src;
  }

  /**
   * Modal ring: decaying sine partials — struck metal, glass, wood, bells.
   * partials: [[ratio, amp, decayMul?], ...]; dur is the fundamental's decay.
   */
  ring(v, t, { f, dur = 0.5, peak = 0.15, partials = [[1, 1]], attack = 0.002, jitter = 0 }) {
    if (!v) return;
    for (const [r, a, k = 1] of partials) {
      const ff = f * r * (jitter ? 1 + (Math.random() - 0.5) * jitter : 1);
      if (ff > MAX_PARTIAL_HZ) continue; // inaudible / thin, and past Nyquist on some devices
      this.tone(v, t, { f: ff, dur: Math.max(0.03, (dur * k) / Math.pow(r, 0.35)), peak: peak * a, attack });
    }
  }

  /**
   * Formant voice: a buzzy source through three vowel resonances.
   * o: dur, f0, f0to, vowel, vowel2 (glide), peak, breath (0..1), vib (cents),
   * scale (formant scale: 1 adult, ~1.25 child, ~0.8 big dog), attack, rough.
   */
  vox(v, t, o) {
    if (!v) return;
    const c = this.ctx;
    const m = this.m;
    const { dur = 0.25, f0 = 180, f0to = 0, vowel = 'a', vowel2 = null, peak = 0.3, breath = 0.12, vib = 20, vibRate = 5.5, scale = 1, attack = 0.02, rough = 0 } = o;
    const p = v.pitch;
    const src = m.node(v, c.createOscillator());
    src.type = 'sawtooth';
    src.frequency.setValueAtTime(f0 * p, t);
    if (f0to) src.frequency.exponentialRampToValueAtTime(f0to * p, t + dur);
    if (vib || rough) {
      const lfo = m.node(v, c.createOscillator());
      const depth = m.node(v, c.createGain());
      lfo.frequency.value = rough ? 27 + rough * 20 : vibRate;
      lfo.type = rough ? 'square' : 'sine';
      depth.gain.value = rough ? 60 * rough : vib;
      lfo.connect(depth).connect(src.detune);
      m.play(v, lfo, t, t + dur + 0.05);
    }
    const mix = m.node(v, c.createGain());
    mix.gain.value = 1;
    const F = VOWELS[vowel] || VOWELS.a;
    const F2 = vowel2 ? VOWELS[vowel2] || F : null;
    const amps = [1, 0.6, 0.3];
    for (let i = 0; i < 3; i++) {
      const bq = m.node(v, c.createBiquadFilter());
      bq.type = 'bandpass';
      bq.frequency.setValueAtTime(F[i] * scale * p, t);
      if (F2) bq.frequency.linearRampToValueAtTime(F2[i] * scale * p, t + dur * 0.8);
      bq.Q.value = (F[i] * scale) / (70 + 30 * i);
      const g = m.node(v, c.createGain());
      g.gain.value = amps[i] * 2.2; // bandpassed saw is quiet: lift it back
      src.connect(bq).connect(g).connect(mix);
    }
    const env = m.node(v, c.createGain());
    this._env(v, env, t, peak, attack, dur * 0.45, dur);
    mix.connect(env).connect(v.out);
    m.play(v, src, t, t + dur + 0.03);
    if (breath > 0) this.noise(v, t, { dur: dur * 0.9, peak: peak * breath, filter: 'bandpass', f: F[1] * scale, q: 1.2, attack });
  }
}
