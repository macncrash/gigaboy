// One-shot sound designs, by name. Each takes (a, o): `a` = { m: Mixer, s: Synth }
// and an options bag (o.pan, o.gain, o.pos for positional sounds, o.delay in
// seconds, plus whatever the sound reads). Every design starts from what
// physically makes the noise — see the comment on each — and the b7 harness
// scenario renders every one offline and checks its numbers (peak, RMS,
// length, spectral centroid) against that intent (CATALOG below).
import { mtof, pick, rand } from './synth.js';

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const at = (a, o) => a.m.now + (o.delay || 0);
const V = (a, cat, o = {}, gain = 1) => a.m.voice(o.cat || cat, { pan: o.pan || 0, gain: (o.gain ?? 1) * gain, pos: o.pos || null });

// Struck sheet metal / frame tube / glass / wood partial sets.
const METAL = [[1, 1], [1.58, 0.7], [2.47, 0.5, 0.8], [3.9, 0.35, 0.6], [5.3, 0.2, 0.5]];
const FRAME = [[1, 1], [2.1, 0.6], [3.6, 0.4, 0.8], [5.2, 0.3, 0.6]];
const WOOD = [[1, 1], [2.3, 0.5, 0.6], [3.9, 0.25, 0.4]];
const BELL = [[1, 1], [2.76, 0.45], [5.4, 0.25], [8.9, 0.1, 0.6]];

export const FAMILY = {
  prius: 'car', sedan: 'car', minivan: 'car', slowcar: 'car', amazon: 'van', cybertruck: 'truck', train: 'truck',
  roomba: 'bot', servebot: 'bot', drone: 'drone', package: 'box', pothole: 'hole', bump: 'hump',
  karen: 'karen', ring: 'ring', dog: 'dog', ball: 'ball', jogger: 'person', kid: 'person',
};
const isVehicle = (fam) => fam === 'car' || fam === 'van' || fam === 'truck';

export const SFX = {
  // ---- throwing and delivering ------------------------------------------

  // A paper bag swung hard: air torn past it (band sweep up) and a cloth flick.
  throw(a, o) {
    const v = V(a, 'sfx', { ...o, pan: (o.side || 0) * 0.45 });
    const t = at(a, o);
    a.s.noise(v, t, { dur: 0.22, peak: 1, filter: 'bandpass', f: 500, f2: 1800, q: 1.5, attack: 0.04, buf: 'pink', steep: true });
    a.s.noise(v, t, { dur: 0.05, peak: 0.07, filter: 'bandpass', f: 3000, q: 1, attack: 0.002 });
  },

  // A bag landing on a wooden porch deck: a low body thump, the boards'
  // knock (a few wooden modes), the paper crinkle. Weight follows quality.
  deck(a, o) {
    const k = 0.55 + 0.45 * Math.max(0, Math.min(1, o.quality ?? 0.7));
    const v = V(a, 'sfx', o);
    const t = at(a, o);
    a.s.tone(v, t, { f: 95, to: 58, dur: 0.18, peak: 0.42 * k });
    a.s.ring(v, t, { f: 205 * rand(0.95, 1.05), dur: 0.13, peak: 0.2 * k, partials: WOOD });
    a.s.noise(v, t + 0.004, { dur: 0.1, peak: 0.03 * k, filter: 'bandpass', f: 2500, q: 1.2, attack: 0.002, steep: true });
  },

  // Into a steel mailbox: sheet-metal clank and a hollow thunk, then the
  // spring-loaded flag flipping up (a fast-vibrato "boing").
  mailbox(a, o) {
    const v = V(a, 'sfx', o);
    const t = at(a, o);
    a.s.ring(v, t, { f: 610, dur: 0.45, peak: 0.13, partials: METAL, jitter: 0.02 });
    a.s.tone(v, t, { f: 170, to: 90, dur: 0.12, peak: 0.3 });
    a.s.noise(v, t, { dur: 0.05, peak: 0.12, filter: 'bandpass', f: 2400, q: 1 });
    a.s.tone(v, t + 0.09, { f: 520, to: 760, dur: 0.3, type: 'triangle', peak: 0.07, vib: 90, vibRate: 26, attack: 0.01 });
  },

  // The pay-off chime after a clean delivery (a game cue, not a world sound):
  // climbs the pentatonic with the combo; bonus adds a bell.
  payoff(a, o) {
    const v = V(a, 'cue', o, 0.8);
    const t = at(a, o) + 0.03;
    const step = PENTA[Math.min(PENTA.length - 1, Math.max(0, (o.combo | 0) - 1))];
    const root = 72 + step;
    const notes = o.result === 'bonus' ? [0, 4, 7, 12, 16] : [0, 7, 12];
    notes.forEach((n, i) => a.s.tone(v, t + i * 0.055, { f: mtof(root + n), dur: 0.22, type: 'triangle', peak: 0.16 }));
    notes.forEach((n, i) => a.s.tone(v, t + i * 0.055, { f: mtof(root + n + 12), dur: 0.12, type: 'square', peak: 0.025 }));
    // (the bell's root stops climbing: with the combo its partials reached 28-75 kHz)
    if (o.result === 'bonus') a.s.ring(v, t + 0.28, { f: mtof(Math.min(root, 79) + 24), dur: 0.8, peak: 0.07, partials: BELL });
    if (o.bullseye) SFX.sparkle(a, { delay: (o.delay || 0) + 0.25, n: 5 });
    if (o.cashMult > 1) SFX.coin(a, { delay: (o.delay || 0) + 0.2 });
  },

  // A pane going: the crack of the hit, a dull thump of the frame, a bright
  // noisy burst of shattering, then shards ringing and tinkling down.
  glass(a, o) {
    const v = V(a, 'impact', o);
    const t = at(a, o);
    a.s.noise(v, t, { dur: 0.06, peak: 0.42, filter: 'highpass', f: 2600, attack: 0.001 });
    a.s.noise(v, t, { dur: 0.09, peak: 0.26, filter: 'lowpass', f: 700 });
    a.s.noise(v, t + 0.005, { dur: 0.75, peak: 0.22, filter: 'bandpass', f: 5200, q: 0.6, attack: 0.003 });
    for (let i = 0; i < 10; i++) a.s.tone(v, t + 0.01 + i * rand(0.02, 0.05), { f: rand(2600, 7400), dur: rand(0.06, 0.22), peak: 0.05, attack: 0.001 });
    for (let i = 0; i < 7; i++) a.s.tone(v, t + rand(0.35, 0.95), { f: rand(3000, 8000), dur: rand(0.04, 0.12), peak: 0.025, attack: 0.001 });
  },

  // You broke a customer's window: a low "uh-oh" under the glass.
  uhoh(a, o) {
    const v = V(a, 'cue', o);
    const t = at(a, o) + 0.12;
    a.s.tone(v, t, { f: mtof(64), dur: 0.16, type: 'triangle', peak: 0.12 });
    a.s.tone(v, t + 0.17, { f: mtof(60), dur: 0.32, type: 'triangle', peak: 0.12, vib: 25 });
  },

  // A throw that lands on nothing: food bag on grass or road — a soft thud
  // and a wet squelch.
  miss(a, o) {
    const v = V(a, 'sfx', o);
    const t = at(a, o);
    a.s.noise(v, t, { dur: 0.16, peak: 0.3, filter: 'lowpass', f: 650, f2: 200 });
    a.s.tone(v, t, { f: o.reason === 'short' ? 150 : 175, to: 70, dur: 0.14, peak: 0.22 });
    a.s.noise(v, t + 0.02, { dur: 0.12, peak: 0.12, filter: 'bandpass', f: 900, f2: 320, q: 3, buf: 'pink', steep: true });
  },

  // An order slipped past: a disappointed two-note cue.
  orderMissed(a, o) {
    const v = V(a, 'cue', o);
    const t = at(a, o);
    a.s.tone(v, t, { f: mtof(67), dur: 0.16, type: 'triangle', peak: 0.11 });
    a.s.tone(v, t + 0.13, { f: mtof(62), dur: 0.3, type: 'triangle', peak: 0.11 });
  },

  // ---- hazards ------------------------------------------------------------

  /** Contact with a hazard: the thing you hit (family) at a strength. */
  contact(a, o) {
    const fam = FAMILY[o.kind] || 'bot';
    const k = o.k ?? 1;
    const v = V(a, 'impact', o);
    const t = at(a, o);
    const s = a.s;
    if (isVehicle(fam)) {
      // Bodywork: a crumpling noise falling in brightness, a hollow panel
      // thud, steel ringing, glass tinkle off the lamps.
      s.noise(v, t, { dur: 0.32 * k, peak: 0.5 * k, filter: 'lowpass', f: 2400, f2: 300, buf: 'pink' });
      s.tone(v, t, { f: fam === 'truck' ? 70 : 95, to: 45, dur: 0.25, peak: 0.45 * k });
      s.ring(v, t + 0.005, { f: fam === 'van' ? 230 : 310, dur: 0.4, peak: 0.1 * k, partials: METAL, jitter: 0.03 });
      for (let i = 0; i < 4; i++) s.tone(v, t + 0.03 + i * rand(0.02, 0.06), { f: rand(3000, 6000), dur: rand(0.05, 0.15), peak: 0.025 * k, attack: 0.001 });
    } else if (fam === 'bot' || fam === 'drone') {
      // Plastic shell and a small motor: a hard clack, rattle, a dying bleep.
      s.noise(v, t, { dur: 0.12, peak: 0.4 * k, filter: 'bandpass', f: 1800, q: 1.2, steep: true });
      s.ring(v, t, { f: fam === 'drone' ? 900 : 640, dur: 0.18, peak: 0.08 * k, partials: FRAME, jitter: 0.05 });
      s.tone(v, t + 0.05, { f: 1400, to: 300, dur: 0.3, type: 'square', peak: 0.05 * k, lp: 2500 });
      s.tone(v, t, { f: 120, to: 70, dur: 0.12, peak: 0.25 * k });
    } else if (fam === 'box') {
      // Cardboard parcel: a dull hollow thump and paper scuff.
      s.tone(v, t, { f: 110, to: 70, dur: 0.14, peak: 0.4 * k });
      s.noise(v, t, { dur: 0.1, peak: 0.25 * k, filter: 'bandpass', f: 900, q: 0.9, buf: 'pink', steep: true });
    } else if (fam === 'hole') {
      // Front wheel into a pothole: tyre bottoming out (low clunk) and the
      // frame rattling.
      s.tone(v, t, { f: 85, to: 48, dur: 0.2, peak: 0.5 * k });
      s.noise(v, t, { dur: 0.1, peak: 0.25 * k, filter: 'lowpass', f: 600 });
      s.ring(v, t + 0.02, { f: 520, dur: 0.2, peak: 0.06 * k, partials: FRAME, jitter: 0.05 });
    } else if (fam === 'hump') {
      // Rubber speed bump: a soft double thud (front, then rear wheel).
      s.tone(v, t, { f: 90, to: 60, dur: 0.14, peak: 0.35 * k });
      s.tone(v, t + 0.12, { f: 85, to: 55, dur: 0.14, peak: 0.28 * k });
    } else if (fam === 'karen') {
      SFX.shout(a, { ...o, mood: 'angry' });
    } else if (fam === 'ring') {
      // Doorbell camera: the laser zaps you and the homeowner yells.
      s.tone(v, t, { f: 1900, to: 140, dur: 0.3, type: 'sawtooth', peak: 0.1 * k, lp: 4000 });
      s.noise(v, t, { dur: 0.25, peak: 0.06 * k, filter: 'highpass', f: 2600 });
      SFX.shout(a, { ...o, mood: 'angry', delay: (o.delay || 0) + 0.25 });
    } else if (fam === 'dog') {
      SFX.bark(a, { ...o, size: 0.6, n: 1, cat: 'hazard' });
      s.tone(v, t, { f: 100, to: 60, dur: 0.12, peak: 0.25 * k });
    } else if (fam === 'ball') {
      SFX.bounce(a, { ...o, cat: 'impact' });
    } else {
      s.tone(v, t, { f: 100, to: 60, dur: 0.15, peak: 0.35 * k });
      s.noise(v, t, { dur: 0.1, peak: 0.2 * k, filter: 'lowpass', f: 800 });
    }
  },

  // Rubber bump: the hop over a speed bump / a light knock with no damage.
  bumpHit(a, o) {
    const v = V(a, 'sfx', o);
    const t = at(a, o);
    a.s.tone(v, t, { f: 95, to: 60, dur: 0.16, peak: 0.38 });
    a.s.noise(v, t, { dur: 0.08, peak: 0.16, filter: 'lowpass', f: 400 });
  },

  // Star power smashes through: crunch + a bright coin "ka-ching".
  smash(a, o) {
    SFX.contact(a, { ...o, k: 0.8 });
    SFX.coin(a, { delay: (o.delay || 0) + 0.08 });
    const v = V(a, 'cue', o);
    a.s.tone(v, at(a, o) + 0.05, { f: mtof(84), to: mtof(96), dur: 0.25, type: 'square', peak: 0.05 });
  },

  // The shield takes it: a hollow "bwong" with a shimmer.
  shield(a, o) {
    const v = V(a, 'sfx', o);
    const t = at(a, o);
    a.s.tone(v, t, { f: 220, to: 440, dur: 0.45, peak: 0.28 });
    a.s.tone(v, t, { f: 330, to: 990, dur: 0.4, type: 'triangle', peak: 0.1 });
    a.s.noise(v, t, { dur: 0.15, peak: 0.025, filter: 'highpass', f: 3000 });
  },

  // A hazard announces itself — what that thing would really do.
  telegraph(a, o) {
    const fam = FAMILY[o.kind] || 'bot';
    const pan = (o.side || 0) * 0.55;
    const t = at(a, o);
    const s = a.s;
    if (isVehicle(fam) && o.kind !== 'prius') {
      // Car horn: two detuned reeds a major third apart, a double toot.
      const v = V(a, 'hazard', { ...o, pan });
      const f = fam === 'truck' ? 196 : fam === 'van' ? 247 : 330;
      for (const d of [0, 0.24]) {
        s.tone(v, t + d, { f, dur: 0.18, type: 'sawtooth', peak: 0.07, hold: 0.1, attack: 0.012, lp: 2400 });
        s.tone(v, t + d, { f: f * 1.26, dur: 0.18, type: 'sawtooth', peak: 0.055, hold: 0.1, attack: 0.012, lp: 2400 });
      }
    } else if (o.kind === 'prius') {
      // A hybrid backing out: its pedestrian-warning chime.
      const v = V(a, 'hazard', { ...o, pan });
      for (let i = 0; i < 3; i++) s.tone(v, t + i * 0.32, { f: 1320, dur: 0.16, peak: 0.06, attack: 0.008 });
    } else if (fam === 'karen') {
      SFX.shout(a, { ...o, pan, mood: 'excuse' });
    } else if (fam === 'ring') {
      // The doorbell itself: "ding-dong".
      const v = V(a, 'hazard', { ...o, pan });
      s.ring(v, t, { f: 659, dur: 0.9, peak: 0.09, partials: BELL });
      s.ring(v, t + 0.42, { f: 523, dur: 1.1, peak: 0.09, partials: BELL });
    } else if (fam === 'dog') {
      SFX.bark(a, { ...o, pan, n: 3, size: 0.8, cat: 'hazard' });
    } else if (fam === 'hole' || fam === 'hump') {
      // Nothing makes a noise; a soft woodblock tick marks it (accessibility).
      const v = V(a, 'cue', { ...o, pan }, 0.7);
      s.ring(v, t, { f: 880, dur: 0.08, peak: 0.08, partials: WOOD });
      s.ring(v, t + 0.12, { f: 660, dur: 0.1, peak: 0.08, partials: WOOD });
    } else if (fam === 'drone') {
      const v = V(a, 'hazard', { ...o, pan });
      s.tone(v, t, { f: 180, to: 240, dur: 0.6, type: 'sawtooth', peak: 0.05, attack: 0.15, lp: 2000 });
    } else if (fam === 'ball') {
      SFX.bounce(a, { ...o, pan, n: 3, cat: 'hazard' });
    } else {
      // Robots: a polite two-tone bleep.
      const v = V(a, 'hazard', { ...o, pan });
      s.tone(v, t, { f: 880, dur: 0.09, type: 'square', peak: 0.045, lp: 3500 });
      s.tone(v, t + 0.11, { f: 660, dur: 0.12, type: 'square', peak: 0.045, lp: 3500 });
    }
  },

  // Something tears past close: the air (band sweep falling, Doppler), and
  // for vehicles the engine note dropping as it goes by. Pan travels out to
  // the side it passed on.
  whoosh(a, o) {
    const fam = FAMILY[o.kind] || 'bot';
    const side = o.side || 0;
    const v = V(a, 'sfx', { ...o, pan: side * 0.3 });
    if (!v) return;
    const t = at(a, o);
    v.panner?.pan.setValueAtTime(side * 0.3, t);
    v.panner?.pan.linearRampToValueAtTime(side * 0.95, t + 0.35);
    if (isVehicle(fam)) {
      a.s.noise(v, t, { dur: 0.55, peak: 0.6, filter: 'bandpass', f: 2000, f2: 280, q: 1.1, attack: 0.06, buf: 'pink', steep: true });
      a.s.tone(v, t, { f: 190, to: 120, glide: 0.35, dur: 0.5, type: 'sawtooth', peak: 0.09, attack: 0.08, lp: 900 });
    } else if (fam === 'karen') {
      a.s.noise(v, t, { dur: 0.3, peak: 0.35, filter: 'bandpass', f: 2600, f2: 700, q: 1.1, attack: 0.03, buf: 'pink', steep: true });
      SFX.shout(a, { pan: side * 0.7, mood: 'hey', delay: o.delay });
    } else {
      a.s.noise(v, t, { dur: 0.32, peak: 0.4, filter: 'bandpass', f: 3000, f2: 800, q: 1.1, attack: 0.03, buf: 'pink', steep: true });
      a.s.tone(v, t, { f: 700, to: 500, dur: 0.22, type: 'square', peak: 0.025, lp: 2000 });
    }
  },

  // ---- the rider coming off ------------------------------------------------

  // The wipe-out starts: how it sends you, not what you hit (contact covers
  // that). A grunt, the body thrown (a falling air sweep), and per kind:
  // rear — the back wheel folding; headon — the hardest smack and a cracked
  // lamp; side — a sideways thump and a tyre screech; trip — the front wheel
  // dropping and over the bars; shunt — a lighter shove and a skid.
  crash(a, o) {
    const kind = o.kind || 'rear';
    const side = o.side || 0;
    const v = V(a, 'impact', { ...o, pan: side * 0.3 });
    const t = at(a, o);
    const s = a.s;
    const k = Math.min(1.2, 0.7 + (o.speed || 6) / 20);
    if (kind === 'headon') {
      s.noise(v, t, { dur: 0.4, peak: 0.55 * k, filter: 'lowpass', f: 3000, f2: 300, buf: 'pink' });
      s.tone(v, t, { f: 72, to: 40, dur: 0.3, peak: 0.55 * k });
      s.ring(v, t, { f: 260, dur: 0.5, peak: 0.12 * k, partials: METAL, jitter: 0.03 });
      for (let i = 0; i < 4; i++) s.tone(v, t + 0.02 + i * rand(0.02, 0.06), { f: rand(3000, 6000), dur: rand(0.05, 0.15), peak: 0.03, attack: 0.001 });
    } else if (kind === 'side') {
      s.tone(v, t, { f: 110, to: 60, dur: 0.18, peak: 0.45 * k });
      s.noise(v, t, { dur: 0.35, peak: 0.25, filter: 'bandpass', f: 1500, q: 4, steep: true });
      s.tone(v, t, { f: 1150, to: 950, dur: 0.32, peak: 0.045, vib: 45, vibRate: 13 });
    } else if (kind === 'trip') {
      s.tone(v, t, { f: 130, to: 70, dur: 0.12, peak: 0.4 * k });
      s.ring(v, t, { f: 520, dur: 0.22, peak: 0.08, partials: FRAME, jitter: 0.04 });
    } else if (kind === 'shunt') {
      s.noise(v, t, { dur: 0.15, peak: 0.3 * k, filter: 'lowpass', f: 1500, buf: 'pink' });
      s.ring(v, t, { f: 400, dur: 0.22, peak: 0.08, partials: FRAME });
      s.noise(v, t + 0.03, { dur: 0.25, peak: 0.15, filter: 'bandpass', f: 1500, q: 4, steep: true });
    } else {
      s.noise(v, t, { dur: 0.25, peak: 0.45 * k, filter: 'lowpass', f: 2200, f2: 400, buf: 'pink' });
      s.ring(v, t, { f: 340, dur: 0.3, peak: 0.1 * k, partials: FRAME, jitter: 0.04 });
      s.tone(v, t, { f: 90, to: 50, dur: 0.2, peak: 0.42 * k });
    }
    // Thrown: air sweep, and the courier's "whoa" (trip) or "oof".
    s.noise(v, t + 0.04, { dur: 0.45, peak: 0.25, filter: 'bandpass', f: 1600, f2: 350, q: 1.2, attack: 0.06, buf: 'pink', steep: true });
    const g = V(a, 'impact', { pan: side * 0.3, delay: o.delay });
    if (kind === 'trip') s.vox(g, t + 0.05, { dur: 0.32, f0: 200, f0to: 270, vowel: 'o', vowel2: 'a', peak: 0.16 });
    else s.vox(g, t + 0.03, { dur: 0.18, f0: 170, f0to: 115, vowel: 'u', vowel2: 'o', peak: 0.17, breath: 0.3 });
  },

  // The courier hits the road (body: a low, short thud with grit) or the bike
  // lands on its side (bike: frame tube ringing, a clatter, a low knock).
  // Strength scales level and brightness.
  impact(a, o) {
    const k = Math.max(0.2, Math.min(1, o.strength ?? 0.6));
    const v = V(a, 'impact', o);
    const t = at(a, o);
    const s = a.s;
    if (o.part === 'bike') {
      s.ring(v, t, { f: 470, dur: 0.35, peak: 0.12 * k, partials: FRAME, jitter: 0.04 });
      s.ring(v, t + 0.07, { f: 700, dur: 0.2, peak: 0.06 * k, partials: FRAME, jitter: 0.05 });
      s.noise(v, t, { dur: 0.1, peak: 0.08 * k, filter: 'bandpass', f: 2200, q: 1, steep: true });
      s.tone(v, t, { f: 120, to: 70, dur: 0.1, peak: 0.22 * k });
    } else {
      s.tone(v, t, { f: 75, to: 42, dur: 0.22, peak: 0.6 * k });
      s.noise(v, t, { dur: 0.1, peak: 0.32 * k, filter: 'lowpass', f: 380 });
      s.noise(v, t + 0.01, { dur: 0.12, peak: 0.02 * k, filter: 'bandpass', f: 2000, q: 1, steep: true });
    }
  },

  // Knocked about but still riding: a frame clank, a tyre chirp, a bump.
  stagger(a, o) {
    const k = Math.max(0.3, Math.min(1, o.strength ?? 0.7));
    const v = V(a, 'sfx', { ...o, pan: (o.side || 0) * 0.35 });
    const t = at(a, o);
    a.s.tone(v, t, { f: 100, to: 60, dur: 0.1, peak: 0.28 * k });
    a.s.ring(v, t, { f: 650, dur: 0.2, peak: 0.07 * k, partials: FRAME, jitter: 0.05 });
    if (o.kind === 'side' || o.kind === 'shunt') a.s.noise(v, t + 0.02, { dur: 0.22, peak: 0.14 * k, filter: 'bandpass', f: 1500, q: 4, steep: true });
    else a.s.tone(v, t + 0.03, { f: 1300, to: 1000, dur: 0.12, peak: 0.04 * k, vib: 30, vibRate: 15 });
  },

  // Near miss flinch: a sharp intake of breath.
  flinch(a, o) {
    const v = V(a, 'sfx', { ...o, pan: (o.side || 0) * -0.2 });
    const t = at(a, o);
    a.s.noise(v, t, { dur: 0.14, peak: 0.09, filter: 'bandpass', f: 1400, q: 1.5, attack: 0.03, steep: true });
    a.s.vox(v, t + 0.02, { dur: 0.08, f0: 230, f0to: 260, vowel: 'u', peak: 0.06, breath: 0.6 });
  },

  // Back on the bike: two rings of the handlebar bell.
  remount(a, o) {
    const v = V(a, 'sfx', o);
    const t = at(a, o);
    a.s.ring(v, t, { f: 2100, dur: 0.35, peak: 0.08, partials: BELL });
    a.s.ring(v, t + 0.16, { f: 2100, dur: 0.45, peak: 0.08, partials: BELL });
  },

  // Kerb or brakes: rubber dragged on tarmac — a resonant band of noise with
  // a wobbling squeal on top.
  skid(a, o) {
    const v = V(a, 'sfx', o);
    const t = at(a, o);
    a.s.noise(v, t, { dur: 0.35, peak: 0.2, filter: 'bandpass', f: 1300, q: 3.5, attack: 0.02, steep: true });
    a.s.tone(v, t, { f: 1050, to: 880, dur: 0.32, peak: 0.035, vib: 40, vibRate: 17, attack: 0.03 });
  },

  // ---- pickups, power, boost -------------------------------------------------

  // A cardboard crate of orders: box scuff, two latch clacks, a bright chime.
  crate(a, o) {
    const v = V(a, 'sfx', o);
    const t = at(a, o);
    a.s.noise(v, t, { dur: 0.09, peak: 0.3, filter: 'bandpass', f: 1100, q: 0.9, buf: 'pink', steep: true });
    a.s.noise(v, t + 0.05, { dur: 0.04, peak: 0.12, filter: 'bandpass', f: 2200, q: 1.5 });
    a.s.noise(v, t + 0.12, { dur: 0.05, peak: 0.12, filter: 'bandpass', f: 1900, q: 1.5 });
    const c = V(a, 'cue', o, 0.8);
    a.s.tone(c, t + 0.15, { f: mtof(81), dur: 0.14, type: 'triangle', peak: 0.16 });
    a.s.tone(c, t + 0.21, { f: mtof(88), dur: 0.2, type: 'triangle', peak: 0.14 });
  },

  powerup(a, o) {
    const v = V(a, 'cue', o);
    const t = at(a, o);
    const s = a.s;
    const id = o.id;
    if (id === 'star') {
      [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => s.tone(v, t + i * 0.045, { f: mtof(72 + n), dur: 0.2, type: 'square', peak: 0.08 }));
      SFX.sparkle(a, { delay: (o.delay || 0) + 0.3, n: 6 });
    } else if (id === 'shield') {
      s.tone(v, t, { f: 180, to: 360, dur: 0.6, peak: 0.22, attack: 0.08 });
      s.tone(v, t, { f: 270, to: 540, dur: 0.6, type: 'triangle', peak: 0.07, attack: 0.08 });
    } else if (id === 'energy') {
      s.noise(v, t, { dur: 0.5, peak: 0.14, filter: 'bandpass', f: 3000, f2: 7000, q: 2 });
      s.tone(v, t, { f: 300, to: 1200, dur: 0.45, type: 'sawtooth', peak: 0.06, lp: 3000 });
    } else if (id === 'cash') {
      SFX.coin(a, o);
      SFX.coin(a, { ...o, delay: (o.delay || 0) + 0.12 });
    } else if (id === 'magnet') {
      for (let i = 0; i < 4; i++) s.tone(v, t + i * 0.07, { f: 400 + i * 60, to: 300 + i * 90, dur: 0.14, peak: 0.1 });
    } else s.tone(v, t, { f: 500, to: 1000, dur: 0.4, peak: 0.12 });
  },

  powerupEnd(a, o) {
    const v = V(a, 'cue', o);
    a.s.tone(v, at(a, o), { f: 700, to: 220, dur: 0.35, type: 'triangle', peak: 0.09 });
  },

  coin(a, o) {
    const v = V(a, 'cue', o);
    const t = at(a, o);
    a.s.tone(v, t, { f: mtof(88), dur: 0.07, type: 'square', peak: 0.07, attack: 0.002, lp: 5000 });
    a.s.tone(v, t + 0.06, { f: mtof(95), dur: 0.25, type: 'square', peak: 0.07, attack: 0.002, lp: 5000 });
  },

  sparkle(a, o) {
    const v = V(a, 'cue', o);
    const t = at(a, o);
    for (let i = 0; i < (o.n || 5); i++) a.s.tone(v, t + i * 0.04, { f: mtof(96 + PENTA[(i * 3) % 7]), dur: 0.12, peak: 0.04, attack: 0.002 });
  },

  // Boost: the motor surging under load. E-bike — hub motor whine rising;
  // moped — the two-stroke revving; e-unicycle — a high electric whine.
  boost(a, o) {
    const v = V(a, 'sfx', o);
    const t = at(a, o);
    const s = a.s;
    const veh = o.vehicle || 'ebike';
    if (veh === 'moped') {
      s.tone(v, t, { f: 62, to: 128, dur: 0.55, type: 'sawtooth', peak: 0.16, attack: 0.03, lp: 700, lpTo: 1800 });
      s.tone(v, t, { f: 124, to: 256, dur: 0.5, type: 'square', peak: 0.05, attack: 0.03, lp: 1200 });
    } else if (veh === 'euni') {
      s.tone(v, t, { f: 520, to: 1350, dur: 0.5, type: 'triangle', peak: 0.07, attack: 0.04 });
      s.tone(v, t, { f: 780, to: 2025, dur: 0.45, peak: 0.025, attack: 0.04 });
    } else {
      s.tone(v, t, { f: 240, to: 560, dur: 0.5, type: 'sawtooth', peak: 0.06, attack: 0.04, lp: 1800 });
      s.tone(v, t, { f: 720, to: 1680, dur: 0.45, peak: 0.02, attack: 0.04 });
    }
    s.noise(v, t, { dur: 0.35, peak: 0.13, filter: 'bandpass', f: 400, f2: 2200, q: 1, attack: 0.05 });
  },

  boostEnd(a, o) {
    const v = V(a, 'sfx', o);
    const t = at(a, o);
    const veh = o.vehicle || 'ebike';
    const f = veh === 'moped' ? 128 : veh === 'euni' ? 1300 : 560;
    a.s.tone(v, t, { f, to: f * 0.45, dur: 0.35, type: veh === 'moped' ? 'sawtooth' : 'triangle', peak: 0.09, lp: 2000 });
  },

  // ---- cues (game feedback; never filtered) ----------------------------------

  combo(a, o) {
    const n = o.combo | 0;
    if (n < 2) return;
    const v = V(a, 'cue', o);
    const t = at(a, o) + 0.18;
    if (n % 5 === 0) [0, 4, 7, 12].forEach((s, i) => a.s.tone(v, t + i * 0.06, { f: mtof(79 + s), dur: 0.18, type: 'square', peak: 0.05, lp: 5000 }));
    else a.s.tone(v, t, { f: mtof(79 + PENTA[Math.min(n, 10) % PENTA.length]), dur: 0.1, type: 'square', peak: 0.035, lp: 5000 });
  },

  comboBreak(a, o) {
    const v = V(a, 'cue', o);
    a.s.tone(v, at(a, o), { f: mtof(76), to: mtof(64), dur: 0.14, type: 'square', peak: 0.08, lp: 4000 });
  },

  starGain(a, o) {
    SFX.sparkle(a, { ...o, n: 7 });
  },

  nearMissPing(a, o) {
    const v = V(a, 'cue', o);
    a.s.tone(v, at(a, o) + 0.06, { f: mtof(79 + PENTA[Math.min(o.streak | 0, 5)]), dur: 0.12, type: 'square', peak: 0.04, lp: 5000 });
  },

  timerWarn(a, o) {
    const v = V(a, 'cue', o);
    const t = at(a, o);
    const hi = o.left <= 5;
    a.s.tone(v, t, { f: hi ? 1320 : 990, dur: 0.09, type: 'square', peak: hi ? 0.07 : 0.055, lp: 5000 });
    if (o.left >= 10) a.s.tone(v, t + 0.14, { f: 990, dur: 0.09, type: 'square', peak: 0.055, lp: 5000 });
  },

  // ---- stings -------------------------------------------------------------

  // Level intro: a little brass "press start" and the bike bell.
  intro(a, o) {
    const v = V(a, 'sting', o);
    const t = at(a, o) + 0.05;
    const notes = [[67, 0.1], [72, 0.1], [76, 0.1], [79, 0.42]];
    let w = t;
    for (const [n, d] of notes) {
      a.s.tone(v, w, { f: mtof(n), dur: d + 0.06, type: 'sawtooth', peak: 0.09, attack: 0.015, hold: d * 0.5, lp: 2400 });
      a.s.tone(v, w, { f: mtof(n - 12), dur: d + 0.06, type: 'square', peak: 0.035, attack: 0.015, hold: d * 0.5, lp: 1500 });
      w += d;
    }
    a.s.ring(v, w + 0.05, { f: 2100, dur: 0.35, peak: 0.06, partials: BELL });
    a.s.ring(v, w + 0.2, { f: 2100, dur: 0.5, peak: 0.06, partials: BELL });
  },

  // End of shift: a fanfare, or a sad trombone (filter "wah" on each note).
  outro(a, o) {
    const v = V(a, 'sting', o);
    const t = at(a, o);
    if (o.success) {
      const notes = [0, 4, 7, 12, 7, 12, 16];
      notes.forEach((n, i) => a.s.tone(v, t + i * 0.09, { f: mtof(67 + n), dur: 0.2, type: 'square', peak: 0.06, lp: 4500 }));
      for (const n of [12, 16, 19]) a.s.tone(v, t + 0.66, { f: mtof(67 + n), dur: 0.9, type: 'sawtooth', peak: 0.045, attack: 0.02, hold: 0.3, lp: 2600 });
    } else {
      const notes = [67, 66, 65, 64];
      notes.forEach((n, i) => {
        const last = i === notes.length - 1;
        a.s.tone(v, t + i * 0.36, { f: mtof(n - 12), dur: last ? 1.0 : 0.34, type: 'sawtooth', peak: 0.12, attack: 0.03, hold: last ? 0.5 : 0.18, lp: 400, lpTo: 1400, vib: last ? 35 : 0, vibRate: 5 });
      });
    }
  },

  // ---- weather ---------------------------------------------------------------

  // Thunder after a flash. Close strikes (high power) come quickly with a
  // crack and a tearing rip; far ones are late, low and long.
  thunder(a, o) {
    const p = Math.max(0.1, Math.min(1, o.power ?? 0.6));
    const close = p > 0.6;
    const delay = o.delay ?? (close ? rand(0.25, 0.8) : rand(1.2, 3.2) * (1.3 - p));
    const v = V(a, 'weather', { ...o, pan: rand(-0.4, 0.4) });
    const t = a.m.now + delay;
    const s = a.s;
    if (close) {
      s.noise(v, t, { dur: 0.14, peak: 0.38 * p, filter: 'highpass', f: 1600, attack: 0.001 });
      s.noise(v, t + 0.02, { dur: 0.55, peak: 0.26 * p, filter: 'bandpass', f: 3000, f2: 350, q: 0.7 });
    }
    const n = close ? 4 : 3;
    for (let i = 0; i < n; i++) {
      s.noise(v, t + 0.05 + i * rand(0.25, 0.7), { dur: rand(2.2, 4.2), peak: (0.3 + 0.2 * p) * (i ? 0.75 : 1), filter: 'lowpass', f: rand(90, 180) + (close ? 120 : 0), q: 0.5, attack: rand(0.08, 0.35), buf: 'pink' });
    }
  },

  // Crossing gate arm: its motor whirring down (or up) and the stop clunk.
  gateMotor(a, o) {
    const v = V(a, 'hazard', o);
    const t = at(a, o);
    a.s.tone(v, t, { f: o.up ? 95 : 140, to: o.up ? 140 : 95, dur: 0.9, type: 'sawtooth', peak: 0.06, attack: 0.05, hold: 0.5, lp: 500 });
    a.s.tone(v, t + 0.9, { f: 120, to: 70, dur: 0.1, peak: 0.2 });
    a.s.noise(v, t + 0.9, { dur: 0.06, peak: 0.12, filter: 'lowpass', f: 900 });
  },

  // ---- the neighbourhood (spot sounds; positional when o.pos is set) --------

  // A songbird phrase: quick rising whistles.
  bird(a, o) {
    const v = V(a, 'amb', { ...o, pan: o.pan ?? rand(-0.8, 0.8) });
    const t = at(a, o);
    const base = rand(2600, 4200);
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const f = base * rand(0.9, 1.15);
      a.s.tone(v, t + i * rand(0.08, 0.14), { f, to: f * rand(1.2, 1.6), dur: 0.07, peak: 0.03, attack: 0.005 });
    }
  },

  // A dog: each bark a short voiced burst whose pitch falls (bigger dog, lower).
  bark(a, o) {
    const size = o.size ?? 0.7;
    const v = V(a, 'amb', o);
    const t = at(a, o);
    const f0 = 620 - size * 380;
    for (let i = 0; i < (o.n || 2); i++) {
      const w = t + i * rand(0.22, 0.36);
      a.s.vox(v, w, { dur: 0.13, f0: f0 * 1.25, f0to: f0 * 0.75, vowel: 'a', vowel2: 'o', peak: 0.22, breath: 0.45, scale: 1.25 - size * 0.4, attack: 0.008, rough: 0.4, vib: 0 });
    }
  },

  // Brass wind chimes: a few long inharmonic rings at random.
  windChime(a, o) {
    const v = V(a, 'amb', o);
    const t = at(a, o);
    const scale = [72, 74, 77, 79, 81, 84];
    for (let i = 0; i < 5; i++) a.s.ring(v, t + i * rand(0.12, 0.45), { f: mtof(pick(scale)), dur: 1.6, peak: 0.03, partials: [[1, 1], [2.76, 0.4], [5.4, 0.2]] });
  },

  // Impact sprinkler: the "tch-tch-tch" of the arm (noise ticks) over the spray hiss.
  sprinkler(a, o) {
    const v = V(a, 'amb', o);
    const t = at(a, o);
    const dur = o.duration || 4;
    a.s.noise(v, t, { dur, peak: 0.12, filter: 'bandpass', f: 4500, q: 0.8, attack: 0.3, hold: dur - 0.8, steep: true });
    for (let w = 0; w < dur - 0.4; w += 0.14) a.s.noise(v, t + w, { dur: 0.03, peak: 0.07, filter: 'bandpass', f: 2600, q: 1.5, attack: 0.002 });
  },

  // A garden hose: steady spray hiss.
  hose(a, o) {
    const v = V(a, 'amb', o);
    const dur = o.duration || 3;
    a.s.noise(v, at(a, o), { dur, peak: 0.06, filter: 'bandpass', f: 2800, q: 0.6, attack: 0.2, hold: dur - 0.6 });
  },

  // Kids playing: squeals and laughter (high voices, pitch leaping).
  kids(a, o) {
    const v = V(a, 'amb', o);
    const t = at(a, o);
    let w = t;
    for (let i = 0; i < (o.n || 4); i++) {
      const f0 = rand(330, 480);
      const laugh = Math.random() < 0.4;
      if (laugh) for (let j = 0; j < 3; j++) a.s.vox(v, w + j * 0.12, { dur: 0.09, f0: f0 * (1 - j * 0.05), vowel: 'a', peak: 0.06, scale: 1.3, breath: 0.4 });
      else a.s.vox(v, w, { dur: rand(0.2, 0.45), f0, f0to: f0 * rand(1.2, 1.6), vowel: pick(['i', 'e', 'a']), vowel2: pick(['a', 'o']), peak: 0.07, scale: 1.3 });
      w += rand(0.3, 0.7);
    }
  },

  // A basketball on a driveway: dribbles (a low pop with a "boing" of the
  // hollow ball), then the backboard and rim.
  basketball(a, o) {
    const v = V(a, 'amb', o);
    const t = at(a, o);
    let w = t;
    const n = o.n || 5;
    for (let i = 0; i < n; i++) {
      a.s.tone(v, w, { f: 130, to: 90, dur: 0.1, peak: 0.12 });
      a.s.ring(v, w, { f: 280, dur: 0.08, peak: 0.03, partials: [[1, 1], [2.1, 0.4]] });
      w += rand(0.42, 0.5);
    }
    a.s.noise(v, w, { dur: 0.08, peak: 0.07, filter: 'lowpass', f: 900 });
    a.s.ring(v, w + 0.02, { f: 410, dur: 0.6, peak: 0.04, partials: METAL });
  },
  bounce(a, o) {
    SFX.basketball(a, { ...o, n: o.n || 3 });
  },

  // A radio through an open window: a muffled music loop and a talking voice.
  radio(a, o) {
    const v = V(a, 'amb', o);
    const t = at(a, o);
    const root = pick([57, 60, 62, 64]);
    for (let b = 0; b < 4; b++) {
      for (const n of [0, 4, 7]) a.s.tone(v, t + b * 0.5, { f: mtof(root + n + (b % 2 ? 5 : 0)), dur: 0.45, type: 'square', peak: 0.012, lp: 1200, attack: 0.01 });
      a.s.tone(v, t + b * 0.5, { f: mtof(root - 12), dur: 0.3, type: 'triangle', peak: 0.03 });
    }
    let w = t + 2.1;
    for (let i = 0; i < 6; i++) {
      const d = rand(0.08, 0.16);
      a.s.vox(v, w, { dur: d, f0: rand(110, 150), vowel: pick(['a', 'e', 'o', 'er']), peak: 0.035, scale: 1 });
      w += d + rand(0.02, 0.06);
    }
  },

  // Bus-stop chatter: a few overlapping low conversational syllables.
  chatter(a, o) {
    const v = V(a, 'amb', o);
    const t = at(a, o);
    for (let p = 0; p < 2; p++) {
      let w = t + p * rand(0.2, 0.6);
      const f0 = p ? rand(170, 230) : rand(105, 140);
      for (let i = 0; i < 6; i++) {
        const d = rand(0.08, 0.17);
        a.s.vox(v, w, { dur: d, f0: f0 * rand(0.9, 1.12), vowel: pick(['a', 'e', 'o', 'er', 'i']), peak: 0.04, scale: p ? 1.1 : 1 });
        w += d + rand(0.03, 0.1);
      }
    }
  },

  // A front door: latch click, a creaking hinge (rough glide), or a closing thump.
  door(a, o) {
    const v = V(a, 'amb', o);
    const t = at(a, o);
    a.s.noise(v, t, { dur: 0.03, peak: 0.1, filter: 'bandpass', f: 3000, q: 2, attack: 0.001 });
    if (o.close) {
      a.s.tone(v, t + 0.03, { f: 90, to: 60, dur: 0.15, peak: 0.18 });
      a.s.ring(v, t + 0.03, { f: 180, dur: 0.12, peak: 0.06, partials: WOOD });
    } else a.s.tone(v, t + 0.05, { f: 190, to: 280, dur: 0.5, type: 'sawtooth', peak: 0.025, lp: 1500, vib: 60, vibRate: 31 });
  },

  // A person's reaction: happy "woo!", angry "hey!", "excuse me", a shrug "hm?".
  shout(a, o) {
    const v = V(a, 'hazard', o);
    const t = at(a, o);
    const s = a.s;
    const mood = o.mood || 'happy';
    if (mood === 'angry' || mood === 'hey') {
      s.vox(v, t, { dur: 0.22, f0: 250, f0to: 190, vowel: 'e', vowel2: 'i', peak: 0.16, rough: mood === 'angry' ? 0.5 : 0, attack: 0.01 });
      if (mood === 'angry') s.vox(v, t + 0.3, { dur: 0.3, f0: 230, f0to: 170, vowel: 'a', vowel2: 'o', peak: 0.13, rough: 0.4 });
    } else if (mood === 'excuse') {
      s.vox(v, t, { dur: 0.09, f0: 240, vowel: 'e', peak: 0.12 });
      s.vox(v, t + 0.1, { dur: 0.22, f0: 300, f0to: 360, vowel: 'u', peak: 0.14 });
      s.vox(v, t + 0.34, { dur: 0.2, f0: 330, f0to: 250, vowel: 'i', peak: 0.13 });
    } else if (mood === 'shrug') {
      s.vox(v, t, { dur: 0.25, f0: 160, f0to: 205, vowel: 'er', peak: 0.1, breath: 0.3 });
    } else {
      s.vox(v, t, { dur: 0.35, f0: 210, f0to: 340, vowel: 'u', vowel2: 'o', peak: 0.13 });
    }
  },

  // A cat: "mee-ow" (formants open then close, pitch up then down).
  meow(a, o) {
    const v = V(a, 'amb', o);
    a.s.vox(v, at(a, o), { dur: 0.5, f0: 480, f0to: 420, vowel: 'i', vowel2: 'o', peak: 0.07, scale: 1.45, vib: 40 });
  },

  // A small flock taking off: rapid wing flutter (noise beats) and a chirp.
  flutter(a, o) {
    const v = V(a, 'amb', o);
    const t = at(a, o);
    for (let i = 0; i < 9; i++) a.s.noise(v, t + i * 0.055, { dur: 0.04, peak: 0.08 * (1 - i / 12), filter: 'bandpass', f: 1400, q: 0.8, attack: 0.004 });
    SFX.bird(a, { ...o, delay: (o.delay || 0) + 0.15 });
  },

  // An owl at night: two soft low hoots.
  owl(a, o) {
    const v = V(a, 'amb', o);
    const t = at(a, o);
    a.s.tone(v, t, { f: 390, to: 370, dur: 0.35, peak: 0.05, attack: 0.08, vib: 15 });
    a.s.tone(v, t + 0.55, { f: 380, to: 350, dur: 0.55, peak: 0.05, attack: 0.1, vib: 15 });
  },

  // Somewhere far off: a car horn (lowpassed by distance).
  hornFar(a, o) {
    const v = V(a, 'amb', o);
    const t = at(a, o);
    a.s.tone(v, t, { f: 349, dur: 0.4, type: 'sawtooth', peak: 0.02, hold: 0.25, lp: 900 });
    a.s.tone(v, t, { f: 440, dur: 0.4, type: 'sawtooth', peak: 0.016, hold: 0.25, lp: 900 });
  },

  // A far train horn at night (the chord of a real five-chime horn).
  trainFar(a, o) {
    const v = V(a, 'amb', o);
    const t = at(a, o);
    for (const [d, len] of [[0, 1.2], [1.5, 0.9]]) for (const f of [277, 330, 415, 494]) a.s.tone(v, t + d, { f, dur: len, type: 'sawtooth', peak: 0.012, attack: 0.15, hold: len * 0.6, lp: 700 });
  },

  // A car going by on a wet road, far off: a long hiss swelling and fading.
  wetPass(a, o) {
    const v = V(a, 'amb', o);
    a.s.noise(v, at(a, o), { dur: 3, peak: 0.1, filter: 'bandpass', f: 1800, f2: 900, q: 0.7, attack: 1.3, buf: 'pink', steep: true });
  },

  // A lawn mower starting and running, far off (two-stroke buzz).
  mower(a, o) {
    const v = V(a, 'amb', o);
    a.s.tone(v, at(a, o), { f: 26, dur: o.duration || 4, type: 'sawtooth', peak: 0.04, attack: 0.4, hold: (o.duration || 4) - 1, lp: 500, vib: 40, vibRate: 0.5 });
  },

  // Bizarro: something whale-like gliding up and down; a bird played backwards.
  whale(a, o) {
    const v = V(a, 'amb', o);
    const t = at(a, o);
    a.s.tone(v, t, { f: 180, to: 520, glide: 1.2, dur: 1.4, peak: 0.04, attack: 0.5, vib: 30, vibRate: 3 });
    a.s.tone(v, t + 1.3, { f: 520, to: 140, glide: 1.2, dur: 1.3, peak: 0.035, attack: 0.1, vib: 30, vibRate: 3 });
  },
  backBird(a, o) {
    const v = V(a, 'amb', { ...o, pan: o.pan ?? rand(-0.7, 0.7) });
    const t = at(a, o);
    for (let i = 0; i < 3; i++) {
      const f = rand(3000, 4200);
      a.s.tone(v, t + i * 0.16, { f: f * 1.5, to: f, dur: 0.12, peak: 0.03, attack: 0.1 });
    }
  },

  // ---- menus -------------------------------------------------------------------

  // Focus moves: a soft paper tick.
  uiMove(a, o) {
    const v = V(a, 'ui', o);
    const t = at(a, o);
    a.s.noise(v, t, { dur: 0.03, peak: 0.5, filter: 'bandpass', f: 2600, q: 2, attack: 0.001, steep: true });
    a.s.tone(v, t, { f: 1800, dur: 0.035, peak: 0.09, attack: 0.001 });
  },
  // Choose: a rubber stamp coming down (the Gazette is a newspaper).
  uiChoose(a, o) {
    const v = V(a, 'ui', o);
    const t = at(a, o);
    a.s.tone(v, t, { f: 150, to: 80, dur: 0.09, peak: 0.28 });
    a.s.noise(v, t, { dur: 0.04, peak: 0.12, filter: 'bandpass', f: 2000, q: 1 });
    a.s.tone(v, t + 0.01, { f: 880, dur: 0.08, type: 'triangle', peak: 0.04 });
  },
  uiBack(a, o) {
    const v = V(a, 'ui', o);
    const t = at(a, o);
    a.s.noise(v, t, { dur: 0.03, peak: 0.25, filter: 'bandpass', f: 2000, q: 2, attack: 0.001, steep: true });
    a.s.tone(v, t, { f: 700, to: 480, dur: 0.09, type: 'triangle', peak: 0.12 });
  },
  // Buy: a cash register — bell, drawer, coin.
  uiBuy(a, o) {
    const v = V(a, 'ui', o);
    const t = at(a, o);
    a.s.ring(v, t, { f: 2093, dur: 0.6, peak: 0.06, partials: BELL });
    a.s.noise(v, t + 0.08, { dur: 0.12, peak: 0.15, filter: 'lowpass', f: 500 });
    SFX.coin(a, { delay: (o.delay || 0) + 0.12 });
  },
  uiPause(a, o) {
    const v = V(a, 'ui', o);
    const t = at(a, o);
    a.s.noise(v, t, { dur: 0.12, peak: 0.25, filter: 'bandpass', f: 2200, f2: 800, q: 1, attack: 0.01, buf: 'pink', steep: true });
    a.s.tone(v, t, { f: 392, to: 262, dur: 0.18, type: 'triangle', peak: 0.16 });
  },
  uiResume(a, o) {
    const v = V(a, 'ui', o);
    const t = at(a, o);
    a.s.noise(v, t, { dur: 0.12, peak: 0.25, filter: 'bandpass', f: 800, f2: 2200, q: 1, attack: 0.01, buf: 'pink', steep: true });
    a.s.tone(v, t, { f: 262, to: 392, dur: 0.18, type: 'triangle', peak: 0.16 });
  },
  padOn(a, o) {
    const v = V(a, 'ui', o);
    const t = at(a, o);
    a.s.tone(v, t, { f: 660, dur: 0.12, peak: 0.08 });
    a.s.tone(v, t + 0.1, { f: 990, dur: 0.2, peak: 0.08 });
  },
  padOff(a, o) {
    const v = V(a, 'ui', o);
    const t = at(a, o);
    a.s.tone(v, t, { f: 990, dur: 0.12, peak: 0.08 });
    a.s.tone(v, t + 0.1, { f: 660, dur: 0.2, peak: 0.08 });
  },
};

/**
 * Every sound with the options it is rendered with in the harness, and what
 * its numbers must say if it sounds like what it claims to be.
 * expect: c = spectral centroid range (Hz), d = audible length range (s).
 */
export const CATALOG = [
  ['throw', { side: 1 }, { c: [900, 4000], d: [0.12, 0.4] }, 'whoosh, swept band'],
  ['deck', { quality: 1 }, { c: [80, 900], d: [0.08, 0.35] }, 'short low wooden thud'],
  ['deck', { quality: 0.2 }, { c: [80, 900], d: [0.08, 0.35] }, 'same, lighter'],
  ['mailbox', {}, { c: [300, 2500], d: [0.25, 0.8] }, 'sheet-metal clank + flag boing'],
  ['payoff', { combo: 3, result: 'perfect' }, { c: [500, 4000], d: [0.2, 0.6] }, 'delivery pay-off cue'],
  ['glass', {}, { c: [2500, 9000], d: [0.5, 1.4] }, 'bright noisy burst + ringing tail'],
  ['uhoh', {}, { c: [200, 1500], d: [0.3, 0.8] }, 'window penalty cue'],
  ['miss', {}, { c: [80, 900], d: [0.08, 0.3] }, 'soft thud + squelch'],
  ['orderMissed', {}, { c: [250, 1500], d: [0.25, 0.6] }, 'missed-order cue'],
  ...['sedan', 'amazon', 'cybertruck', 'roomba', 'drone', 'package', 'pothole', 'bump', 'karen', 'ring'].map((kind) => ['contact', { kind, k: 1 }, { c: [60, kind === 'ring' ? 5000 : 3000], d: [0.08, 1.2] }, `hit: ${kind}`]),
  ['bumpHit', {}, { c: [50, 500], d: [0.08, 0.3] }, 'rubber bump'],
  ['smash', { kind: 'roomba' }, { c: [200, 4000], d: [0.15, 0.6] }, 'star-power smash'],
  ['shield', {}, { c: [200, 3000], d: [0.3, 0.6] }, 'shield bwong'],
  ...['sedan', 'cybertruck', 'amazon', 'prius', 'karen', 'ring', 'drone', 'roomba', 'pothole', 'dog'].map((kind) => ['telegraph', { kind, side: 1 }, { c: [150, 4000], d: [0.1, 1.6] }, `telegraph: ${kind}`]),
  ['whoosh', { kind: 'sedan', side: -1 }, { c: [250, 2500], d: [0.3, 0.7], sweep: true }, 'near miss: car (sweeps down)'],
  ['whoosh', { kind: 'roomba', side: 1 }, { c: [500, 4000], d: [0.15, 0.45], sweep: true }, 'near miss: bot'],
  ...['rear', 'headon', 'side', 'trip', 'shunt'].map((kind) => ['crash', { kind, speed: 8, side: 1 }, { c: [100, 2500], d: [0.2, 0.8] }, `wipe-out: ${kind}`]),
  ['impact', { part: 'body', strength: 0.9 }, { c: [40, 500], d: [0.08, 0.35] }, 'courier hits the road: short, low'],
  ['impact', { part: 'bike', strength: 0.9 }, { c: [400, 4500], d: [0.15, 0.5] }, 'bike lands: frame clatter'],
  ['stagger', { kind: 'side', strength: 0.8 }, { c: [100, 2500], d: [0.1, 0.4] }, 'knocked about'],
  ['flinch', {}, { c: [300, 2500], d: [0.06, 0.25] }, 'gasp'],
  ['remount', {}, { c: [1800, 6000], d: [0.3, 0.8] }, 'bike bell'],
  ['skid', {}, { c: [700, 2000], d: [0.2, 0.45] }, 'tyre skid'],
  ['crate', {}, { c: [500, 4000], d: [0.25, 0.6] }, 'reload'],
  ...['star', 'shield', 'energy', 'cash', 'magnet'].map((id) => ['powerup', { id }, { c: [150, id === 'energy' ? 7500 : 5000], d: [0.15, 1] }, `power-up: ${id}`]),
  ['powerupEnd', {}, { c: [150, 2500], d: [0.2, 0.5] }, 'power-up worn off'],
  ...['ebike', 'moped', 'euni'].map((vehicle) => ['boost', { vehicle }, { c: [150, 3000], d: [0.3, 0.7] }, `boost: ${vehicle}`]),
  ['boostEnd', { vehicle: 'ebike' }, { c: [150, 1500], d: [0.15, 0.45] }, 'boost off'],
  ['combo', { combo: 5 }, { c: [400, 4000], d: [0.15, 0.6] }, 'combo x5'],
  ['comboBreak', {}, { c: [300, 3000], d: [0.06, 0.2] }, 'combo lost'],
  ['nearMissPing', { streak: 2 }, { c: [400, 4000], d: [0.06, 0.25] }, 'near-miss reward ping'],
  ['timerWarn', { left: 10 }, { c: [600, 4000], d: [0.1, 0.3] }, 'clock warning'],
  ['intro', {}, { c: [300, 4000], d: [0.9, 1.6] }, 'level intro sting'],
  ['outro', { success: true }, { c: [300, 3500], d: [1.2, 2.2] }, 'shift won'],
  ['outro', { success: false }, { c: [100, 1500], d: [1.5, 2.8] }, 'shift lost (sad trombone)'],
  ['gateMotor', {}, { c: [80, 1200], d: [0.8, 1.2] }, 'crossing gate arm'],
  ['thunder', { power: 1, delay: 0.1 }, { c: [60, 1200], d: [2, 6] }, 'close thunder: crack + long low rumble'],
  ['thunder', { power: 0.3, delay: 0.1 }, { c: [40, 400], d: [2, 6] }, 'far thunder: low rumble only'],
  ['bird', { pan: 0 }, { c: [2500, 6500], d: [0.05, 0.8] }, 'songbird'],
  ['bark', { size: 0.8, n: 2 }, { c: [300, 2500], d: [0.2, 0.6] }, 'dog'],
  ['windChime', {}, { c: [400, 5000], d: [1, 4] }, 'wind chimes'],
  ['sprinkler', { duration: 3 }, { c: [2000, 8000], d: [2.2, 3.5] }, 'impact sprinkler'],
  ['kids', { n: 4 }, { c: [400, 3000], d: [0.8, 3.5] }, 'kids playing'],
  ['basketball', {}, { c: [80, 1500], d: [2, 3.5] }, 'dribbles + backboard'],
  ['radio', {}, { c: [150, 2500], d: [2.2, 3.5] }, 'radio through a window'],
  ['chatter', {}, { c: [200, 2500], d: [0.6, 2] }, 'bus-stop chatter'],
  ['door', {}, { c: [200, 3000], d: [0.3, 0.7] }, 'door opens (creak)'],
  ['door', { close: true }, { c: [80, 3000], d: [0.1, 0.3] }, 'door closes'],
  ...['happy', 'angry', 'excuse', 'shrug'].map((mood) => ['shout', { mood }, { c: [250, 3000], d: [0.15, 0.8] }, `person: ${mood}`]),
  ['meow', {}, { c: [400, 4000], d: [0.3, 0.7] }, 'cat'],
  ['flutter', {}, { c: [800, 5000], d: [0.4, 1.2] }, 'birds scatter'],
  ['owl', {}, { c: [250, 800], d: [0.8, 1.4] }, 'owl'],
  ['hornFar', {}, { c: [200, 1200], d: [0.25, 0.6] }, 'far car horn'],
  ['trainFar', {}, { c: [200, 1200], d: [2, 3] }, 'far train horn'],
  ['wetPass', {}, { c: [300, 3000], d: [1.5, 3.2] }, 'far car on wet road'],
  ['mower', { duration: 3 }, { c: [40, 500], d: [2, 3.5] }, 'far lawn mower'],
  ['whale', {}, { c: [100, 900], d: [2, 3] }, 'bizarro whale'],
  ['backBird', {}, { c: [2500, 7000], d: [0.2, 0.7] }, 'bizarro reversed bird'],
  ['uiMove', {}, { c: [1500, 6000], d: [0.01, 0.08] }, 'menu focus tick'],
  ['uiChoose', {}, { c: [100, 2500], d: [0.05, 0.15] }, 'menu choose (stamp)'],
  ['uiBack', {}, { c: [400, 2500], d: [0.05, 0.15] }, 'menu back'],
  ['uiBuy', {}, { c: [800, 6000], d: [0.3, 0.8] }, 'cash register'],
  ['uiPause', {}, { c: [200, 2500], d: [0.1, 0.25] }, 'pause'],
  ['uiResume', {}, { c: [200, 2500], d: [0.1, 0.25] }, 'resume'],
  ['padOn', {}, { c: [500, 2500], d: [0.2, 0.4] }, 'controller connected'],
  ['padOff', {}, { c: [500, 2500], d: [0.2, 0.4] }, 'controller disconnected'],
];
