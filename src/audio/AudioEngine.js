// GIGaBOY's audio: the game-specific content layered on the generic engine/Audio
// — three switchable chiptune tracks, gameplay SFX, and the "phone chatter"
// (the muffled gabbing of GIGaBOY on his earpods to his gurlfriend). All
// procedural; zero asset files. init() must run from a user gesture.
import { Audio } from '../engine/Audio.js';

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

export class AudioEngine extends Audio {
  constructor() {
    super();
    // Three switchable tracks (Tab cycles them).
    this.tracks = [
      { name: 'Theme', tempo: 124, render: (s, t, d) => this._renderTheme(s, t, d) },
      { name: 'Rock-n-Roll', tempo: 152, render: (s, t, d) => this._renderRock(s, t, d) },
      { name: 'GIGaBOY (Gen Z)', tempo: 140, render: (s, t, d) => this._renderGen(s, t, d) },
    ];
    this.tempo = this.tracks[0].tempo;
    this._chatterTimer = null;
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
  thud() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._voice(110, t, 0.12, 'sine', 0.28); // soft low bump
  }
  trainHorn() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // Two-tone diesel horn (a perfect-fifth-ish dyad), held.
    this._voice(220, t, 0.9, 'sawtooth', 0.18);
    this._voice(330, t, 0.9, 'sawtooth', 0.14);
    this._voice(220, t + 1.0, 0.7, 'sawtooth', 0.16);
    this._voice(330, t + 1.0, 0.7, 'sawtooth', 0.12);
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

  // Music start/stop also drives the phone chatter (only when music truly (re)starts).
  startMusic() {
    if (super.startMusic()) this._scheduleChatter();
  }
  stopMusic() {
    super.stopMusic();
    if (this._chatterTimer) clearTimeout(this._chatterTimer);
    this._chatterTimer = null;
  }

  // ---- track 0: Theme (bright chiptune over Am-F-C-G) ----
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

  // ---- track 1: Rock-n-Roll (driving backbeat, sawtooth riff) ----
  _renderRock(s, t, stepDur) {
    const mg = this.musicGain;
    if (s % 4 === 0) this._kick(t); // four-on-the-floor
    if (s % 8 === 4) this._snare(t); // backbeat
    if (s % 2 === 1) this._hat(t); // offbeat hats
    // Power-chord roots A A D E over two bars; straight 8ths.
    const rockRoots = [45, 45, 50, 52];
    const root = rockRoots[Math.floor(s / 8)];
    if (s % 2 === 0) {
      this._voice(mtof(root - 12), t, stepDur * 1.8, 'sawtooth', 0.3, mg);
      this._voice(mtof(root - 5), t, stepDur * 1.8, 'sawtooth', 0.16, mg); // fifth
    }
    // Bluesy pentatonic riff lead.
    const riff = [
      69, null, 72, 74, null, 74, 72, 69, 67, null, 69, null, 72, null, 69, null,
      69, null, 72, 74, 76, null, 74, 72, 69, null, 67, 69, null, null, 67, 65,
    ];
    const n = riff[s];
    if (n != null) this._voice(mtof(n), t, stepDur * 1.4, 'sawtooth', 0.16, mg);
  }

  // ---- track 2: GIGaBOY (Gen Z trap: half-time, 808s, hat rolls) ----
  _renderGen(s, t, stepDur) {
    const mg = this.musicGain;
    // Half-time clap on beats 2 & 4 of the 2-bar loop.
    if (s === 8 || s === 24) this._snare(t);
    // Booming 808 on syncopated hits, following a minor riff.
    const bassNotes = { 0: 33, 6: 33, 10: 36, 16: 31, 22: 31, 26: 29 }; // A1 C2 G1 F1
    if (bassNotes[s] != null) this._808(t, mtof(bassNotes[s]), stepDur * 5);
    // Trap hats: steady 16ths with occasional 32nd-note rolls.
    this._hat(t);
    if (s % 8 === 7) this._hat(t + stepDur * 0.5); // roll
    if (s % 16 === 14) {
      this._hat(t + stepDur * 0.33);
      this._hat(t + stepDur * 0.66);
    }
    // Sparse, moody bell melody.
    const bell = { 0: 84, 4: 83, 8: 79, 14: 81, 16: 84, 20: 88, 26: 83 };
    if (bell[s] != null) this._voice(mtof(bell[s]), t, stepDur * 3, 'sine', 0.12, mg);
  }
}
