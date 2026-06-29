// Generic procedural Web Audio engine — game-agnostic and reusable.
//
// Provides: AudioContext lifecycle, master/music/aux gain buses, mute + volume,
// a small synth-primitive toolkit (oscillator voices, noise, drums, sub-bass),
// and a lookahead music scheduler that plays a list of game-supplied 32-step
// track renderers. A game uses it by subclassing (or by setting `.tracks` and
// adding its own SFX methods) — see src/audio/AudioEngine.js for the GIGaBOY
// content layered on top.
//
// init() must be called from a user gesture (browser autoplay policy).
export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.voiceGain = null; // secondary "aux" bus (voice/ambience), kept quieter
    this.muted = false;
    this.volume = 0.5;
    // Tracks are game content: [{ name, tempo, render(step, time, stepDur) }].
    // The subclass populates this; the scheduler plays tracks[trackIndex].
    this.tracks = [];
    this.trackIndex = 0;
    this.tempo = 120;
    this._musicPlaying = false;
    this._schedTimer = null;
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
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.3;
    this.musicGain.connect(this.master);
    this.voiceGain = this.ctx.createGain();
    this.voiceGain.gain.value = 0.16;
    this.voiceGain.connect(this.master);
  }

  // ---- mute / volume ----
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

  // Cycle to the next soundtrack; the running scheduler picks it up immediately.
  nextTrack() {
    if (!this.tracks.length) return '';
    this.trackIndex = (this.trackIndex + 1) % this.tracks.length;
    this.tempo = this.tracks[this.trackIndex].tempo;
    return this.tracks[this.trackIndex].name;
  }

  // ---- synth primitives (used by track renderers + SFX) ----
  // An oscillator "voice" with a fast attack and exponential decay.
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

  // A decaying noise burst, optionally high-pass filtered (hats/snares).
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

  // 808-style sub bass with a short downward pitch slide.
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

  // ---- lookahead music scheduler ----
  // Returns true if music actually (re)started, so subclasses can hook on it.
  startMusic() {
    if (!this.ctx || this._musicPlaying || !this.tracks.length) return false;
    this._musicPlaying = true;
    this._step = 0;
    this._nextNote = this.ctx.currentTime + 0.1;
    this.tempo = this.tracks[this.trackIndex].tempo;
    this._scheduler();
    return true;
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
    this.tracks[this.trackIndex].render(s, t, stepDur);
  }

  stopMusic() {
    this._musicPlaying = false;
    if (this._schedTimer) clearTimeout(this._schedTimer);
    this._schedTimer = null;
  }
}
