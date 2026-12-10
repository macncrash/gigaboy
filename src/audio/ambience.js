// Ambience: a bed per mood (built once; moods only re-balance its layers) and
// spot sounds from the street — birds, a mower, crickets, rain on roofs and
// gutters, the city's hum, a far dog and train at night, the odd bizarro
// things — plus sounds placed on real lots (wind chimes, sprinklers, a radio
// through a window, kids, a basketball) that pan and fade as you ride past.
//
// Bed layers (all persistent):
//   air      pink noise, lowpassed — wind in trees, the open sky
//   hum      pink noise at ~150 Hz + a faint 100/120 Hz drone — the city
//   crickets a stereo chorus buffer (computed at init)
//   rain     a stereo patter buffer + a gutter trickle (bandpassed, wobbling)
//   mower    a far two-stroke buzz wandering in level
//   odd      two beating sines and a warbling third (bizarro)
import { SFX } from './sfx.js';
import { rand } from './synth.js';

// Layer levels per mood, and spot sounds: [name, minGap, maxGap, placement].
// placement: 'lot' (a real lot ahead, positional), 'far' (distant, panned, no position), 'any'.
const MOODS = {
  morning: { air: 0.03, hum: 0.012, crickets: 0, rain: 0, gutter: 0, mower: 0.04, odd: 0, spots: [['bird', 1.2, 3.5, 'any'], ['windChime', 14, 26, 'lot'], ['sprinkler', 18, 34, 'lot'], ['bark', 40, 70, 'far']] },
  noon: { air: 0.025, hum: 0.05, crickets: 0, rain: 0, gutter: 0, mower: 0.02, odd: 0, spots: [['bird', 3, 7, 'any'], ['kids', 14, 26, 'lot'], ['basketball', 18, 32, 'lot'], ['radio', 24, 40, 'lot'], ['hornFar', 16, 30, 'far'], ['bark', 30, 55, 'far']] },
  sunset: { air: 0.03, hum: 0.03, crickets: 0.2, rain: 0, gutter: 0, mower: 0, odd: 0, cricketRamp: 45, spots: [['bird', 5, 11, 'any'], ['windChime', 16, 30, 'lot'], ['basketball', 22, 36, 'lot'], ['kids', 26, 45, 'lot'], ['bark', 28, 50, 'far']] },
  rain: { air: 0.05, hum: 0.025, crickets: 0, rain: 0.4, gutter: 0.04, mower: 0, odd: 0, spots: [['wetPass', 9, 18, 'far'], ['bark', 45, 80, 'far']] },
  overcast: { air: 0.05, hum: 0.03, crickets: 0, rain: 0, gutter: 0, mower: 0, odd: 0, spots: [['bird', 6, 14, 'any'], ['bark', 40, 70, 'far']] },
  night: { air: 0.02, hum: 0.02, crickets: 0.28, rain: 0, gutter: 0, mower: 0, odd: 0, spots: [['bark', 12, 24, 'far'], ['trainFar', 32, 55, 'far'], ['owl', 18, 36, 'far'], ['radio', 30, 50, 'lot']] },
  none: { air: 0, hum: 0, crickets: 0, rain: 0, gutter: 0, mower: 0, odd: 0, spots: [] },
  bizarro: { air: 0.03, hum: 0.01, crickets: 0.08, rain: 0, gutter: 0, mower: 0, odd: 0.014, spots: [['whale', 7, 13, 'far'], ['backBird', 4, 9, 'any'], ['windChime', 12, 20, 'lot']] },
};

// Spot kinds the neighbourhood package voices itself (ambient:* events):
// when one has been heard this shift, our own synthetic version stands down.
const LIVE_KINDS = { kids: 'kids', sprinkler: 'sprinkler', bark: 'bark', radio: 'radio', basketball: 'basketball', windChime: 'windChime' };

export function moodFor(preset = '', rain = true) {
  const p = String(preset);
  if (/bizarro/.test(p)) return 'bizarro';
  if (/rain|storm/.test(p)) return rain ? 'rain' : 'overcast';
  if (/overcast/.test(p)) return 'overcast';
  if (/night/.test(p)) return 'night';
  if (/sunset|dusk|evening/.test(p)) return 'sunset';
  if (/noon|day/.test(p)) return 'noon';
  return 'morning';
}

export class Ambience {
  constructor(mixer, synth) {
    this.m = mixer;
    this.s = synth;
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
    const out = mixer.buses.amb;
    const loop = (buf) => {
      const s = fx(c.createBufferSource());
      s.buffer = buf;
      s.loop = true;
      return s;
    };
    const pink = loop(synth.buf.pink);
    this.air = g(0, out);
    pink.connect(bq('lowpass', 700)).connect(this.air);
    this.hum = g(0, out);
    pink.connect(bq('lowpass', 150, 0.5)).connect(this.hum);
    const drone = osc('sine', 100);
    const drone2 = osc('sine', 120);
    const droneG = g(0.12, this.hum);
    drone.connect(droneG);
    drone2.connect(droneG);
    this.gutter = g(0, out);
    const gAM = g(0.6);
    pink.connect(bq('bandpass', 950, 1.6)).connect(gAM).connect(this.gutter);
    const gLfo = osc('sine', 0.37);
    const gDepth = g(0.4);
    gLfo.connect(gDepth).connect(gAM.gain);

    const crick = loop(synth.crickets());
    this.crickets = g(0, out);
    crick.connect(this.crickets);
    const rain = loop(synth.rain());
    this.rain = g(0, out);
    rain.connect(bq('lowpass', 7000)).connect(this.rain);

    // Mower: a two-stroke at ~26 Hz with its harmonics, far away (lowpassed),
    // drifting in and out as it turns at the ends of the lawn.
    const mowA = osc('sawtooth', 26);
    const mowB = osc('square', 52.3);
    const mowF = bq('lowpass', 420);
    const mowAM = g(0.6);
    this.mower = g(0, out);
    mowA.connect(mowF);
    mowB.connect(g(0.3, mowF));
    mowF.connect(mowAM).connect(this.mower);
    const mowLfo = osc('sine', 0.06);
    const mowDepth = g(0.4);
    mowLfo.connect(mowDepth).connect(mowAM.gain);
    const mowWob = osc('sine', 0.21);
    const mowWobD = g(45);
    mowWob.connect(mowWobD);
    mowWobD.connect(mowA.detune);
    mowWobD.connect(mowB.detune);

    // Bizarro: 110 Hz against 113.6 Hz (a slow 3.6 Hz beating) and a
    // triangle a twelfth up with a seasick vibrato.
    const oddA = osc('sine', 110);
    const oddB = osc('sine', 113.6);
    const oddC = osc('triangle', 330);
    const oddV = osc('sine', 0.4);
    const oddVD = g(55);
    oddV.connect(oddVD).connect(oddC.detune);
    this.odd = g(0, out);
    const oddF = bq('lowpass', 900);
    oddA.connect(oddF);
    oddB.connect(oddF);
    oddC.connect(g(0.4, oddF));
    oddF.connect(this.odd);

    const t = c.currentTime;
    for (const s of [pink, drone, drone2, gLfo, crick, rain, mowA, mowB, mowLfo, mowWob, oddA, oddB, oddC, oddV]) s.start(t, 0);
    this.mood = 'morning';
    this._next = {};
    this._seen = new Set();
    this.street = null;
  }

  /** Re-balance the bed for a mood (fades over a couple of seconds). */
  setMood(mood, { instant = false } = {}) {
    const M = MOODS[mood] || MOODS.morning;
    this.mood = MOODS[mood] ? mood : 'morning';
    const t = this.m.now;
    const tc = instant ? 0.01 : 0.8;
    for (const k of ['air', 'hum', 'rain', 'gutter', 'mower', 'odd']) {
      this[k].gain.cancelScheduledValues(t);
      this[k].gain.setTargetAtTime(M[k], t, tc);
    }
    const cg = this.crickets.gain;
    cg.cancelScheduledValues(t);
    if (M.cricketRamp && !instant) {
      // Sunset: the crickets start up one by one over the first minute.
      cg.setValueAtTime(0.0001, t);
      cg.linearRampToValueAtTime(M.crickets * 0.15, t + M.cricketRamp * 0.3);
      cg.linearRampToValueAtTime(M.crickets, t + M.cricketRamp);
    } else cg.setTargetAtTime(M.crickets, t, tc);
    this._next = {};
    for (const [name, lo, hi] of M.spots) this._next[name] = t + rand(lo * 0.3, hi * 0.6);
  }

  /** A new shift: forget which ambient:* kinds the street has voiced. */
  reset(street = null) {
    this._seen.clear();
    this.street = street;
  }

  /** The neighbourhood voiced a kind itself (ambient:* event). */
  heard(kind) {
    if (kind) this._seen.add(kind);
  }

  // Spot sounds, called from the engine tick. listener = rider position.
  tick(a, listener) {
    const M = MOODS[this.mood];
    if (!M) return;
    const t = this.m.now;
    for (const [name, lo, hi, place] of M.spots) {
      if (t < (this._next[name] ?? 0)) continue;
      this._next[name] = t + rand(lo, hi);
      if (LIVE_KINDS[name] && this._seen.has(LIVE_KINDS[name])) continue;
      const o = this._place(place, listener);
      if (!o) continue;
      if (name === 'bark') o.size = rand(0.3, 0.9);
      SFX[name]?.(a, o);
    }
  }

  // Where a spot sound comes from: a real lot ahead (positional), somewhere
  // far (quiet, panned, no position) or anywhere near (birds).
  _place(place, L) {
    if (place === 'far') return { pan: rand(-0.85, 0.85), gain: rand(0.35, 0.7) };
    if (place === 'any' || !L) return { pan: rand(-0.8, 0.8), gain: rand(0.6, 1) };
    const lots = this.street?.lots;
    if (!lots?.length) return { pan: rand(-0.7, 0.7), gain: 0.6 };
    // A lot 15–60 m ahead (the rider rides toward −z).
    let best = null;
    let n = 0;
    for (const lot of lots) {
      const z = lot.slotZ ?? lot.porch?.z ?? lot.group?.position?.z;
      if (z == null) continue;
      const ahead = L.z - z;
      if (ahead < 15 || ahead > 60) continue;
      if (Math.random() * ++n < 1) best = { lot, z }; // reservoir pick
    }
    if (!best) return { pan: rand(-0.7, 0.7), gain: 0.5 };
    const side = best.lot.side || (Math.random() < 0.5 ? -1 : 1);
    return { pos: { x: side * rand(8, 13), z: best.z }, gain: 1 };
  }
}
