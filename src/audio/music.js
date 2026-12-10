// The three chiptune tracks (unchanged from before the audio pass), written
// against mixer voices so every note is counted and freed. A track renders one
// 16th-note step at audio time t: render(a, step, t, stepDur), a = { m, s }.
import { mtof } from './synth.js';

// 2-bar, 32-step patterns over Am – F – C – G.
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

function note(a, f, t, dur, type, peak) {
  const v = a.m.voice('music');
  a.s.tone(v, t, { f, dur, type, peak, attack: 0.01 });
}

function kick(a, t) {
  const v = a.m.voice('drums');
  a.s.tone(v, t, { f: 150, to: 48, glide: 0.12, dur: 0.16, peak: 0.6, attack: 0.002 });
}
function snare(a, t) {
  const v = a.m.voice('drums');
  a.s.noise(v, t, { dur: 0.14, peak: 0.22, filter: 'highpass', f: 1200, attack: 0.002 });
  a.s.tone(v, t, { f: 180, dur: 0.1, type: 'triangle', peak: 0.14 });
}
function hat(a, t) {
  const v = a.m.voice('drums');
  a.s.noise(v, t, { dur: 0.03, peak: 0.05, filter: 'highpass', f: 7000, attack: 0.002 });
}
function eightOhEight(a, t, f, dur) {
  const v = a.m.voice('music');
  a.s.tone(v, t, { f: f * 1.5, to: f, glide: 0.08, dur, peak: 0.5, attack: 0.02 });
}

export const TRACKS = [
  {
    name: 'Theme',
    tempo: 124,
    render(a, s, t, d) {
      if (KICK(s)) kick(a, t);
      if (SNARE(s)) snare(a, t);
      if (HAT(s)) hat(a, t);
      const root = BASS_ROOTS[Math.floor(s / 8)];
      if (s % 4 === 0) note(a, mtof(root), t, d * 3, 'triangle', 0.42);
      if (s % 8 === 6) note(a, mtof(root + 7), t, d * 1.5, 'triangle', 0.3);
      if (s % 8 === 0) for (const iv of [12, 15, 19]) note(a, mtof(root + iv), t, d * 7, 'sine', 0.1);
      const n = LEAD[s];
      if (n != null) note(a, mtof(n), t, d * 1.6, 'square', 0.14);
    },
  },
  {
    name: 'Rock-n-Roll',
    tempo: 152,
    render(a, s, t, d) {
      if (s % 4 === 0) kick(a, t);
      if (s % 8 === 4) snare(a, t);
      if (s % 2 === 1) hat(a, t);
      const root = [45, 45, 50, 52][Math.floor(s / 8)];
      if (s % 2 === 0) {
        note(a, mtof(root - 12), t, d * 1.8, 'sawtooth', 0.3);
        note(a, mtof(root - 5), t, d * 1.8, 'sawtooth', 0.16);
      }
      const n = ROCK_RIFF[s];
      if (n != null) note(a, mtof(n), t, d * 1.4, 'sawtooth', 0.16);
    },
  },
  {
    name: 'GIGaBOY (Gen Z)',
    tempo: 140,
    render(a, s, t, d) {
      if (s === 8 || s === 24) snare(a, t);
      const bass = { 0: 33, 6: 33, 10: 36, 16: 31, 22: 31, 26: 29 };
      if (bass[s] != null) eightOhEight(a, t, mtof(bass[s]), d * 5);
      hat(a, t);
      if (s % 8 === 7) hat(a, t + d * 0.5);
      if (s % 16 === 14) {
        hat(a, t + d * 0.33);
        hat(a, t + d * 0.66);
      }
      const bell = { 0: 84, 4: 83, 8: 79, 14: 81, 16: 84, 20: 88, 26: 83 };
      if (bell[s] != null) note(a, mtof(bell[s]), t, d * 3, 'sine', 0.12);
    },
  },
];
