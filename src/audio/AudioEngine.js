// Tiny Web Audio synth: a looping chiptune soundtrack + gameplay SFX, all
// generated procedurally so the game ships with zero audio asset files.
// Must be init()'d from a user gesture (browser autoplay policy).
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.muted = false;
    this._step = 0;
    this._timer = null;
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
    this.musicGain.gain.value = 0.32;
    this.musicGain.connect(this.master);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }
  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  // ---- one synth voice with an ADSR-ish envelope ----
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

  _noise(when, dur, peak) {
    if (!this.ctx) return;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = peak;
    src.connect(g);
    g.connect(this.master);
    src.start(when);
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

  // ---- looping soundtrack: bassline + arpeggio, 16-step pattern ----
  startMusic() {
    if (!this.ctx || this._timer) return;
    // Minor-key arcade vibe (A minor-ish). Semitone offsets from base notes.
    const bass = [0, 0, 7, 0, 5, 5, 3, 3, 0, 0, 7, 0, 8, 8, 10, 10];
    const lead = [12, 15, 19, 24, 19, 15, 12, 10, 12, 15, 19, 22, 19, 15, 12, 17];
    const bassRoot = 55; // A1
    const leadRoot = 220; // A3
    const stepDur = 0.14; // ~107 BPM in 16ths

    const tick = () => {
      const t = this.ctx.currentTime + 0.02;
      const i = this._step % 16;
      this._voice(bassRoot * Math.pow(2, bass[i] / 12), t, stepDur * 1.6, 'triangle', 0.5, this.musicGain);
      if (i % 2 === 0) {
        this._voice(leadRoot * Math.pow(2, lead[i] / 12), t, stepDur * 0.9, 'square', 0.16, this.musicGain);
      }
      // light hat on the off-beats
      if (i % 4 === 2) this._noise(t, 0.03, 0.05);
      this._step++;
    };
    tick();
    this._timer = setInterval(tick, stepDur * 1000);
  }

  stopMusic() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }
}
