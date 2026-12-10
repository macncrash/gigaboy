// GIGaBOY audio, all synthesised (no audio files): a Web Audio engine with
// mixer buses, three switchable chiptune tracks, a sound for every gameplay
// event, a speed-following ride loop (tyre hum + motor whine + wind), a light
// ambience bed per mood, and the "phone chatter" (GIGaBOY gabbing on his
// earpods). audio/bindings.js maps bus events onto the methods here.
//
// Nothing makes a sound before init(), and init() is only called from a user
// gesture (ui/flow starts a shift from a click / key press). init(ctx) also
// accepts an existing (e.g. Offline) AudioContext for tests.
//
//   master ─ compressor ─ destination
//     ├ music   (tracks)          ├ sfx     (events)
//     ├ ride    (loop)            ├ amb     (mood bed)
//     └ voice   (phone chatter)
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12); // midi note -> Hz
const rand = (a, b) => a + Math.random() * (b - a); // audio variety only (not gameplay)

// 2-bar, 32-step (16th-note) patterns over Am – F – C – G.
const BASS_ROOTS = [45, 41, 48, 43];
const LEAD = [
  76, null, 72, 74, 76, null, 72, null, 71, null, 72, 74, 71, null, 67, null,
  72, null, 76, 79, 76, null, 72, null, 74, null, 71, 74, 79, null, 78, null,
];
const ROCK_RIFF = [
  69, null, 72, 74, null, 74, 72, 69, 67, null, 69, null, 72, null, 69, null,
  69, null, 72, 74, 76, null, 74, 72, 69, null, 67, 69, null, null, 67, 65,
];
const HAT = (s) => s % 2 === 0;
const KICK = (s) => s % 8 === 0 || s % 8 === 6;
const SNARE = (s) => s % 8 === 4;
// Combo steps climb a major pentatonic.
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

// Hazard families for hit / warning sounds.
const FAMILY = {
  prius: 'car', sedan: 'car', amazon: 'van', minivan: 'van', cybertruck: 'truck', train: 'truck',
  roomba: 'bot', servebot: 'bot', drone: 'drone', package: 'thud', pothole: 'thud', bump: 'thud',
  karen: 'karen', ring: 'zap',
};

const TICK_MS = 40;

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.voiceGain = null;
    this.sfx = null;
    this.muted = false;
    this.volume = 0.5;
    this.tracks = [
      { name: 'Theme', tempo: 124, render: (s, t, d) => this._renderTheme(s, t, d) },
      { name: 'Rock-n-Roll', tempo: 152, render: (s, t, d) => this._renderRock(s, t, d) },
      { name: 'GIGaBOY (Gen Z)', tempo: 140, render: (s, t, d) => this._renderGen(s, t, d) },
    ];
    this.trackIndex = 0;
    this.tempo = this.tracks[0].tempo;
    this._musicPlaying = false;
    this._schedTimer = null;
    this._chatterTimer = null;
    this._tickTimer = null;
    this.rider = null; // live refs from session:begin (read only)
    this.session = null;
    this.mood = 'day';
    this._ride = null;
    this._amb = null;
    this._nextBird = 0;
    this._nextCricket = 0;
  }

  // ---- lifecycle -----------------------------------------------------------

  // Never throws: a browser that refuses audio (no AudioContext, autoplay
  // policy, a context that cannot be created) just plays a silent game.
  init(ctx = null) {
    if (this.ctx) {
      this.resume();
      return true;
    }
    try {
      this._init(ctx);
      return !!this.ctx;
    } catch (e) {
      this.ctx = null;
      this._ride = null;
      return false;
    }
  }

  _init(ctx) {
    const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!ctx && !Ctx) return;
    const c = ctx || new Ctx();
    this.ctx = c;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    comp.connect(c.destination);
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(comp);
    const bus = (v) => {
      const g = c.createGain();
      g.gain.value = v;
      g.connect(this.master);
      return g;
    };
    this.musicGain = bus(0.26);
    this.drums = bus(0.85); // drums kept their old level (they used to go straight to master)
    this.voiceGain = bus(0.14);
    this.sfx = bus(0.9);
    this.cue = bus(1.9); // warnings and small UI cues: short, thin sounds that need lifting
    this.rideGain = bus(0);
    this.ambGain = bus(0);
    // One shared white-noise buffer (2 s); every noise burst reads a slice.
    const n = Math.floor(c.sampleRate * 2);
    this._nb = c.createBuffer(1, n, c.sampleRate);
    const d = this._nb.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }

  /** Silence everything (page hidden / paused): stops the music and the
   * ride loop and suspends the context so nothing runs in the background. */
  suspend() {
    this.stopMusic();
    try {
      if (this.ctx && this.ctx.state === 'running') this.ctx.suspend?.();
    } catch {
      /* ignore */
    }
  }

  /** Undo suspend() (the music is restarted separately by startMusic). */
  resume() {
    try {
      if (this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed') this.ctx.resume?.()?.catch?.(() => {});
    } catch {
      /* ignore */
    }
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  // ---- mute / volume -----------------------------------------------------

  setMuted(m) {
    this.muted = m;
    this._applyVolume();
  }
  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }
  _applyVolume() {
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
  }
  volumeUp() {
    this.volume = Math.min(1, Math.round((this.volume + 0.1) * 10) / 10);
    this.muted = false;
    this._applyVolume();
    return this.volPct();
  }
  volumeDown() {
    this.volume = Math.max(0, Math.round((this.volume - 0.1) * 10) / 10);
    this._applyVolume();
    return this.volPct();
  }
  volPct() {
    return Math.round(this.volume * 100);
  }

  nextTrack() {
    this.trackIndex = (this.trackIndex + 1) % this.tracks.length;
    this.tempo = this.tracks[this.trackIndex].tempo;
    return this.tracks[this.trackIndex].name;
  }

  // ---- shift wiring (from audio/bindings) -------------------------------

  /** Live refs for the ride loop: { rider, session } (read only). */
  setRide({ rider = null, session = null } = {}) {
    this.rider = rider;
    this.session = session;
  }

  /** Ambience for a render preset name (unknown names map by keyword). */
  setMood(preset = '') {
    const p = String(preset);
    this.mood = /night/.test(p) ? 'night' : /sunset|dusk|evening/.test(p) ? 'dusk' : /noon|day|overcast/.test(p) ? 'noon' : 'morning';
  }

  // ---- synth primitives ---------------------------------------------------

  // An oscillator voice: fast attack, exponential decay; optional pitch slide and pan.
  _voice(freq, when, dur, type = 'sine', peak = 0.2, dest = null, { to = 0, attack = 0.01, pan = 0 } = {}) {
    if (!this.ctx) return;
    const c = this.ctx;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(peak, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(g);
    this._out(g, dest || this._def || this.sfx, pan);
    osc.start(when);
    osc.stop(when + dur + 0.03);
  }

  // A filtered noise burst. filter: 'lowpass' | 'highpass' | 'bandpass' (with f, optional sweep f2, q).
  _noise(when, dur, peak = 0.2, hpf = 0, { filter = null, f = 1000, f2 = 0, q = 0.8, dest = null, pan = 0, attack = 0.004 } = {}) {
    if (!this.ctx) return;
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this._nb;
    let node = src;
    const type = filter || (hpf ? 'highpass' : null);
    if (type) {
      const bq = c.createBiquadFilter();
      bq.type = type;
      bq.frequency.setValueAtTime(hpf || f, when);
      if (f2) bq.frequency.exponentialRampToValueAtTime(f2, when + dur);
      bq.Q.value = q;
      src.connect(bq);
      node = bq;
    }
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(peak, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    node.connect(g);
    this._out(g, dest || this._def || this.sfx, pan);
    src.start(when, Math.random() * 1.5, dur + 0.05);
  }

  // Run `fn` with `bus` as the default destination.
  _via(bus, fn) {
    const prev = this._def;
    this._def = bus;
    try {
      fn();
    } finally {
      this._def = prev;
    }
  }

  _out(node, dest, pan) {
    if (pan && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(p);
      p.connect(dest);
    } else node.connect(dest);
  }

  _kick(t, dest = this.drums) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    g.gain.setValueAtTime(0.6, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + 0.18);
  }
  _snare(t, dest = this.drums) {
    this._noise(t, 0.14, 0.22, 1200, { dest, attack: 0.002 });
    this._voice(180, t, 0.1, 'triangle', 0.14, dest);
  }
  _hat(t, dest = this.drums) {
    this._noise(t, 0.03, 0.05, 7000, { dest, attack: 0.002 });
  }
  _808(t, freq, dur) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.5, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.08);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
  // A small bell: a few inharmonic partials.
  _bell(f, when, dur = 0.6, peak = 0.12, pan = 0) {
    for (const [m, a] of [[1, 1], [2.76, 0.45], [5.4, 0.25]]) this._voice(f * m, when, dur / m ** 0.3, 'sine', peak * a, null, { attack: 0.003, pan });
  }

  // ---- gameplay SFX ----------------------------------------------------------

  throw(side = 0) {
    if (!this.ctx) return;
    const t = this.now;
    this._noise(t, 0.2, 0.32, 0, { filter: 'bandpass', f: 500, f2: 2600, q: 1.4, pan: side * 0.4, attack: 0.03 });
    this._voice(380, t, 0.1, 'triangle', 0.08, null, { to: 620, pan: side * 0.3 });
  }

  /** Delivery feedback by result; pitch climbs with the combo. */
  delivery({ result, combo = 1, bullseye = false, cashMult = 1 } = {}) {
    if (!this.ctx) return;
    if (result === 'window') return this.windowSmash();
    const t = this.now;
    const step = PENTA[Math.min(PENTA.length - 1, Math.max(0, (combo | 0) - 1))];
    const root = 72 + step;
    // A soft thump of the bag landing, then the chime.
    this._noise(t, 0.08, 0.25, 0, { filter: 'lowpass', f: 500 });
    const notes = result === 'bonus' ? [0, 4, 7, 12, 16] : [0, 7, 12];
    notes.forEach((n, i) => this._voice(mtof(root + n), t + 0.03 + i * 0.055, 0.22, 'triangle', 0.22));
    notes.forEach((n, i) => this._voice(mtof(root + n + 12), t + 0.03 + i * 0.055, 0.12, 'square', 0.035));
    if (result === 'bonus') this._bell(mtof(root + 24), t + 0.3, 0.8, 0.1);
    if (bullseye) this._sparkle(t + 0.25, 5);
    if (cashMult > 1) this._coin(t + 0.2);
  }

  /** Legacy: deliver(true) = mailbox bonus jingle (flow's Konami easter egg). */
  deliver(bonus = false) {
    this.delivery({ result: bonus ? 'bonus' : 'perfect', combo: 1 });
  }

  windowSmash() {
    if (!this.ctx) return;
    const t = this.now;
    this._noise(t, 0.09, 0.5, 0, { filter: 'lowpass', f: 1200 });
    this._noise(t, 0.6, 0.35, 3500);
    for (let i = 0; i < 9; i++) this._voice(rand(2400, 6200), t + 0.02 + i * rand(0.025, 0.06), rand(0.08, 0.2), 'sine', 0.07, null, { attack: 0.002, pan: rand(-0.6, 0.6) });
  }

  miss(reason = null) {
    if (!this.ctx) return;
    const t = this.now;
    // Squelchy splat: a low thump with a falling "plop".
    this._noise(t, 0.16, 0.35, 0, { filter: 'lowpass', f: 900, f2: 200 });
    this._voice(reason === 'short' ? 260 : 320, t + 0.01, 0.18, 'sine', 0.2, null, { to: 110 });
  }

  orderMissed() {
    if (!this.ctx) return;
    const t = this.now;
    this._voice(mtof(67), t, 0.16, 'triangle', 0.12);
    this._voice(mtof(62), t + 0.13, 0.28, 'triangle', 0.12);
  }

  /** Hazard contact by outcome; the family flavours the impact. */
  hazard({ outcome, kind } = {}) {
    if (!this.ctx) return;
    const t = this.now;
    const fam = FAMILY[kind] || 'bot';
    switch (outcome) {
      case 'bump':
        this._voice(95, t, 0.16, 'sine', 0.35, null, { to: 60 });
        this._noise(t, 0.08, 0.15, 0, { filter: 'lowpass', f: 400 });
        return;
      case 'smash':
        this._impact(t, fam, 0.8);
        this._coin(t + 0.08);
        this._voice(mtof(84), t + 0.05, 0.25, 'square', 0.07, null, { to: mtof(96) });
        return;
      case 'blocked':
        // Shield "bwong".
        this._voice(220, t, 0.45, 'sine', 0.3, null, { to: 440 });
        this._voice(330, t, 0.4, 'triangle', 0.12, null, { to: 990 });
        this._noise(t, 0.15, 0.12, 3000);
        return;
      default:
        this._impact(t, fam, outcome === 'damage' ? 0.85 : 1.1);
        if (outcome === 'knockdown' || outcome === 'fatal') this.knockdown(t + 0.12);
    }
  }

  _impact(t, fam, k = 1) {
    if (fam === 'thud') {
      this._voice(80, t, 0.22, 'sine', 0.5 * k, null, { to: 45 });
      this._noise(t, 0.12, 0.25 * k, 0, { filter: 'lowpass', f: 500 });
      return;
    }
    if (fam === 'karen') {
      // An indignant squawk.
      this._voice(520, t, 0.28, 'sawtooth', 0.22 * k, null, { to: 780 });
      this._voice(390, t + 0.18, 0.3, 'sawtooth', 0.2 * k, null, { to: 300 });
      this._noise(t, 0.1, 0.2 * k, 0, { filter: 'lowpass', f: 800 });
      return;
    }
    if (fam === 'zap') {
      this._voice(1800, t, 0.3, 'sawtooth', 0.12 * k, null, { to: 120 });
      this._noise(t, 0.25, 0.18 * k, 2500);
      return;
    }
    // Metal: crunch + clank (+ glass on cars).
    this._noise(t, 0.3 * k, 0.5 * k, 0, { filter: 'lowpass', f: 1800, f2: 300 });
    this._voice(fam === 'bot' || fam === 'drone' ? 210 : 120, t, 0.3, 'sawtooth', 0.22 * k, null, { to: 60 });
    this._voice(fam === 'bot' || fam === 'drone' ? 1450 : 820, t + 0.01, 0.18, 'square', 0.06 * k, null, { attack: 0.002 });
    if (fam === 'car' || fam === 'van' || fam === 'truck') this._noise(t + 0.04, 0.35, 0.16 * k, 4000);
  }

  knockdown(t = this.now) {
    if (!this.ctx) return;
    // Tumble: a few bouncing thuds and a bike clatter.
    for (let i = 0; i < 3; i++) this._voice(110 - i * 15, t + 0.12 + i * 0.16, 0.14, 'sine', 0.3 - i * 0.07, null, { to: 55 });
    for (let i = 0; i < 4; i++) this._voice(rand(900, 1700), t + 0.08 + i * 0.07, 0.06, 'square', 0.04, null, { attack: 0.002 });
  }

  remount() {
    if (!this.ctx) return;
    const t = this.now;
    // Bike bell: ring-ring.
    this._bell(2100, t, 0.35, 0.09);
    this._bell(2100, t + 0.16, 0.45, 0.09);
  }

  /** A hazard announces itself. */
  telegraph(kind, side = 0) {
    if (!this.ctx) return;
    this._via(this.cue, () => {
      const t = this.now;
      const fam = FAMILY[kind] || 'bot';
      const pan = (side || 0) * 0.5;
      if (fam === 'car' || fam === 'van' || fam === 'truck') {
        // Horn honk (a fat dyad).
        const f = fam === 'truck' ? 165 : fam === 'van' ? 233 : 311;
        for (const [d, a] of [[0, 0], [0.22, 0.02]]) {
          this._voice(f, t + d, 0.18, 'sawtooth', 0.08, null, { pan, attack: 0.01 + a });
          this._voice(f * 1.26, t + d, 0.18, 'sawtooth', 0.06, null, { pan });
        }
      } else if (fam === 'drone') {
        this._voice(180, t, 0.6, 'sawtooth', 0.05, null, { to: 240, pan, attack: 0.15 });
      } else if (fam === 'karen') {
        this._voice(460, t, 0.22, 'sawtooth', 0.07, null, { to: 620, pan });
        this._voice(600, t + 0.24, 0.3, 'sawtooth', 0.07, null, { to: 420, pan });
      } else if (fam === 'zap') {
        this._voice(1760, t, 0.08, 'square', 0.05, null, { pan });
        this._voice(1760, t + 0.14, 0.08, 'square', 0.05, null, { pan });
      } else {
        this._voice(880, t, 0.09, 'square', 0.05, null, { pan });
        this._voice(660, t + 0.11, 0.12, 'square', 0.05, null, { pan });
      }
    });
  }

  nearMiss(streak = 1) {
    if (!this.ctx) return;
    const t = this.now;
    this._noise(t, 0.28, 0.3, 0, { filter: 'bandpass', f: 2400, f2: 500, q: 1.2, attack: 0.02 });
    const n = Math.min(streak | 0, 5);
    this._voice(mtof(79 + PENTA[n]), t + 0.06, 0.12, 'square', 0.05);
  }

  crate() {
    if (!this.ctx) return;
    const t = this.now;
    // Reload: a mechanical clack-clack and a bright chime.
    this._noise(t, 0.04, 0.3, 1500);
    this._noise(t + 0.09, 0.05, 0.3, 1200);
    this._voice(mtof(81), t + 0.12, 0.14, 'triangle', 0.18);
    this._voice(mtof(88), t + 0.18, 0.2, 'triangle', 0.16);
  }

  powerupStart(id) {
    if (!this.ctx) return;
    const t = this.now;
    if (id === 'star') {
      [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this._voice(mtof(72 + n), t + i * 0.045, 0.2, 'square', 0.12));
      this._sparkle(t + 0.3, 6);
    } else if (id === 'shield') {
      this._voice(180, t, 0.6, 'sine', 0.25, null, { to: 360, attack: 0.08 });
      this._voice(270, t, 0.6, 'triangle', 0.08, null, { to: 540, attack: 0.08 });
    } else if (id === 'energy') {
      this._noise(t, 0.5, 0.18, 0, { filter: 'bandpass', f: 3000, f2: 7000, q: 2 }); // fizz
      this._voice(300, t, 0.45, 'sawtooth', 0.08, null, { to: 1200 });
    } else if (id === 'cash') {
      this._coin(t);
      this._coin(t + 0.12);
    } else if (id === 'magnet') {
      for (let i = 0; i < 4; i++) this._voice(400 + i * 60, t + i * 0.07, 0.14, 'sine', 0.12, null, { to: 300 + i * 90 });
    } else this._voice(500, t, 0.4, 'sine', 0.15, null, { to: 1000 });
  }

  powerupEnd() {
    if (!this.ctx) return;
    this._via(this.cue, () => {
      const t = this.now;
      this._voice(700, t, 0.35, 'triangle', 0.1, null, { to: 220 });
    });
  }

  _coin(t) {
    this._voice(mtof(88), t, 0.07, 'square', 0.1, null, { attack: 0.002 });
    this._voice(mtof(95), t + 0.06, 0.25, 'square', 0.1, null, { attack: 0.002 });
  }

  _sparkle(t, n) {
    for (let i = 0; i < n; i++) this._voice(mtof(96 + PENTA[(i * 3) % 7]), t + i * 0.04, 0.12, 'sine', 0.05, null, { attack: 0.002, pan: rand(-0.5, 0.5) });
  }

  combo(n) {
    if (!this.ctx || n < 2) return;
    this._via(this.cue, () => {
      const t = this.now + 0.18; // after the delivery chime
      const k = Math.min(n, 10);
      if (n % 5 === 0) [0, 4, 7, 12].forEach((s, i) => this._voice(mtof(79 + s), t + i * 0.06, 0.18, 'square', 0.06));
      else this._voice(mtof(79 + PENTA[k % PENTA.length]), t, 0.1, 'square', 0.04);
    });
  }

  comboBreak() {
    if (!this.ctx) return;
    this._via(this.cue, () => {
      const t = this.now;
      this._voice(mtof(76), t, 0.12, 'square', 0.04, null, { to: mtof(64) });
    });
  }

  starGain() {
    if (!this.ctx) return;
    this._via(this.cue, () => {
      this._sparkle(this.now, 7);
    });
  }

  timerWarn(left) {
    if (!this.ctx) return;
    this._via(this.cue, () => {
      const t = this.now;
      const hi = left <= 5;
      this._voice(hi ? 1320 : 990, t, 0.09, 'square', hi ? 0.08 : 0.06);
      if (left >= 10) this._voice(990, t + 0.14, 0.09, 'square', 0.06);
    });
  }

  boostStart() {
    if (!this.ctx) return;
    this._via(this.cue, () => {
      const t = this.now;
      this._noise(t, 0.35, 0.18, 0, { filter: 'bandpass', f: 400, f2: 2200, q: 1, attack: 0.05 });
    });
  }

  // Crossing bell: dings for ~2 s, then the horn.
  trainWarn() {
    if (!this.ctx) return;
    const t = this.now;
    for (let i = 0; i < 8; i++) this._bell(1250, t + i * 0.26, 0.35, 0.08, i % 2 ? 0.3 : -0.3);
    this.trainHorn(t + 1.4);
  }
  trainHorn(t = this.now) {
    if (!this.ctx) return;
    for (const [d, len] of [[0, 0.8], [1.0, 0.6]]) {
      this._voice(220, t + d, len, 'sawtooth', 0.12, null, { attack: 0.05 });
      this._voice(277, t + d, len, 'sawtooth', 0.09, null, { attack: 0.05 });
      this._voice(330, t + d, len, 'sawtooth', 0.07, null, { attack: 0.05 });
    }
  }
  gates(down = true) {
    if (!this.ctx) return;
    const t = this.now;
    this._noise(t, 0.08, 0.3, 0, { filter: 'lowpass', f: 700 });
    this._voice(down ? 160 : 120, t, 0.5, 'square', 0.05, null, { to: down ? 90 : 200, attack: 0.05 });
  }
  trainPass() {
    if (!this.ctx) return;
    const t = this.now;
    this._noise(t, 2.2, 0.4, 0, { filter: 'lowpass', f: 300, f2: 900, attack: 0.3 });
    for (let i = 0; i < 10; i++) this._noise(t + i * 0.21, 0.06, 0.2, 0, { filter: 'bandpass', f: 1600, q: 3 });
  }

  shiftStart() {
    if (!this.ctx) return;
    const t = this.now + 0.05;
    this._bell(2100, t, 0.35, 0.08);
    this._bell(2100, t + 0.15, 0.5, 0.08);
  }
  shiftEnd(success) {
    if (!this.ctx) return;
    this._via(this.cue, () => {
      const t = this.now;
      const notes = success ? [0, 4, 7, 12, 7, 12, 16] : [7, 6, 5, 0];
      notes.forEach((n, i) => this._voice(mtof(67 + n), t + i * (success ? 0.09 : 0.16), success ? 0.2 : 0.3, 'square', 0.07));
    });
  }

  // Legacy names (old callers).
  restock() {
    this.crate();
  }
  hit() {
    this.hazard({ outcome: 'damage', kind: 'roomba' });
  }
  crash() {
    this.hazard({ outcome: 'knockdown', kind: 'sedan' });
  }
  thud() {
    this.hazard({ outcome: 'bump', kind: 'bump' });
  }

  // ---- ride loop + ambience -------------------------------------------------

  _buildRide() {
    const c = this.ctx;
    const loopNoise = () => {
      const s = c.createBufferSource();
      s.buffer = this._nb;
      s.loop = true;
      s.start(c.currentTime, Math.random());
      return s;
    };
    const r = {};
    // Tyre hum: lowpassed noise.
    r.tyreSrc = loopNoise();
    r.tyreF = c.createBiquadFilter();
    r.tyreF.type = 'lowpass';
    r.tyreF.frequency.value = 300;
    r.tyreG = c.createGain();
    r.tyreG.gain.value = 0;
    r.tyreSrc.connect(r.tyreF).connect(r.tyreG).connect(this.rideGain);
    // Motor whine: two detuned oscillators through a lowpass.
    r.motorA = c.createOscillator();
    r.motorA.type = 'sawtooth';
    r.motorB = c.createOscillator();
    r.motorB.type = 'triangle';
    r.motorF = c.createBiquadFilter();
    r.motorF.type = 'lowpass';
    r.motorF.frequency.value = 900;
    r.motorG = c.createGain();
    r.motorG.gain.value = 0;
    r.motorA.connect(r.motorF);
    r.motorB.connect(r.motorF);
    r.motorF.connect(r.motorG).connect(this.rideGain);
    r.motorA.start();
    r.motorB.start();
    // Wind: bandpassed noise rising with speed².
    r.windSrc = loopNoise();
    r.windF = c.createBiquadFilter();
    r.windF.type = 'bandpass';
    r.windF.Q.value = 0.6;
    r.windG = c.createGain();
    r.windG.gain.value = 0;
    r.windSrc.connect(r.windF).connect(r.windG).connect(this.rideGain);
    this._ride = r;
    // Ambience bed: very quiet lowpassed air.
    const a = {};
    a.src = loopNoise();
    a.f = c.createBiquadFilter();
    a.f.type = 'lowpass';
    a.f.frequency.value = 350;
    a.g = c.createGain();
    a.g.gain.value = 0.05;
    a.src.connect(a.f).connect(a.g).connect(this.ambGain);
    this._amb = a;
  }

  _startLive() {
    if (!this.ctx) return;
    if (!this._ride) this._buildRide();
    const t = this.now;
    this.rideGain.gain.setTargetAtTime(1, t, 0.2);
    this.ambGain.gain.setTargetAtTime(1, t, 0.6);
    clearInterval(this._tickTimer);
    this._tickTimer = setInterval(() => this._tick(), TICK_MS);
  }

  _stopLive() {
    clearInterval(this._tickTimer);
    this._tickTimer = null;
    if (!this.ctx || !this._ride) return;
    const t = this.now;
    this.rideGain.gain.setTargetAtTime(0, t, 0.08);
    this.ambGain.gain.setTargetAtTime(0, t, 0.2);
    // Then stop the loop's sources for good (they used to run for ever at
    // gain 0); the next _startLive builds a fresh set.
    const r = this._ride;
    const a = this._amb;
    this._ride = null;
    this._amb = null;
    for (const src of [r.tyreSrc, r.motorA, r.motorB, r.windSrc, a?.src]) {
      try {
        src?.stop(t + 1.2);
      } catch {
        /* already stopped */
      }
    }
  }

  // ~25 Hz: follow the rider's speed, schedule ambience events.
  _tick() {
    if (!this.ctx || !this._ride) return;
    const t = this.now;
    const r = this._ride;
    const rider = this.rider;
    const down = !rider || rider.down;
    const base = rider?.baseSpeed || 1;
    const v = down ? 0 : Math.min(1.2, (rider.speed || 0) / (base * 1.85)); // 0..1 (1 = full boost)
    const boost = !down && !!this.session?.boosting;
    const k = 0.09;
    r.tyreF.frequency.setTargetAtTime(220 + 900 * v, t, k);
    r.tyreG.gain.setTargetAtTime(v > 0.02 ? 0.05 + 0.12 * v : 0, t, k);
    const f = 55 + 120 * v + (boost ? 45 : 0);
    r.motorA.frequency.setTargetAtTime(f, t, k);
    r.motorB.frequency.setTargetAtTime(f * 2.01, t, k);
    r.motorF.frequency.setTargetAtTime(boost ? 2200 : 700 + 500 * v, t, k);
    r.motorG.gain.setTargetAtTime(v > 0.02 ? 0.018 + 0.035 * v + (boost ? 0.04 : 0) : 0, t, k);
    r.windF.frequency.setTargetAtTime(400 + 1800 * v, t, k);
    r.windG.gain.setTargetAtTime(0.18 * v * v + (boost ? 0.07 : 0), t, k);
    this._ambience(t);
  }

  _ambience(t) {
    const m = this.mood;
    const birds = m === 'morning' ? [1.2, 3.5] : m === 'noon' ? [2.5, 6] : m === 'dusk' ? [5, 11] : null;
    if (birds && t >= this._nextBird) {
      this._nextBird = t + rand(birds[0], birds[1]);
      this._bird(t + 0.05);
    }
    const crickets = m === 'night' ? [0.5, 1.3] : m === 'dusk' ? [1.4, 3] : null;
    if (crickets && t >= this._nextCricket) {
      this._nextCricket = t + rand(crickets[0], crickets[1]);
      this._cricket(t + 0.05);
    }
  }

  _bird(t) {
    const pan = rand(-0.8, 0.8);
    const base = rand(2600, 4200);
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const f = base * rand(0.9, 1.15);
      this._voice(f, t + i * rand(0.08, 0.14), 0.07, 'sine', 0.035, this.ambGain, { to: f * rand(1.2, 1.6), attack: 0.005, pan });
    }
  }

  _cricket(t) {
    const pan = rand(-0.9, 0.9);
    const f = rand(4200, 4800);
    for (let i = 0; i < 4; i++) this._voice(f, t + i * 0.045, 0.03, 'sine', 0.018, this.ambGain, { attack: 0.004, pan });
  }

  // ---- phone chatter ----------------------------------------------------------

  _chatter() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + 0.05;
    if (Math.random() < 0.4) {
      for (let i = 0; i < 4; i++) this._voice(540 + i * 90, t + i * 0.09, 0.08, 'sine', 0.5, this.voiceGain);
      return;
    }
    const syll = 4 + Math.floor(Math.random() * 6);
    let f = 200 + Math.random() * 80;
    let when = t;
    for (let i = 0; i < syll; i++) {
      f = Math.max(140, Math.min(360, f + (Math.random() - 0.45) * 60));
      const dur = 0.08 + Math.random() * 0.07;
      this._voice(f, when, dur, 'triangle', 0.5, this.voiceGain);
      when += dur + 0.02 + Math.random() * 0.04;
    }
    if (Math.random() < 0.5) this._voice(f + 70, when, 0.12, 'triangle', 0.45, this.voiceGain);
  }

  _scheduleChatter() {
    this._chatterTimer = setTimeout(() => {
      this._chatter();
      this._scheduleChatter();
    }, 5000 + Math.random() * 6000);
  }

  // ---- music --------------------------------------------------------------------

  // Music runs while a shift is live (flow starts it on shift start / resume and
  // stops it on pause / shift end), so the ride loop and ambience follow it.
  startMusic() {
    if (!this.ctx || this._musicPlaying) return false;
    this.resume();
    this._musicPlaying = true;
    this._step = 0;
    this._nextNote = this.ctx.currentTime + 0.1;
    this.tempo = this.tracks[this.trackIndex].tempo;
    this._scheduler();
    this._scheduleChatter();
    this._startLive();
    return true;
  }

  stopMusic() {
    this._musicPlaying = false;
    clearTimeout(this._schedTimer);
    this._schedTimer = null;
    clearTimeout(this._chatterTimer);
    this._chatterTimer = null;
    this._stopLive();
  }

  _scheduler() {
    if (!this._musicPlaying) return;
    const stepDur = 60 / this.tempo / 4;
    while (this._nextNote < this.ctx.currentTime + 0.12) {
      this.tracks[this.trackIndex].render(this._step, this._nextNote, stepDur);
      this._nextNote += stepDur;
      this._step = (this._step + 1) % 32;
    }
    this._schedTimer = setTimeout(() => this._scheduler(), 25);
  }

  _renderTheme(s, t, stepDur) {
    const mg = this.musicGain;
    if (KICK(s)) this._kick(t);
    if (SNARE(s)) this._snare(t);
    if (HAT(s)) this._hat(t);
    const root = BASS_ROOTS[Math.floor(s / 8)];
    if (s % 4 === 0) this._voice(mtof(root), t, stepDur * 3, 'triangle', 0.42, mg);
    if (s % 8 === 6) this._voice(mtof(root + 7), t, stepDur * 1.5, 'triangle', 0.3, mg);
    if (s % 8 === 0) for (const iv of [12, 15, 19]) this._voice(mtof(root + iv), t, stepDur * 7, 'sine', 0.1, mg);
    const note = LEAD[s];
    if (note != null) this._voice(mtof(note), t, stepDur * 1.6, 'square', 0.14, mg);
  }

  _renderRock(s, t, stepDur) {
    const mg = this.musicGain;
    if (s % 4 === 0) this._kick(t);
    if (s % 8 === 4) this._snare(t);
    if (s % 2 === 1) this._hat(t);
    const root = [45, 45, 50, 52][Math.floor(s / 8)];
    if (s % 2 === 0) {
      this._voice(mtof(root - 12), t, stepDur * 1.8, 'sawtooth', 0.3, mg);
      this._voice(mtof(root - 5), t, stepDur * 1.8, 'sawtooth', 0.16, mg);
    }
    const n = ROCK_RIFF[s];
    if (n != null) this._voice(mtof(n), t, stepDur * 1.4, 'sawtooth', 0.16, mg);
  }

  _renderGen(s, t, stepDur) {
    const mg = this.musicGain;
    if (s === 8 || s === 24) this._snare(t);
    const bassNotes = { 0: 33, 6: 33, 10: 36, 16: 31, 22: 31, 26: 29 };
    if (bassNotes[s] != null) this._808(t, mtof(bassNotes[s]), stepDur * 5);
    this._hat(t);
    if (s % 8 === 7) this._hat(t + stepDur * 0.5);
    if (s % 16 === 14) {
      this._hat(t + stepDur * 0.33);
      this._hat(t + stepDur * 0.66);
    }
    const bell = { 0: 84, 4: 83, 8: 79, 14: 81, 16: 84, 20: 88, 26: 83 };
    if (bell[s] != null) this._voice(mtof(bell[s]), t, stepDur * 3, 'sine', 0.12, mg);
  }
}
