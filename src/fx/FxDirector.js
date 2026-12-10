// FX director: turns bus events (and, between events, the rider's live state)
// into feel — particles, camera shake (via `cameraOffset`, which both camera
// rigs add), hit-stop (time.slowmo), and a DOM overlay for screen flash,
// vignette and chase-cam speed lines. It never changes rules or input.
//
//   new FxDirector(bus, { canvas, particles, time?, cameras? })
//   fx.attach({ time, cameras })   optional late wiring (feature-detected)
//   fx.update(dt)  fx.reset()  fx.dispose()  fx.cameraOffset
//
// Live state (rider speed, boost, power-ups) comes from the `session:begin`
// event's read-only references; without them only event-driven effects run.
import * as THREE from 'three';
import { EV } from '../core/events.js';
import { features } from '../game/features.js';
import { Breakables } from '../gameplay/Breakables.js';
import { paletteColor } from '../render/MaterialLibrary.js';

const pal = (k) => paletteColor(k);

// Palette colours for the particle types (the engine ships neutral defaults).
const TYPE_COLORS = {
  dust: ['concrete.sidewalk', 'concrete.driveway', 'grass.dry'],
  smoke: ['concrete.curb', 'white', 'concrete.sidewalk'],
  trail: ['concrete.sidewalk'],
  confetti: ['flower.pink', 'flower.yellow', 'paint.player_cyan', 'paint.player_green', 'hazard.orange', 'flower.purple', 'white'],
  coin: ['hazard.yellow'],
  sparkle: ['emit.headlight'],
  aura: ['emit.headlight'],
  spark: ['hazard.yellow', 'hazard.orange', 'emit.headlight'],
  debris: ['asphalt.base', 'metal.steel', 'metal.aluminium', 'ink'],
  shard: ['glass.day', 'white', 'metal.chrome'],
  glint: ['white'],
  splat: ['hazard.red'],
  bits: ['hazard.red', 'flower.yellow'],
  ring: ['hazard.yellow'],
  pulse: ['white'],
  streak: ['white'],
  flash: ['emit.lamp'],
  grit: ['grass.dry', 'concrete.curb', 'asphalt.base'],
};

const C = {
  gold: pal('hazard.yellow'),
  cyan: pal('paint.player_cyan'),
  green: pal('paint.player_green'),
  pink: pal('paint.player_pink'),
  purple: pal('flower.purple'),
  blue: pal('emit.led_blue'),
  red: pal('emit.led_red'),
  white: pal('white'),
  asphalt: pal('asphalt.patch'),
};
const POWERUP_COLOR = { energy: C.cyan, star: C.gold, cash: C.green, shield: C.blue, magnet: C.purple };
// Splat colour by what the level is carrying (keyword in level.item).
const ITEM_SPLAT = [
  [/boba|tea/i, ['cloth.khaki', 'ink']],
  [/burrito|bowl/i, ['hazard.orange', 'grass.dry']],
  [/pizza/i, ['hazard.red', 'flower.yellow']],
  [/kombucha|drink/i, ['flower.yellow', 'hazard.orange']],
];

// How hazards break: metal and glass, a person, a hole in the road, a zap.
const HAZARD_STYLE = {
  prius: 'vehicle', sedan: 'vehicle', amazon: 'vehicle', minivan: 'vehicle', cybertruck: 'vehicle', train: 'vehicle',
  roomba: 'bot', servebot: 'bot', drone: 'bot',
  karen: 'soft', package: 'soft',
  pothole: 'ground', bump: 'ground',
  ring: 'zap',
};

// Hit-stop presets: [time scale, hold s, ease s] — a few frames, never more.
const STOP = {
  tiny: [0.35, 0.04, 0.1],
  hit: [0.12, 0.06, 0.16],
  // Wipe-out: a longer, softer slow-motion beat. Costs the same wall time as
  // the old [0.05, 0.09, 0.3] stop (~0.23 s extra), so time lost is unchanged.
  knock: [0.22, 0.2, 0.22],
  fatal: [0.06, 0.2, 0.5],
};

const SHAKE_AMP = { chase: 0.32, iso: 0.7 }; // metres at full trauma
const ISO_SIZE = 1.6; // particle size multiplier in the (distant, orthographic) iso view

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _hc = new THREE.Vector3(); // hazard contact point
const UP = new THREE.Vector3(0, 1, 0);
const BACK = new THREE.Vector3(0, 0, 1);

export class FxDirector {
  constructor(bus, { canvas, particles = null, time = null, cameras = null } = {}) {
    this.reduceMotion = false; // set from Settings (Game.reduceMotion)
    this.bus = bus;
    this.canvas = canvas;
    this.particles = particles;
    this.time = time;
    this.cameras = cameras;
    this.cameraOffset = new THREE.Vector3();
    this.mode = cameras?.mode || 'iso';
    // Live references from session:begin.
    this.session = null;
    this.rider = null;
    this.level = null;
    this._splat = null;
    this._paint();
    this._initState();
    this._buildOverlay();
    // Windows that stay broken (B4). Lives with the FX because Game builds
    // the FX; see contractRequests for moving it to Game.
    this.breakables = particles?.root ? new Breakables(particles.root, bus) : null;
    this._watchQuality(cameras?.quality);

    const on = (type, fn) => bus.on(type, (e) => fn(e || {}));
    this._offs = [
      on(EV.SESSION_BEGIN, (e) => {
        this.session = e.session || null;
        this.rider = e.rider || null;
        this.level = e.level || null;
        this._splat = splatColors(this.level?.item);
      }),
      on(EV.CAMERA_MODE, (e) => e.mode && (this.mode = e.mode)),
      on(EV.THROW, (e) => this._puff(e.at, 'trail', 3)),
      on(EV.DELIVERY, (e) => this._onDelivery(e)),
      on(EV.MISS, (e) => this._onMiss(e)),
      on(EV.ORDER_MISSED, () => this.vignette(C.red, 0.18)),
      on(EV.HAZARD_HIT, (e) => this._onHazard(e)),
      on(EV.HAZARD_NEAR_MISS, (e) => this._onNearMiss(e)),
      on(EV.PICKUP, (e) => this._onPickup(e)),
      on(EV.POWERUP_END, (e) => {
        const p = this._riderAt(1.0);
        if (p) this._emit('pulse', p, 1, { color: POWERUP_COLOR[e.id] || C.white, size: 0.8 });
      }),
      on(EV.RIDER_KNOCKDOWN, () => {
        const p = this._riderAt(0.2);
        if (p) this._emit('dust', p, 14, { speed: 1.6, size: 1.3, spread: 0.4 });
      }),
      on(EV.RIDER_CRASH, (e) => this._onCrash(e)),
      on(EV.RIDER_IMPACT, (e) => this._onImpact(e)),
      on(EV.RIDER_REMOUNT, () => {
        const p = this._riderAt(0.1);
        if (p) this._emit('dust', p, 6, { size: 0.8 });
      }),
      on(EV.STAR_GAIN, () => {
        const p = this._riderAt(1.4);
        if (p) this._emit('sparkle', p, 18, { color: C.gold, speed: 1.6, spread: 0.3 });
      }),
      on(EV.COMBO, (e) => {
        const n = e.combo | 0;
        if (n >= 5 && n % 5 === 0) {
          const p = this._riderAt(0.05);
          if (p) this._emit('ring', p, 1, { color: C.gold, size: 0.8 });
          this.flash(C.gold, 0.18);
        }
      }),
      on(EV.COMBO_BREAK, () => this.vignette(C.red, 0.12)),
      on(EV.TIMER_WARN, (e) => this.vignette(C.red, e.left <= 5 ? 0.4 : 0.28)),
      on(EV.TRAIN_PASS, (e) => {
        const z = this.rider?.position?.z;
        if (z != null && Math.abs((e.railZ ?? z) - z) < 25) this.shake(0.35);
      }),
      on(EV.SHIFT_END, (e) => {
        if (e.success) {
          const p = this._riderAt(1.2);
          if (p) this._emit('confetti', p, 60, { speed: 1.3 });
        }
      }),
    ];
  }

  /** Late wiring for anything the constructor did not get (feature-detected by Game). */
  attach({ time, cameras } = {}) {
    if (time) this.time = time;
    if (cameras) {
      this.cameras = cameras;
      this.mode = cameras.mode || this.mode;
      this._watchQuality(cameras.quality);
    }
    return this;
  }

  // The particle budget follows the quality tier when it steps down (or up).
  _watchQuality(q) {
    if (!q?.onChange || q === this._quality) return;
    this._qOff?.();
    this._quality = q;
    const apply = () => {
      if (typeof q.particles === 'number') this.particles?.setQuality?.(q.particles);
    };
    this._qOff = q.onChange(apply);
    apply();
  }

  _paint() {
    const p = this.particles;
    if (!p?.setColors) return;
    for (const [type, keys] of Object.entries(TYPE_COLORS)) p.setColors(type, keys.map(pal));
  }

  _initState() {
    this.trauma = 0;
    this._t = 0;
    this._flash = 0;
    this._flashColor = C.white.clone();
    this._vig = 0;
    this._vigColor = C.red.clone();
    this._speedLines = 0;
    this._acc = { wind: 0, dust: 0, smoke: 0, aura: 0 };
    this._lastX = null;
    this._lastSpeed = 0;
    this._skid = 0;
    this._isoOpts = {};
    this._riderVel = new THREE.Vector3();
    this._auraOpts = { color: null, size: 1, vel: this._riderVel };
    this._dom = { flash: -1, vig: -1, speed: -1, flashCss: '', vigCss: '' };
    this.fovPunch = 0; // degrees added to the chase FOV (near miss squeeze)
    this.isoPunch = 0; // extra iso zoom (0..~0.1)
    this._fovPunchT = 0;
    this._isoPunchV = 0;
    this._crashAcc = { spark: 0, dust: 0, scrape: 0 };
  }

  // ---- public feel primitives ------------------------------------------

  /** Add camera trauma (0..1); the shake is trauma², so small knocks stay small. */
  shake(amount = 0.4) {
    if (this.reduceMotion) amount *= 0.25; // Settings > Reduce motion: knocks still register, barely
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** A few frames of slow motion on a big impact. Needs `time` (constructor or attach). */
  hitStop([scale, hold, ease] = STOP.hit) {
    const t = this.time;
    if (!t?.slowmo) return;
    // Never shorten a stronger stop already running.
    if (t.scale < scale && t._slow) return;
    t.slowmo(scale, hold, ease);
  }

  /** Full-screen flash of `color` (THREE.Color), strength 0..1. */
  flash(color, strength = 0.3) {
    if (strength >= this._flash * 0.8) this._flashColor.copy(color);
    this._flash = Math.min(0.85, Math.max(this._flash, strength));
  }

  /** Edge vignette of `color`, strength 0..1. */
  vignette(color, strength = 0.3) {
    if (strength >= this._vig * 0.8) this._vigColor.copy(color);
    this._vig = Math.min(0.9, Math.max(this._vig, strength));
  }

  // ---- event reactions ---------------------------------------------------

  _onDelivery(e) {
    const at = e.at;
    if (e.result === 'window') {
      if (at) {
        // Glass bursts out of the pane toward the street and rains down;
        // the hole itself is Breakables'.
        const out = -Math.sign(at.x) || 1;
        _v.copy(at);
        _v.y = Math.max(_v.y, 1.2);
        _dir.set(out * 0.75, 0.35, 0);
        this._emit('shard', _v, 30, { spread: 0.4, dir: _dir, cone: 0.7, speed: 0.9, floor: Math.max(0, at.y - 1.3) });
        this._emit('shard', _v, 10, { spread: 0.45, floor: Math.max(0, at.y - 1.3), speed: 0.5 });
        this._emit('glint', _v, 14, { spread: 0.5 });
        this._emit('flash', _v, 1, { color: C.white, size: 0.8 });
      }
      this.shake(0.4);
      this.flash(C.white, 0.28);
      this.vignette(C.red, 0.4);
      this.hitStop(STOP.tiny);
      this.isoPunch = Math.max(this.isoPunch, 0.04);
      return;
    }
    if (!at) return;
    const combo = Math.max(1, e.combo | 0);
    const heat = Math.min(combo, 8) / 8; // 0..1 escalation
    const bonus = e.result === 'bonus';
    const big = bonus || e.bullseye;
    // The landing has weight: a low puff of porch dust where it set down.
    const floor = Math.max(0, at.y - 0.1);
    _w.copy(at).setY(floor + 0.05);
    this._emit('dust', _w, bonus ? 4 : 9, { size: 0.55, speed: 1.3, spread: 0.12, floor });
    this._emit('ring', _w, 1, { color: C.white, size: 0.22, life: 0.45 });
    if (big) {
      // A clean, small flourish: one gold ring, a few sparkles, a soft flash.
      _v.copy(at);
      _v.y += 0.45;
      this._emit('ring', _w, 1, { color: C.gold, size: 0.45, life: 0.7 });
      this._emit('sparkle', _v, 10 + Math.round(heat * 6), { color: C.gold, spread: 0.25, speed: 0.9 });
      this._emit('flash', _v, 1, { size: 0.7 });
      this.flash(C.gold, 0.1);
      this.hitStop(STOP.tiny);
    }
    if (combo >= 3) this.flash(C.gold, 0.04 + heat * 0.08);
  }

  _onMiss(e) {
    if (!e.at) return;
    // It came down hard on the wrong spot: a thud of dust, a few crumbs.
    // (The order itself bounces on and stays where it ends up — Flight.)
    _v.copy(e.at);
    const floor = Math.max(0, _v.y - 0.15);
    _v.y = floor + 0.05;
    this._emit('dust', _v, 8, { size: 0.75, speed: 1.2, floor });
    _v.y += 0.12;
    const col = this._splat;
    this._emit('bits', _v, 6, { floor, speed: 0.7, color: col?.[0] });
    if (col?.[1]) this._emit('bits', _v, 3, { color: col[1], floor, speed: 0.7 });
  }

  // The wipe-out starts (Rider): a metal crunch where the bike met it.
  _onCrash(e) {
    if (features.crashJuice === false) return;
    const p = this._riderAt(0.5);
    if (!p) return;
    if (e.kind === 'rear' || e.kind === 'headon' || e.kind === 'side') {
      this._emit('spark', p, 14, { spread: 0.25 });
      this._emit('debris', p, 6, { spread: 0.2, floor: 0 });
    }
    this.isoPunch = Math.max(this.isoPunch, 0.05);
  }

  // The courier hits the road / the bike lands on its side.
  _onImpact(e) {
    if (!e.at) return;
    const k = e.strength ?? 0.6;
    _v.copy(e.at);
    if (e.part === 'body') {
      this._emit('dust', _v, 6 + 6 * k, { size: 0.9, speed: 1.6, spread: 0.3, floor: 0 });
      this._emit('debris', _v, 4, { color: C.asphalt, floor: 0, speed: 0.6 });
      this.shake(0.25 + 0.2 * k);
      this.isoPunch = Math.max(this.isoPunch, 0.03 + 0.03 * k);
    } else {
      this._emit('spark', _v, 12, { spread: 0.2, floor: 0 });
      this._emit('dust', _v, 6, { size: 0.8, floor: 0 });
      this.shake(0.18);
    }
  }

  _onHazard(e) {
    const style = HAZARD_STYLE[e.kind] || 'bot';
    let at = e.at || this._riderAt(0.4);
    // Burst at the point of contact, not at a vehicle's centre (which can be
    // metres away — between the rider and the chase camera for a car alongside).
    const rp = this.rider?.position;
    if (at && rp && e.at) {
      _hc.subVectors(e.at, rp).setY(0);
      const d = _hc.length();
      if (d > 0.7) at = _hc.multiplyScalar(0.7 / d).add(rp).setY(Math.max(0, e.at.y));
    }
    if (at) {
      _v.copy(at);
      _v.y = Math.max(_v.y, 0) + 0.8;
    }
    const o = e.outcome;
    if (o === 'bump') {
      if (at) this._emit('dust', _v, 10, { size: 0.9, floor: Math.max(0, at.y) });
      this.shake(0.22);
      return;
    }
    if (o === 'smash') {
      if (at) {
        this._emit('spark', _v, 18);
        this._emit('debris', _v, 12);
        this._emit('sparkle', _v, 12, { color: C.gold });
        _w.copy(_v).setY(Math.max(0, at.y) + 0.05);
        this._emit('ring', _w, 1, { color: C.gold, size: 0.7 });
      }
      this.shake(0.35);
      this.flash(C.gold, 0.2);
      this.hitStop(STOP.tiny);
      return;
    }
    if (o === 'blocked') {
      const p = this._riderAt(1.0) || (at && _v);
      if (p) {
        this._emit('pulse', p, 1, { color: C.cyan, size: 1.2 });
        this._emit('sparkle', p, 18, { color: C.cyan, speed: 2 });
        _w.copy(p).setY(0.05);
        this._emit('ring', _w, 1, { color: C.cyan, size: 0.6 });
      }
      this.shake(0.28);
      this.flash(C.cyan, 0.22);
      return;
    }
    // A real hit: damage / knockdown / fatal.
    const k = o === 'fatal' ? 1.6 : o === 'knockdown' ? 1.25 : 1;
    if (at) {
      const floor = Math.max(0, at.y);
      this._emit('flash', _v, 1, { color: style === 'zap' ? C.blue : C.white, size: 0.7 * k });
      if (style === 'vehicle') {
        this._emit('spark', _v, 16 * k, { spread: 0.35, floor });
        this._emit('debris', _v, 10 * k, { spread: 0.3, floor });
        this._emit('shard', _v, 10 * k, { floor });
      } else if (style === 'bot') {
        this._emit('spark', _v, 20 * k, { spread: 0.35, floor });
        this._emit('debris', _v, 8 * k, { floor });
      } else if (style === 'zap') {
        this._emit('spark', _v, 22 * k, { spread: 0.35, color: C.blue, floor });
        this._emit('glint', _v, 10, { color: C.blue });
      } else if (style === 'ground') {
        this._emit('debris', _v, 10 * k, { color: C.asphalt, floor });
      } else {
        this._emit('sparkle', _v, 10, { color: C.red });
      }
      this._emit('dust', _v, 10 * k, { size: 1.1, floor });
    }
    this.shake(o === 'fatal' ? 1 : o === 'knockdown' ? 0.75 : 0.5);
    this.vignette(C.red, o === 'damage' ? 0.42 : 0.62);
    this.flash(C.white, o === 'damage' ? 0.12 : 0.3);
    this.hitStop(o === 'fatal' ? STOP.fatal : o === 'knockdown' ? STOP.knock : STOP.hit);
  }

  _onNearMiss(e) {
    const r = this.rider?.position;
    if (!r) return;
    const side = e.at ? Math.sign(e.at.x - r.x) || 1 : 1;
    // Wind tearing past on the side it went by, from shoulder height to the road.
    for (let i = 0; i < 12; i++) {
      _v.set(r.x + side * (0.45 + (i % 4) * 0.18), 0.15 + (i % 6) * 0.32, r.z - 1 - i * 0.55);
      this._emit('streak', _v, 1, { dir: BACK, speed: 1.3, life: 1.3 });
    }
    _v.set(r.x + side * 0.6, 1.2, r.z);
    this._emit('glint', _v, 6, { color: C.cyan });
    this.flash(C.cyan, 0.08);
    this.hitStop(STOP.tiny);
    // A brief FOV squeeze (chase) / zoom pulse (iso).
    if (features.crashJuice !== false) {
      this.fovPunch = Math.min(this.fovPunch, -7);
      this.isoPunch = Math.max(this.isoPunch, 0.05);
    }
  }

  _onPickup(e) {
    const at = e.at || this._riderAt(0.8);
    if (!at) return;
    _v.copy(at);
    _v.y = Math.max(_v.y, 0.6);
    if (e.kind === 'crate') {
      this._emit('sparkle', _v, 14, { color: C.gold, spread: 0.3 });
      this._emit('pulse', _v, 1, { color: C.gold });
      return;
    }
    const col = POWERUP_COLOR[e.id] || C.white;
    this._emit('sparkle', _v, 22, { color: col, spread: 0.35, speed: 1.4 });
    this._emit('pulse', _v, 1, { color: col, size: 1.3 });
    _w.copy(_v).setY(Math.max(0, at.y - 0.4) + 0.05);
    if (e.id === 'star') {
      // Star power: a shockwave across the road.
      this._emit('ring', _w, 1, { color: C.gold, size: 1.3, life: 1.1 });
      this._emit('ring', _w, 1, { color: C.white, size: 0.8, life: 0.7 });
      this.shake(0.3);
      this.flash(C.gold, 0.35);
    } else {
      this._emit('ring', _w, 1, { color: col, size: 0.6 });
      this.flash(col, 0.14);
    }
  }

  // ---- helpers ------------------------------------------------------------

  _on() {
    return features.particles && this.particles;
  }

  // The iso camera sits far away: everything reads bigger there.
  _emit(type, at, count, opts) {
    if (!this._on() || !at) return;
    let o = opts || null;
    if (this.mode === 'iso') {
      o = this._isoOpts;
      for (const k in o) delete o[k];
      if (opts) Object.assign(o, opts);
      o.size = (opts?.size ?? 1) * ISO_SIZE;
    }
    this.particles.emit(type, at, Math.max(1, Math.round(count)), o);
  }

  _puff(at, type, n) {
    if (at) this._emit(type, at, n);
  }

  // The rider's position lifted by `dy` (shared scratch vector), or null.
  _riderAt(dy = 0) {
    const p = this.rider?.position;
    if (!p) return null;
    return _dir.set(p.x, p.y + dy, p.z);
  }

  // ---- per frame --------------------------------------------------------

  update(dt) {
    const real = this.time?.realDt ?? dt;
    this._t += real;
    if (this.cameras?.mode) this.mode = this.cameras.mode;
    this._continuous(dt);
    if (this._on()) this.particles.update(dt);

    // Shake: trauma decays in real time so a hit-stop does not freeze it.
    this.trauma = Math.max(0, this.trauma - real * 1.7);
    const s = this.trauma * this.trauma * (SHAKE_AMP[this.mode] ?? 0.4);
    if (s > 1e-4) {
      const t = this._t * 38;
      this.cameraOffset.set(
        s * (Math.sin(t * 1.0) * 0.6 + Math.sin(t * 2.3 + 1.7) * 0.4),
        s * 0.7 * (Math.sin(t * 1.3 + 0.5) * 0.6 + Math.sin(t * 2.9 + 2.1) * 0.4),
        s * 0.3 * Math.sin(t * 1.9 + 3.3)
      );
    } else this.cameraOffset.set(0, 0, 0);

    this.fovPunch *= Math.exp(-real * 5);
    if (this.fovPunch > -0.05) this.fovPunch = 0;
    this.isoPunch *= Math.exp(-real * 6);
    if (this.isoPunch < 1e-3) this.isoPunch = 0;
    this._flash *= Math.exp(-real * 7);
    this._vig *= Math.exp(-real * 2.2);
    this._drawOverlay();
  }

  // Effects that follow the rider's state between events.
  _continuous(dt) {
    const r = this.rider;
    const p = r?.position;
    if (!p || dt <= 0) {
      this._speedLines *= 0.9;
      return;
    }
    this._crashTrail(r, dt);
    const s = this.session;
    const boosting = !!s?.boosting && !r.down;
    const base = r.baseSpeed || 1;
    const speed = r.speed || 0;
    const acc = this._acc;
    const q = this.particles?.quality ?? 1;

    // Boost: wind streaks streaming past + dust kicked off the rear wheel.
    const target = boosting && !this.reduceMotion ? 1 : 0;
    this._speedLines += (target - this._speedLines) * (1 - Math.exp(-dt * (boosting ? 6 : 4)));
    if (boosting && this._on()) {
      acc.wind += dt * 46 * q;
      while (acc.wind >= 1) {
        acc.wind -= 1;
        const rng = this.particles.rng;
        const side = rng.random() < 0.5 ? -1 : 1;
        // Some at road level (the tarmac rushing by), the rest in the air.
        const low = rng.random() < 0.4;
        _v.set(
          p.x + side * (low ? 0.5 + rng.random() * 2.2 : 0.7 + rng.random() * 3.2),
          low ? 0.03 + rng.random() * 0.2 : 0.35 + rng.random() * 2.6,
          p.z - 2 - rng.random() * 14
        );
        this.particles.emit('streak', _v, 1, { dir: BACK, speed: 1 + speed / (base * 4) });
      }
      acc.dust += dt * 22;
      while (acc.dust >= 1) {
        acc.dust -= 1;
        _v.set(p.x, 0.12, p.z + 0.7);
        this._emit('trail', _v, 1, { dir: UP, speed: 0.6, floor: 0 });
      }
    }

    // Tyre smoke: hard braking, or carving hard across the road.
    const lateral = this._lastX == null ? 0 : Math.abs(p.x - this._lastX) / dt;
    this._lastX = p.x;
    // Braking drops the speed in one step: a skid burst, then a short trail.
    if (!r.down && this._lastSpeed - speed > base * 0.4) {
      this._skid = 0.4;
      _v.set(p.x, 0.1, p.z + 0.5);
      this._emit('smoke', _v, 8, { spread: 0.25, floor: 0 });
    }
    this._lastSpeed = speed;
    this._skid = Math.max(0, this._skid - dt);
    const skid = !r.down && (this._skid > 0 || lateral > 4.2);
    if (skid && this._on()) {
      acc.smoke += dt * 30;
      while (acc.smoke >= 1) {
        acc.smoke -= 1;
        _v.set(p.x, 0.1, p.z + 0.6);
        this._emit('smoke', _v, 1, { size: 0.7, floor: 0 });
      }
    }

    // Kerb scrape: pressed against the edge of the lane, grit and grass fly.
    if (r.scrape && !r.down && this._on()) {
      acc.scrape = (acc.scrape || 0) + dt * 34;
      while (acc.scrape >= 1) {
        acc.scrape -= 1;
        _v.set(p.x + r.scrape * 0.25, 0.06, p.z + 0.35);
        _dir.set(r.scrape * 0.5, 0.8, 0.6);
        this.particles.emit('grit', _v, 1, { dir: _dir, floor: 0 });
      }
      this.trauma = Math.min(0.2, this.trauma + dt * 0.6);
    }

    // Power-up auras.
    const pu = s?.powerups;
    if (pu && this._on()) {
      let col = null;
      let rate = 0;
      if (pu.star > 0) (col = C.gold), (rate = 30);
      else if (pu.shield > 0) (col = C.blue), (rate = 6);
      else if (pu.magnet > 0) (col = C.purple), (rate = 7);
      else if (pu.cash > 0) (col = C.green), (rate = 6);
      else if (pu.energy > 0) (col = C.cyan), (rate = 10);
      if (col) {
        acc.aura += dt * rate;
        while (acc.aura >= 1) {
          acc.aura -= 1;
          const rng = this.particles.rng;
          _v.set(p.x + (rng.random() - 0.5) * 1.3, 0.3 + rng.random() * 1.6, p.z - 0.5 + rng.random() * 0.8);
          // Carried along with the rider so they do not trail past the camera.
          this._riderVel.set(0, 0, -speed);
          this._auraOpts.color = col;
          this._emit('aura', _v, 1, this._auraOpts);
        }
      }
    }

    // Last seconds of the clock: a slow red heartbeat at the screen edge.
    if (s?.timeLimit != null && s.s) {
      const left = s.timeLimit - s.s.time;
      if (left > 0 && left <= 10) {
        const beat = 0.5 + 0.5 * Math.sin(this._t * (left <= 5 ? 9 : 6));
        this._vig = Math.max(this._vig, 0.12 + beat * 0.14);
        if (this._vig > 0.2) this._vigColor.copy(C.red);
      }
    }
  }

  // While the rider is down: sparks off the sliding bike, dust where the
  // courier rolls.
  _crashTrail(r, dt) {
    const c = r.crashFx;
    if (!r.down || !c?.active || !this._on()) return;
    const acc = this._crashAcc;
    if (c.bikeGround && c.bikeVel.lengthSq() > 0.4) {
      acc.spark += dt * 70;
      _dir.copy(c.bikeVel).normalize().multiplyScalar(-0.6).setY(0.5);
      while (acc.spark >= 1) {
        acc.spark -= 1;
        _v.copy(c.bike).setY(0.05);
        this._emit('spark', _v, 1, { dir: _dir, speed: 0.55, floor: 0 });
      }
      acc.dust += dt * 7;
    }
    if (c.bodyGround && c.bodyVel.lengthSq() > 0.3) acc.dust += dt * 14;
    while (acc.dust >= 1) {
      acc.dust -= 1;
      _v.copy(c.bodyGround ? c.body : c.bike).setY(0.08);
      this._emit('dust', _v, 1, { size: 0.6, speed: 0.6, floor: 0 });
    }
  }

  // ---- DOM overlay (flash, vignette, speed lines) ------------------------

  _buildOverlay() {
    const host = this.canvas?.parentElement;
    if (!host || typeof document === 'undefined') return;
    const el = document.createElement('div');
    el.className = 'fx-overlay';
    el.innerHTML = '<div class="fx-speed"></div><div class="fx-vignette"></div><div class="fx-flash"></div>';
    this.canvas.after(el);
    this.overlay = el;
    this.speedEl = el.children[0];
    this.vigEl = el.children[1];
    this.flashEl = el.children[2];
  }

  _drawOverlay() {
    if (!this.overlay) return;
    const d = this._dom;
    const flash = this._flash < 0.01 ? 0 : +this._flash.toFixed(3);
    if (flash !== d.flash) {
      d.flash = flash;
      this.flashEl.style.opacity = flash;
      const css = cssColor(this._flashColor);
      if (flash && css !== d.flashCss) this.flashEl.style.background = d.flashCss = css;
    }
    const vig = this._vig < 0.01 ? 0 : +this._vig.toFixed(3);
    if (vig !== d.vig) {
      d.vig = vig;
      this.vigEl.style.opacity = vig;
      const css = cssColor(this._vigColor);
      if (vig && css !== d.vigCss) {
        d.vigCss = css;
        this.vigEl.style.setProperty('--fx-vig', css);
      }
    }
    const speed = this.mode === 'chase' && this._speedLines > 0.02 ? +(this._speedLines * 0.6).toFixed(3) : 0;
    if (speed !== d.speed) {
      d.speed = speed;
      this.speedEl.style.opacity = speed;
    }
    // Speed lines shimmer: re-roll the angular offset every frame they show.
    if (speed) this.speedEl.style.setProperty('--fx-spin', `${(this._t * 997) % 9}deg`);
  }

  reset() {
    this.cameraOffset.set(0, 0, 0);
    this.particles?.reset();
    this.breakables?.reset();
    this._initState();
    this._drawOverlay();
  }

  dispose() {
    for (const off of this._offs) off();
    this._offs = [];
    this.particles?.dispose();
    this.breakables?.dispose();
    this.breakables = null;
    this._qOff?.();
    this._qOff = null;
    this.overlay?.remove();
    this.overlay = null;
    this.session = this.rider = this.level = null;
  }
}

function splatColors(item) {
  for (const [re, keys] of ITEM_SPLAT) if (re.test(item || '')) return keys.map(pal);
  return null;
}

// THREE.Color (linear) -> css rgb() in sRGB.
const _css = new THREE.Color();
function cssColor(c) {
  _css.copy(c);
  return `#${_css.getHexString()}`;
}
