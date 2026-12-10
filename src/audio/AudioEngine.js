// GIGaBOY audio, all synthesised at runtime (no audio files, ever): the public
// face of the sound system. audio/bindings.js maps bus events, DOM menu
// events and the controller event onto the methods here; ui/flow drives mute,
// volume, track choice, pause and the music.
//
//   mixer.js     graph, buses, limiter, voice caps, ducking, slow motion
//   synth.js     oscillator / noise / modal-ring / formant-voice primitives
//   sfx.js       every one-shot sound, and the CATALOG the harness renders
//   ride.js      the rider's bike: tyres, wind, pedals, motor, scrape
//   ambience.js  a bed per mood + spot sounds placed on the street
//   traffic.js   hazard motion loops and the train
//   music.js     the three tracks
//
// Nothing makes a sound before init(), and init() is only called from a user
// gesture (bindings: the first pointer/key press; ui/flow: starting a shift).
// init(ctx) also accepts an OfflineAudioContext (the harness renders with it).
import { features } from '../game/features.js';
import { Ambience, moodFor } from './ambience.js';
import { Mixer, spatial } from './mixer.js';
import { TRACKS } from './music.js';
import { Ride } from './ride.js';
import { SFX } from './sfx.js';
import { Synth, rand } from './synth.js';
import { Traffic } from './traffic.js';

const TICK_MS = 40;
// Slow-motion beats, as FxDirector's hit-stop presets [scale, hold, ease].
const SLOW = { knockdown: [0.22, 0.2, 0.22], fatal: [0.06, 0.2, 0.5] };
const world = () => features.audioWorld !== false;

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.m = null; // Mixer
    this.s = null; // Synth
    this.muted = false;
    this.volume = 0.5;
    this.tracks = TRACKS;
    this.trackIndex = 0;
    this.tempo = TRACKS[0].tempo;
    this._musicPlaying = false;
    this._schedTimer = null;
    this._chatterTimer = null;
    this._tickTimer = null;
    this._idleTimer = null;
    this.rider = null; // live refs from session:begin (read only)
    this.session = null;
    this.street = null;
    this.time = null; // optional: core/Time (attach) for the true slow-motion scale
    this.mood = 'morning';
    this.preset = '';
    this.vehicle = 'ebike';
    this.ride = null;
    this.amb = null;
    this.traffic = null;
    this._glassAt = new Map();
    this._paused = false;
    this._lastTick = 0;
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
      this.m = null;
      return false;
    }
  }

  _init(ctx) {
    const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!ctx && !Ctx) return;
    const c = ctx || new Ctx({ latencyHint: 'interactive' });
    const offline = typeof OfflineAudioContext !== 'undefined' && c instanceof OfflineAudioContext;
    this.ctx = c;
    this.offline = offline;
    this.m = new Mixer(c, { offline });
    this.s = new Synth(this.m);
    this.a = { m: this.m, s: this.s };
    this.traffic = new Traffic(this.m, this.s);
    this.m.master.gain.value = this.muted ? 0 : this.volume;
    this.m.woke();
  }

  // The bed and the bike are built once, the first time a shift goes live.
  _ensureLive() {
    if (!this.ride) this.ride = new Ride(this.m, this.s);
    if (!this.amb) this.amb = new Ambience(this.m, this.s);
    this.ride.setVehicle(this.vehicle);
  }

  /**
   * Silence the game (pause card, page hidden). The music, the bike and the
   * street fade; the context itself is suspended at once when the page is
   * hidden, otherwise after a while idle (menu sounds still work meanwhile).
   */
  suspend(hard = false) {
    const wasLive = this._musicPlaying;
    this.stopMusic();
    if (!this.ctx) return;
    const hidden = hard || (typeof document !== 'undefined' && document.hidden);
    if (wasLive && !hidden) {
      this._paused = true;
      this.ui('uiPause');
    }
    clearTimeout(this._idleTimer);
    if (hidden) this._suspendCtx();
    else this._idleTimer = setTimeout(() => this._suspendCtx(), 20000);
  }

  _suspendCtx() {
    try {
      if (this.ctx && !this.offline && this.ctx.state === 'running') this.ctx.suspend?.();
    } catch {
      /* ignore */
    }
  }

  /** Undo suspend() (the music is restarted separately by startMusic). */
  resume() {
    clearTimeout(this._idleTimer);
    try {
      if (this.ctx && !this.offline && this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
        this.m.woke();
        this.ctx.resume?.()?.catch?.(() => {});
      }
    } catch {
      /* ignore */
    }
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  /** Optional late wiring: { time } (true slow-motion scale), { hazards } (live list). */
  attach({ time, hazards } = {}) {
    if (time) this.time = time;
    if (hazards && this.traffic) this.traffic.hazards = hazards;
    if (hazards) this._hazards = hazards;
    return this;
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
    if (this.m) this.m.setVolume(this.muted ? 0 : this.volume);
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

  /** Live refs: { rider, session, street, hazards? } (read only). */
  setRide({ rider = null, session = null, street = null, hazards = null } = {}) {
    this.rider = rider;
    this.session = session;
    this.street = street;
    if (hazards) this.attach({ hazards });
    this.amb?.reset(street);
    this._streetSet = street;
  }

  /** Ambience (and wet tyres) for a render preset name. */
  setMood(preset = '') {
    this.preset = String(preset || '');
    this.mood = moodFor(this.preset, features.rain !== false);
    if (this.amb) this.amb.setMood(world() ? this.mood : 'none');
    this.ride?.setWet(this.mood === 'rain');
  }

  setVehicle(id) {
    this.vehicle = id || 'ebike';
    this.ride?.setVehicle(this.vehicle);
  }

  // ---- helpers -----------------------------------------------------------------

  _play(name, o = {}) {
    if (!this.m) return;
    try {
      SFX[name]?.(this.a, o);
    } catch {
      /* a sound must never break the game */
    }
  }

  // Pan of a world position relative to the rider (gameplay feedback is
  // panned but not distance-attenuated: it must stay clear).
  _panOf(at, fallback = 0) {
    const p = this.rider?.position;
    if (!at || !p) return fallback;
    return spatial(at, p).pan;
  }

  // ---- gameplay SFX ----------------------------------------------------------

  throw(side = 0) {
    this._play('throw', { side });
  }

  /** Delivery by result: deck thud by quality, mailbox clank + flag, a window. */
  delivery(e = {}) {
    const pan = this._panOf(e.at);
    if (e.result === 'window') {
      this.glassBreak(e);
      this._play('uhoh', { pan: pan * 0.5 });
      return;
    }
    if (e.result === 'bonus') this._play('mailbox', { pan });
    else this._play('deck', { pan, quality: e.quality ?? (e.bullseye ? 1 : 0.7) });
    this._play('payoff', { result: e.result, combo: e.combo ?? 1, bullseye: !!e.bullseye, cashMult: e.cashMult ?? 1 });
  }

  /** Legacy: deliver(true) = mailbox bonus jingle (flow's Konami easter egg). */
  deliver(bonus = false) {
    this.delivery({ result: bonus ? 'bonus' : 'perfect', combo: 1 });
  }

  /** `break` and `delivery: window` both report one pane: one glass sound. */
  glassBreak(e = {}) {
    const key = e.lotId ?? 'pane';
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - (this._glassAt.get(key) ?? -1e9) < 150) return;
    this._glassAt.set(key, now);
    if (this._glassAt.size > 64) this._glassAt.clear();
    this._play('glass', { pan: this._panOf(e.at) });
  }

  windowSmash() {
    this.glassBreak({});
  }

  miss(reason = null, e = {}) {
    this._play('miss', { reason, pan: this._panOf(e.at) });
  }

  orderMissed() {
    this._play('orderMissed');
  }

  /** Hazard contact by outcome; the hazard's family flavours the impact. */
  hazard(e = {}) {
    const { outcome, kind } = e;
    switch (outcome) {
      case 'smash':
        return this._play('smash', { kind });
      case 'bump':
        if (kind === 'pothole' || kind === 'bump' || kind === 'package') return this._play('contact', { kind, k: 0.6 });
        return this._play('bumpHit');
      case 'blocked':
        return this._play('shield');
      default: {
        const k = outcome === 'fatal' ? 1.25 : outcome === 'knockdown' ? 1.1 : 0.85;
        this._play('contact', { kind, k });
        const slow = SLOW[outcome];
        if (slow && this.m) {
          this.m.slowmo(...slow);
          this._slowAt = this.now;
        }
      }
    }
  }

  /** The wipe-out begins (B4): the courier's side of the crash. */
  riderCrash(e = {}) {
    if (this.m && this.now - (this._slowAt ?? -9) > 0.1) this.m.slowmo(...SLOW.knockdown);
    this._play('crash', { kind: e.kind, side: e.side, speed: e.speed });
  }

  /** Body / bike hitting the ground during a wipe-out. */
  riderImpact(e = {}) {
    this._play('impact', { part: e.part, strength: e.strength, pan: this._panOf(e.at) });
  }

  stagger(e = {}) {
    this._play('stagger', e);
  }

  flinch(e = {}) {
    this._play('flinch', { side: e.side });
  }

  /** A hazard announces itself: its warning, and (world audio) its motion loop. */
  telegraph(kind, side = 0, e = {}) {
    const pan = e.at ? this._panOf(e.at, side * 0.5) : side * 0.5;
    this._play('telegraph', { kind, side: Math.sign(pan) || side });
    if (world() && this.traffic && this.m?.live) {
      try {
        this.traffic.rider = this.rider;
        this.traffic.telegraph({ ...e, kind, side });
      } catch {
        /* never break the game */
      }
    }
  }

  nearMiss(streak = 1, e = {}) {
    const p = this.rider?.position;
    const side = e.at && p ? Math.sign(e.at.x - p.x) || 1 : 1;
    this._play('whoosh', { kind: e.kind, side });
    this._play('nearMissPing', { streak });
  }

  crate() {
    this._play('crate');
  }

  powerupStart(id) {
    this._play('powerup', { id });
  }

  powerupEnd() {
    this._play('powerupEnd');
  }

  remount() {
    this._play('remount');
  }

  combo(n) {
    this._play('combo', { combo: n });
  }

  comboBreak() {
    this._play('comboBreak');
  }

  starGain() {
    this._play('starGain');
  }

  timerWarn(left) {
    this._play('timerWarn', { left });
  }

  boostStart() {
    this._play('boost', { vehicle: this.vehicle });
  }

  boostEnd() {
    this._play('boostEnd', { vehicle: this.vehicle });
  }

  trainWarn(e = {}) {
    if (!this.traffic || !this.m?.live) return;
    const z = e.railZ ?? (this.rider?.position?.z ?? 0) - 60;
    this.traffic.horn(z);
  }

  gates(down = true, e = {}) {
    if (!this.traffic || !this.m?.live) return;
    const z = e.railZ ?? (this.rider?.position?.z ?? 0) - 30;
    this.traffic.gates(z, down);
  }

  trainPass(e = {}) {
    if (!this.traffic || !this.m?.live) return;
    const z = e.railZ ?? (this.rider?.position?.z ?? 0) - 10;
    this.traffic.pass(z);
  }

  /** weather:lightning — thunder follows after a delay set by how close it was. */
  lightning(e = {}) {
    this._play('thunder', { power: e.power });
  }

  shiftStart(e = {}) {
    if (e.vehicle?.id) this.setVehicle(e.vehicle.id);
    this.traffic?.reset();
    this._play('intro');
    this.m?.duck(0.4, 1.4, 0.6);
  }

  shiftEnd(success) {
    this.traffic?.stopAll();
    this._play('outro', { success: !!success });
    this.m?.duck(0.3, 2.5, 1);
  }

  /**
   * ambient:* events from the neighbourhood (B2). The name after the prefix
   * and the payload's kind / what / mood choose the voice; `at` places it.
   */
  ambient(type = '', e = {}) {
    if (!world() || !this.m) return;
    const key = `${type} ${e.kind ?? ''} ${e.what ?? ''} ${e.type ?? ''} ${e.mood ?? ''} ${e.reaction ?? ''}`.toLowerCase();
    const at = e.at || e.pos || e.position || (e.x != null && e.z != null ? { x: e.x, z: e.z } : null);
    const o = { gain: e.gain ?? 1 };
    if (at && this.rider?.position) o.pos = { x: at.x, z: at.z };
    else o.pan = e.side ? e.side * 0.6 : rand(-0.5, 0.5);
    const map = [
      [/angry|furious|mad|yell/, 'shout', { mood: 'angry' }, 'customer'],
      [/happy|cheer|wave|thank|bullseye|delight/, 'shout', { mood: 'happy' }, 'customer'],
      [/shrug|meh|confus/, 'shout', { mood: 'shrug' }, 'customer'],
      [/customer|react/, 'shout', { mood: 'happy' }, 'customer'],
      [/dog|bark|woof/, 'bark', { size: e.size ?? rand(0.4, 0.9), n: e.n ?? 2 }, 'bark'],
      [/sprinkler/, 'sprinkler', { duration: e.duration ?? 4 }, 'sprinkler'],
      [/hose|water/, 'hose', { duration: e.duration ?? 3 }, 'hose'],
      [/kid|child|play|laugh/, 'kids', {}, 'kids'],
      [/chatter|bus|talk|crowd|people/, 'chatter', {}, 'chatter'],
      [/garage/, 'gateMotor', { up: /open|up/.test(key) }, 'garage'],
      [/door/, 'door', { close: /close|shut/.test(key) }, 'door'],
      [/ball|basket|dribble|bounce/, 'basketball', {}, 'basketball'],
      [/chime/, 'windChime', {}, 'windChime'],
      [/radio|music|tv/, 'radio', {}, 'radio'],
      [/flock|scatter|flutter|wing/, 'flutter', {}, 'bird'],
      [/bird|chirp/, 'bird', {}, 'bird'],
      [/cat|meow/, 'meow', {}, 'cat'],
      [/mower/, 'mower', { duration: e.duration ?? 4 }, 'mower'],
      [/horn|honk/, 'hornFar', {}, 'horn'],
    ];
    for (const [re, name, extra, kind] of map) {
      if (!re.test(key)) continue;
      this.amb?.heard(kind);
      this._play(name, { ...o, ...extra });
      this._ambientHeard = (this._ambientHeard || 0) + 1;
      return name;
    }
    this._ambientUnknown = (this._ambientUnknown || 0) + 1;
    return null;
  }

  /** A menu sound (bindings: focus moves, clicks, back, buy, pad). */
  ui(name) {
    if (!this.m) return;
    if (!this.offline && this.ctx.state !== 'running' && !(typeof document !== 'undefined' && document.hidden)) this.resume();
    this._play(name);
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
  knockdown() {
    this.riderCrash({ kind: 'rear' });
  }

  // ---- the live layers: bike, street, traffic ------------------------------------

  _startLive() {
    if (!this.m) return;
    this._ensureLive();
    this.amb.reset(this._streetSet ?? this.street);
    this.amb.setMood(world() ? this.mood : 'none');
    this.ride.setWet(this.mood === 'rain');
    this.m.fadeBus('ride', true, 0.2);
    this.m.fadeBus('amb', true, 0.6);
    this._lastTick = this.now;
    clearInterval(this._tickTimer);
    if (!this.offline) this._tickTimer = setInterval(() => this.tick(), TICK_MS);
  }

  _stopLive() {
    clearInterval(this._tickTimer);
    this._tickTimer = null;
    if (!this.m) return;
    this.m.fadeBus('ride', false, 0.08);
    this.m.fadeBus('amb', false, 0.2);
    this.ride?.silence();
    this.traffic?.stopAll();
    this.m.stopCats(['amb', 'voice'], 0.3);
  }

  /** ~25 Hz while a shift is live (the harness calls it directly offline). */
  tick() {
    if (!this.m || !this.ride) return;
    const t = this.now;
    const dt = Math.max(0, Math.min(0.2, t - this._lastTick));
    this._lastTick = t;
    try {
      if (this.time?.scale != null) this.m.followScale(this.time.scale);
      const r = this.rider;
      const boost = !!this.session?.boosting && !r?.down;
      if (this.ride.update(r, boost)) this._play('skid');
      const L = r?.position || null;
      if (world()) this.amb.tick(this.a, L);
      this.m.follow(L, dt);
    } catch {
      /* never break the game */
    }
  }

  // ---- phone chatter ----------------------------------------------------------

  _chatter() {
    if (!this.m || this.muted) return;
    const v = this.m.voice('voice');
    if (!v) return;
    const t = this.now + 0.05;
    if (Math.random() < 0.4) {
      for (let i = 0; i < 4; i++) this.s.tone(v, t + i * 0.09, { f: 540 + i * 90, dur: 0.08, peak: 0.5, attack: 0.01 });
      return;
    }
    const syll = 4 + Math.floor(Math.random() * 6);
    let f = 200 + Math.random() * 80;
    let when = t;
    for (let i = 0; i < syll; i++) {
      f = Math.max(140, Math.min(360, f + (Math.random() - 0.45) * 60));
      const dur = 0.08 + Math.random() * 0.07;
      this.s.tone(v, when, { f, dur, type: 'triangle', peak: 0.5, attack: 0.01 });
      when += dur + 0.02 + Math.random() * 0.04;
    }
    if (Math.random() < 0.5) this.s.tone(v, when, { f: f + 70, dur: 0.12, type: 'triangle', peak: 0.45, attack: 0.01 });
  }

  _scheduleChatter() {
    this._chatterTimer = setTimeout(() => {
      this._chatter();
      this._scheduleChatter();
    }, 5000 + Math.random() * 6000);
  }

  // ---- music --------------------------------------------------------------------

  // Music runs while a shift is live (flow starts it on shift start / resume and
  // stops it on pause / shift end), and the bike, street and traffic with it.
  startMusic() {
    if (!this.m || this._musicPlaying) return false;
    this.resume();
    this._musicPlaying = true;
    if (this._paused) {
      this._paused = false;
      this.ui('uiResume');
    }
    this._step = 0;
    this._nextNote = this.now + 0.1;
    this.tempo = this.tracks[this.trackIndex].tempo;
    if (!this.offline) {
      this._scheduler();
      this._scheduleChatter();
    }
    this._startLive();
    return true;
  }

  stopMusic() {
    this._musicPlaying = false;
    this._paused = false;
    clearTimeout(this._schedTimer);
    this._schedTimer = null;
    clearTimeout(this._chatterTimer);
    this._chatterTimer = null;
    this._stopLive();
  }

  _scheduler() {
    if (!this._musicPlaying) return;
    this.renderMusic(this.now + 0.12);
    this._schedTimer = setTimeout(() => this._scheduler(), 25);
  }

  /** Schedule music steps up to audio time `until` (the harness calls it offline). */
  renderMusic(until) {
    const stepDur = 60 / this.tempo / 4;
    const tr = this.tracks[this.trackIndex];
    while (this._nextNote < until) {
      tr.render(this.a, this._step, this._nextNote, stepDur);
      this._nextNote += stepDur;
      this._step = (this._step + 1) % 32;
    }
  }

  // ---- measurement ----------------------------------------------------------------

  /** Node and voice accounting (harness): flat across shifts means nothing leaks. */
  stats() {
    if (!this.m) return { state: 'none' };
    const st = this.m.stats;
    return {
      state: this.ctx.state,
      fixedNodes: st.fixed,
      voiceNodes: this.m.voiceNodes,
      voicesOpen: this.m.all.size,
      created: st.created,
      released: st.released,
      voices: st.voices,
      stolen: st.stolen,
      createdByCat: { ...st.byCat },
      skipped: st.skipped,
      active: this.m.counts(),
      ambientHeard: this._ambientHeard || 0,
      ambientUnknown: this._ambientUnknown || 0,
    };
  }
}
