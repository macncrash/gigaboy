// Moving things you hear coming: each hazard's motion loop from its telegraph
// until it is behind you, and the train (horn approaching, the crossing bell
// while the gates are down, the rumble and wheel-clack of it passing).
//
// A loop is one tracked voice (mixer.voice with pos + update): its sources
// run for the hazard's life; every engine tick moves its position, re-pans and
// re-levels it by distance (mixer.follow), darkens it with distance (air
// absorption) and bends its pitch by closing speed (Doppler, exaggerated ×3
// so it reads on small speakers).
//
// Positions: when the game hands us the live hazard list (session:begin
// `hazards`, or engine.attach({ hazards })) a loop follows the real hazard;
// otherwise it extrapolates from the telegraph (position, side, lead time).
import { SFX, FAMILY } from './sfx.js';
import { rand } from './synth.js';

const C_SOUND = 343 / 3; // exaggerated Doppler
const ONCOMING = new Set(['sedan', 'minivan', 'cybertruck']);
const LEVEL = { car: 0.5, truck: 0.6, van: 0.45, prius: 0.28, drone: 0.38, roomba: 0.26, servebot: 0.22, ring: 0.12 };

export class Traffic {
  constructor(mixer, synth) {
    this.m = mixer;
    this.s = synth;
    this.hazards = null; // live list (feature-detected)
    this.rider = null;
    this._horn = new Map(); // railZ -> time of the last approach horn
    this._bells = new Map(); // railZ -> voice
  }

  reset() {
    this._horn.clear();
    this._bells.clear();
  }

  // ---- hazard loops --------------------------------------------------------

  /** A hazard announced itself: start its motion loop (if it has one). */
  telegraph(e) {
    const kind = e.kind;
    const fam = FAMILY[kind];
    const lvlKey = kind === 'prius' ? 'prius' : kind === 'roomba' || kind === 'servebot' || kind === 'ring' ? kind : fam;
    const level = LEVEL[lvlKey];
    if (!level) return null;
    const L = this.m.listener;
    const at = e.at;
    const pos = at ? { x: at.x, z: at.z } : L ? { x: (e.side || 1) * 3, z: L.z - 40 } : null;
    if (!pos) return null;
    const v = this.m.voice('traffic', { pos, gain: level });
    if (!v) return null;
    const lead = Math.max(0.5, Math.min(8, e.lead ?? 3));
    const life = Math.min(14, lead + 4);
    const t = this.m.now;
    const p = this._patch(v, kind, t, life, lead);
    // Kinematics: oncoming traffic closes at dist/lead (rider speed included).
    let vz = 0;
    if (ONCOMING.has(kind) && L) {
      const dist = Math.abs(L.z - pos.z);
      const rs = this.rider?.speed || 0;
      vz = Math.max(2, dist / lead - rs);
    }
    v.k = { kind, vz, t0: t, life, prevD: null, oscs: p.oscs, air: p.air, base: level };
    v.update = (vv, now, Lr, dt) => this._update(vv, now, Lr, dt);
    return v;
  }

  _patch(v, kind, t, life, lead) {
    const c = this.m.ctx;
    const m = this.m;
    const N = (n) => m.node(v, n);
    const end = t + life;
    const osc = (type, f, gain, to) => {
      const o = N(c.createOscillator());
      o.type = type;
      o.frequency.value = f;
      const g = N(c.createGain());
      g.gain.value = gain;
      o.connect(g).connect(to);
      m.play(v, o, t, end);
      return o;
    };
    const lfo = (type, f, depth, ...params) => {
      const o = N(c.createOscillator());
      o.type = type;
      o.frequency.value = f;
      const g = N(c.createGain());
      g.gain.value = depth;
      o.connect(g);
      for (const p of params) g.connect(p);
      m.play(v, o, t, end);
      return o;
    };
    const noise = (type, f, q, gain, to) => {
      const s = N(c.createBufferSource());
      s.buffer = this.s.buf.white;
      s.loop = true;
      const b = N(c.createBiquadFilter());
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      const g = N(c.createGain());
      g.gain.value = gain;
      s.connect(b).connect(g).connect(to);
      m.play(v, s, t, end);
      return s;
    };
    // Envelope: fade in over 0.4 s (it comes out of the distance), out at the end.
    const env = N(c.createGain());
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(1, t + 0.4);
    env.gain.setValueAtTime(1, end - 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    const air = N(c.createBiquadFilter());
    air.type = 'lowpass';
    air.frequency.value = 3000;
    air.connect(env).connect(v.out);
    const mix = N(c.createGain());
    mix.connect(air);
    const oscs = [];
    v.peak = 1;
    switch (kind) {
      case 'sedan':
      case 'minivan':
      case 'slowcar': {
        // Petrol engine: sawtooth firing note + a sub, through a muffler
        // lowpass; tyre roar. The weaving sedan revs as it swings.
        const f = kind === 'minivan' ? 46 : 54;
        const lp = N(c.createBiquadFilter());
        lp.type = 'lowpass';
        lp.frequency.value = 650;
        lp.connect(mix);
        const a = osc('sawtooth', f, 0.5, lp);
        const b = osc('square', f / 2, 0.25, lp);
        oscs.push(a, b);
        noise('bandpass', 520, 0.5, 0.35, mix);
        if (kind === 'sedan') lfo('sine', 0.45, 140, a.detune, b.detune);
        break;
      }
      case 'cybertruck': {
        // Electric: a big inverter whine climbing as it accelerates at you,
        // and heavy tyre roar.
        const a = osc('sine', 300, 0.35, mix);
        const b = osc('triangle', 450, 0.15, mix);
        a.frequency.setValueAtTime(300, t);
        a.frequency.linearRampToValueAtTime(820, t + lead);
        b.frequency.setValueAtTime(450, t);
        b.frequency.linearRampToValueAtTime(1230, t + lead);
        oscs.push(a, b);
        noise('bandpass', 420, 0.5, 0.5, mix);
        break;
      }
      case 'amazon': {
        // Idling diesel van and its reversing beeper (on 0.5 s, off 0.5 s).
        const lp = N(c.createBiquadFilter());
        lp.type = 'lowpass';
        lp.frequency.value = 320;
        lp.connect(mix);
        oscs.push(osc('sawtooth', 30, 0.6, lp), osc('square', 60.4, 0.25, lp));
        const am = N(c.createGain());
        am.gain.value = 0.5;
        am.connect(mix);
        const beep = N(c.createOscillator());
        beep.type = 'square';
        beep.frequency.value = 1040;
        const bg = N(c.createGain());
        bg.gain.value = 0.22;
        beep.connect(bg).connect(am);
        m.play(v, beep, t, end);
        oscs.push(beep);
        lfo('square', 1, 0.5, am.gain);
        break;
      }
      case 'prius': {
        // A hybrid creeping backwards: the pedestrian-warning hum and a soft
        // reversing chime.
        oscs.push(osc('sine', 440, 0.25, mix), osc('sine', 662, 0.15, mix));
        const am = N(c.createGain());
        am.gain.value = 0.5;
        am.connect(mix);
        const beep = N(c.createOscillator());
        beep.frequency.value = 1320;
        const bg = N(c.createGain());
        bg.gain.value = 0.25;
        beep.connect(bg).connect(am);
        m.play(v, beep, t, end);
        oscs.push(beep);
        lfo('square', 1.6, 0.5, am.gain);
        break;
      }
      case 'drone': {
        // Four rotors: two slightly different buzzes beating, a blade-rate
        // tremolo, and rotor wash.
        const bp = N(c.createBiquadFilter());
        bp.type = 'bandpass';
        bp.frequency.value = 900;
        bp.Q.value = 0.7;
        const trem = N(c.createGain());
        trem.gain.value = 0.7;
        bp.connect(trem).connect(mix);
        oscs.push(osc('sawtooth', 165, 0.5, bp), osc('sawtooth', 172, 0.5, bp));
        noise('highpass', 1500, 0.7, 0.15, mix);
        lfo('sine', 21, 0.3, trem.gain);
        break;
      }
      case 'roomba': {
        // Vacuum: a fan's broadband whirr and its little motor.
        noise('bandpass', 2400, 1.2, 0.5, mix);
        oscs.push(osc('sine', 300, 0.15, mix));
        break;
      }
      case 'servebot': {
        // Delivery robot: small geared motors whining as it trundles.
        const a = osc('triangle', 210, 0.3, mix);
        const b = osc('sine', 420, 0.12, mix);
        oscs.push(a, b);
        lfo('sine', 5, 60, a.detune, b.detune);
        noise('bandpass', 1800, 2, 0.06, mix);
        break;
      }
      case 'ring': {
        // The laser curtain: a thin beating hum that sweeps with the beam.
        const a = osc('sine', 1100, 0.3, mix);
        const b = osc('sine', 1103.5, 0.3, mix);
        oscs.push(a, b);
        lfo('sine', 0.9, 300, a.detune, b.detune);
        break;
      }
      default:
        mix.gain.value = 0;
    }
    return { oscs, air };
  }

  // Track the hazard: position (live or extrapolated), air filter, Doppler.
  _update(v, now, L, dt) {
    const k = v.k;
    const age = now - k.t0;
    if (age > k.life) {
      this.m.stop(v, 0.2);
      return;
    }
    const live = this._live(k.kind, v.pos);
    if (live) {
      v.pos.x = live.x;
      v.pos.z = live.z;
    } else if (k.vz) v.pos.z += k.vz * Math.min(0.1, dt || 0.04);
    const dx = v.pos.x - L.x;
    const dz = v.pos.z - L.z;
    const d = Math.hypot(dx, dz);
    // Well behind and going away: done.
    if (dz > 25) {
      this.m.stop(v, 0.4);
      return;
    }
    k.air?.frequency.setTargetAtTime(700 + 9000 * (10 / (10 + d)), now, 0.08);
    if (k.prevD != null && dt > 0) {
      const vr = (k.prevD - d) / dt; // + approaching
      const mult = Math.max(0.75, Math.min(1.35, C_SOUND / (C_SOUND - vr)));
      const cents = 1200 * Math.log2(mult);
      for (const o of k.oscs) o.detune.setTargetAtTime(cents, now, 0.08);
    }
    k.prevD = d;
  }

  // The live hazard of this kind nearest the voice (needs the hazard list).
  _live(kind, near) {
    const items = this.hazards?.items;
    if (!items?.length) return null;
    let best = null;
    let bd = 25 * 25;
    for (const h of items) {
      if ((h.def?.id ?? h.kind) !== kind) continue;
      const p = h.mesh?.position;
      if (!p) continue;
      const d = (p.x - near.x) ** 2 + (p.z - near.z) ** 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  // ---- the train ---------------------------------------------------------------

  /** train:warn — the horn from down the line, coming closer. */
  horn(railZ) {
    const t = this.m.now;
    if (t - (this._horn.get(railZ) ?? -99) < 8) return;
    this._horn.set(railZ, t);
    const side = Math.random() < 0.5 ? -1 : 1;
    const pos = { x: side * 140, z: railZ };
    const v = this.m.voice('traffic', { pos, gain: 4 }); // heard from far down the line
    if (!v) return;
    const c = this.m.ctx;
    const m = this.m;
    const life = 6.2;
    // Five-chime horn chord through a brassy lowpass; the US crossing signal
    // (long, long, short, long) as amplitude steps.
    const lp = m.node(v, c.createBiquadFilter());
    lp.type = 'lowpass';
    lp.frequency.value = 1500;
    const am = m.node(v, c.createGain());
    am.gain.value = 0;
    lp.connect(am).connect(v.out);
    for (const f of [277, 330, 415, 494, 554]) {
      const o = m.node(v, c.createOscillator());
      o.type = 'sawtooth';
      o.frequency.value = f;
      const g = m.node(v, c.createGain());
      g.gain.value = 0.05;
      o.connect(g).connect(lp);
      m.play(v, o, t, t + life);
    }
    let w = t + 0.1;
    for (const len of [1.1, 1.1, 0.45, 1.6]) {
      am.gain.setTargetAtTime(1, w, 0.04);
      am.gain.setTargetAtTime(0, w + len, 0.06);
      w += len + 0.3;
    }
    v.peak = 0.25;
    v.update = (vv, now, L) => {
      const u = Math.min(1, (now - t) / life);
      vv.pos.x = side * (140 - 110 * u); // the train coming up to the crossing
      if (now > t + life) this.m.stop(vv, 0.2);
    };
  }

  /** train:gates — the crossing bell rings while the gates are down. */
  gates(railZ, down) {
    const m = this.m;
    if (!down) {
      const v = this._bells.get(railZ);
      if (v) m.stop(v, 0.3);
      this._bells.delete(railZ);
      SFX.gateMotor?.({ m, s: this.s }, { pos: { x: 4.6, z: railZ }, up: true });
      return;
    }
    if (this._bells.has(railZ)) return;
    SFX.gateMotor?.({ m, s: this.s }, { pos: { x: 4.6, z: railZ } });
    const v = m.voice('traffic', { pos: { x: 5, z: railZ }, gain: 1.6 });
    if (!v) return;
    const c = m.ctx;
    const t = m.now;
    const life = 40;
    // Electronic crossing bell: struck-bell partials, re-struck ~2.2 times a
    // second by a falling sawtooth envelope (no new nodes per strike).
    const am = m.node(v, c.createGain());
    am.gain.value = 0.5;
    am.connect(v.out);
    const sum = m.node(v, c.createGain());
    sum.gain.value = 0.11;
    sum.connect(am);
    for (const [r, a] of [[1, 1], [2.76, 0.4], [5.4, 0.2]]) {
      const o = m.node(v, c.createOscillator());
      o.frequency.value = 880 * r;
      const g = m.node(v, c.createGain());
      g.gain.value = a;
      o.connect(g).connect(sum);
      m.play(v, o, t, t + life);
    }
    const lfo = m.node(v, c.createOscillator());
    lfo.type = 'sawtooth';
    lfo.frequency.value = 2.2;
    const depth = m.node(v, c.createGain());
    depth.gain.value = -0.5; // falling ramp: strike, decay, strike
    lfo.connect(depth).connect(am.gain);
    m.play(v, lfo, t, t + life);
    v.peak = 0.2;
    v.update = (vv, now) => {
      if (now > t + life - 0.5) {
        m.stop(vv, 0.3);
        this._bells.delete(railZ);
      }
    };
    this._bells.set(railZ, v);
  }

  /** train:pass — rumble, wheel clack over the rail joints, a close horn blast. */
  pass(railZ) {
    const m = this.m;
    const pos = { x: 0, z: railZ };
    const v = m.voice('traffic', { pos, gain: 2.2 });
    if (!v) return;
    const s = this.s;
    const t = m.now;
    s.noise(v, t, { dur: 4.5, peak: 0.45, filter: 'lowpass', f: 160, q: 0.6, attack: 0.25, hold: 3.2, buf: 'pink' });
    s.noise(v, t, { dur: 4.2, peak: 0.12, filter: 'bandpass', f: 700, q: 0.5, attack: 0.3, hold: 3, buf: 'pink' });
    // Bogies: pairs of clacks, a car every ~0.8 s.
    for (let w = 0.2; w < 4; w += 0.8) {
      for (const d of [0, 0.11, 0.52, 0.63]) s.noise(v, t + w + d, { dur: 0.05, peak: 0.16, filter: 'bandpass', f: rand(1300, 1800), q: 3, attack: 0.002 });
    }
    for (const f of [277, 330, 415, 494]) s.tone(v, t, { f, dur: 1.2, type: 'sawtooth', peak: 0.025, attack: 0.05, hold: 0.8, lp: 1600 });
    v.update = (vv, now) => {
      if (now > t + 4.8) m.stop(vv, 0.3);
    };
  }

  stopAll() {
    this.m.stopCats(['traffic'], 0.25);
    this._bells.clear();
  }
}
