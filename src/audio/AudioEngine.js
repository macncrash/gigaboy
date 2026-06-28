// Procedural Web Audio: a multi-track chiptune soundtrack (drums + bass + chord
// pads + lead) on a lookahead scheduler, gameplay SFX, and "phone chatter" — the
// muffled gabbing of GIGaBOY on his earpods to his gurlfriend. Zero asset files.
// init() must be called from a user gesture (autoplay policy).

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12); // midi note -> frequency

// 2-bar, 32-step (16th-note) patterns over Am – F – C – G.
const BASS_ROOTS = [45, 41, 48, 43]; // A2 F2 C3 G2, one per 8-step block
const LEAD = [
  // bar 1 (Am, F)            // bar 2 (C, G)
  76, null, 72, 74, 76, null, 72, null, 71, null, 72, 74, 71, null, 67, null,
  72, null, 76, 79, 76, null, 72, null, 74, null, 71, 74, 79, null, 78, null,
];
const HAT = (s) => s % 2 === 0;
const KICK = (s) => s % 8 === 0 || s % 8 === 6;
const SNARE = (s) => s % 8 === 4;

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.muted = false;
    this.tempo = 124;
    this._musicPlaying = false;
    this._chatterTimer = null;
  }

  init() {
    if (this.ctx) {
      this.ctx.resume?.();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.3;
    this.musicGain.connect(this.master);
    this.voiceGain = this.ctx.createGain(); // phone chatter bus (kept quiet)
    this.voiceGain.gain.value = 0.16;
    this.voiceGain.connect(this.master);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }
  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  // ---- synth primitives ----
  _voice(freq, when, dur, type, peak, dest) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(peak, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(g);
    g.connect(dest || this.master);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  _noise(when, dur, peak, hpf) {
    if (!this.ctx) return;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    let node = src;
    if (hpf) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = hpf;
      src.connect(f);
      node = f;
    }
    const g = this.ctx.createGain();
    g.gain.value = peak;
    node.connect(g);
    g.connect(this.master);
    src.start(when);
  }

  _kick(t) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    g.gain.setValueAtTime(0.6, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.18);
  }
  _snare(t) {
    this._noise(t, 0.14, 0.22, 1200);
    this._voice(180, t, 0.1, 'triangle', 0.14, this.master);
  }
  _hat(t) {
    this._noise(t, 0.03, 0.05, 7000);
  }

  // ---- SFX ----
  throw() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._voice(520, t, 0.12, 'square', 0.25);
    this._voice(780, t + 0.04, 0.1, 'square', 0.18);
  }
  deliver(bonus = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const seq = bonus ? [660, 880, 1175, 1568] : [660, 988, 1319];
    seq.forEach((f, i) => this._voice(f, t + i * 0.06, 0.16, 'triangle', 0.3));
  }
  restock() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._voice(880, t, 0.1, 'sine', 0.25);
    this._voice(1320, t + 0.05, 0.12, 'sine', 0.22);
  }
  hit() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._voice(140, t, 0.18, 'sawtooth', 0.3);
    this._noise(t, 0.18, 0.25);
  }
  crash() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._voice(90, t, 0.3, 'sawtooth', 0.32);
    this._noise(t, 0.3, 0.35);
  }

  // ---- phone chatter: GIGaBOY gabbing to his gurlfriend ----
  // Muffled "blip speech": a run of short pitched notes with a speechy contour,
  // sometimes answered by a higher, sweeter giggle.
  _chatter() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + 0.05;
    const giggle = Math.random() < 0.4;
    if (giggle) {
      // her: quick rising "hee-hee-hee"
      const base = 540;
      for (let i = 0; i < 4; i++) {
        this._voice(base + i * 90, t + i * 0.09, 0.08, 'sine', 0.5, this.voiceGain);
      }
      return;
    }
    // him: a mumbled sentence of 4-9 syllables around a low-ish pitch
    const syll = 4 + Math.floor(Math.random() * 6);
    let f = 200 + Math.random() * 80;
    let when = t;
    for (let i = 0; i < syll; i++) {
      f += (Math.random() - 0.45) * 60; // wander like intonation
      f = Math.max(140, Math.min(360, f));
      const dur = 0.08 + Math.random() * 0.07;
      this._voice(f, when, dur, 'triangle', 0.5, this.voiceGain);
      when += dur + 0.02 + Math.random() * 0.04;
    }
    // occasional questioning upward inflection at the end
    if (Math.random() < 0.5) this._voice(f + 70, when, 0.12, 'triangle', 0.45, this.voiceGain);
  }

  _scheduleChatter() {
    // Next phone burst in 5–11s.
    const delay = 5000 + Math.random() * 6000;
    this._chatterTimer = setTimeout(() => {
      this._chatter();
      this._scheduleChatter();
    }, delay);
  }

  // ---- looping soundtrack via lookahead scheduler ----
  startMusic() {
    if (!this.ctx || this._musicPlaying) return;
    this._musicPlaying = true;
    this._step = 0;
    this._nextNote = this.ctx.currentTime + 0.1;
    this._scheduler();
    this._scheduleChatter();
  }

  _scheduler() {
    if (!this._musicPlaying) return;
    const stepDur = 60 / this.tempo / 4; // 16th note
    while (this._nextNote < this.ctx.currentTime + 0.12) {
      this._scheduleStep(this._step, this._nextNote, stepDur);
      this._nextNote += stepDur;
      this._step = (this._step + 1) % 32;
    }
    this._schedTimer = setTimeout(() => this._scheduler(), 25);
  }

  _scheduleStep(s, t, stepDur) {
    const mg = this.musicGain;
    // drums
    if (KICK(s)) this._kick(t);
    if (SNARE(s)) this._snare(t);
    if (HAT(s)) this._hat(t);
    // bass: root on each beat of the current chord block
    const block = Math.floor(s / 8);
    const root = BASS_ROOTS[block];
    if (s % 4 === 0) this._voice(mtof(root), t, stepDur * 3, 'triangle', 0.42, mg);
    if (s % 8 === 6) this._voice(mtof(root + 7), t, stepDur * 1.5, 'triangle', 0.3, mg);
    // chord pad at the top of each block
    if (s % 8 === 0) {
      for (const iv of [12, 15, 19]) {
        this._voice(mtof(root + iv), t, stepDur * 7, 'sine', 0.1, mg);
      }
    }
    // lead melody
    const note = LEAD[s];
    if (note != null) this._voice(mtof(note), t, stepDur * 1.6, 'square', 0.14, mg);
  }

  stopMusic() {
    this._musicPlaying = false;
    if (this._schedTimer) clearTimeout(this._schedTimer);
    if (this._chatterTimer) clearTimeout(this._chatterTimer);
    this._schedTimer = null;
    this._chatterTimer = null;
  }
}
