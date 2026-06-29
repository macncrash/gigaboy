import * as THREE from 'three';
import { getVehicle } from '../data/vehicles.js';
import { upgradeBonuses } from '../data/upgrades.js';
import { POWERUPS } from '../data/powerups.js';
import { Input } from './Input.js';
import { World } from './World.js';

// Per-hazard consequences. `fatal` ends the shift instantly (you don't survive
// a Cybertruck). Others cost rating stars + a cash repair/penalty bill.
const HAZARD_DAMAGE = {
  cybertruck: { fatal: true, cost: 50, label: 'TOTALED BY CYBERTRUCK' },
  train: { fatal: true, cost: 0, label: 'FLATTENED BY A TRAIN 🚆' },
  // Big solid vehicles knock you off the bike (timed stun) instead of letting
  // you drive through them.
  amazon: { knockdown: true, stars: 1.0, cost: 20, label: 'WIPED OUT — AMAZON VAN' },
  minivan: { knockdown: true, stars: 1.0, cost: 25, label: 'WIPED OUT — MINIVAN' },
  prius: { stars: 1.0, cost: 18 },
  sedan: { stars: 1.0, cost: 22, label: 'SWERVING CAR' },
  servebot: { stars: 0.75, cost: 14, label: 'SERVE BOT' },
  ring: { stars: 1.0, cost: 15 },
  drone: { stars: 0.75, cost: 12 },
  package: { stars: 0.5, cost: 8 },
  roomba: { stars: 0.5, cost: 6 },
  pothole: { stars: 0.25, cost: 4, label: 'POTHOLE' },
};
const KNOCKDOWN_TIME = 1.6; // seconds stunned after a wipeout
const MISS_PENALTY = 5; // cash docked for letting an order slip past

// Core game: owns the three.js renderer/scene, the player, the projectiles,
// and the fixed-target shift loop. UI (HUD/screens) talks to it through the
// callbacks passed into start().
export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    // Dusk-gradient sky so the neon palette pops and the distance reads as a
    // sunset rather than a flat wall. Fog blends the horizon into the haze.
    this.scene.background = makeSkyGradient();
    this.scene.fog = new THREE.Fog(0x3a2c52, 30, 70);

    // Isometric-style camera: orthographic, looking down the street at an angle.
    this.camera = new THREE.OrthographicCamera();
    this.camera.position.set(16, 20, 16);
    this.camera.lookAt(0, 0, 0);

    this.clock = new THREE.Clock();
    this.world = new World(this.scene);
    this.input = new Input(canvas);

    this.running = false;
    this.audio = null; // set by main.js; SFX/music are optional
    this._onResize = this._resize.bind(this);
    window.addEventListener('resize', this._onResize);
    this._resize();
  }

  _resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    // Frustum sized so ~22 world units fit vertically regardless of aspect.
    const viewSize = 22;
    const aspect = w / h;
    this.camera.left = (-viewSize * aspect) / 2;
    this.camera.right = (viewSize * aspect) / 2;
    this.camera.top = viewSize / 2;
    this.camera.bottom = -viewSize / 2;
    this.camera.near = -50;
    this.camera.far = 100;
    this.camera.updateProjectionMatrix();
  }

  // callbacks: { onHud, onEvent, onComplete }
  start(vehicleId, shift, upgrades, callbacks) {
    const base = getVehicle(vehicleId);
    const bonus = upgradeBonuses(upgrades);
    // Fold owned upgrades into an effective vehicle the World reads (ammo +
    // bags, throw range + arm). Battery scales boost drain in the loop below.
    this.vehicle = {
      ...base,
      ammo: base.ammo + bonus.ammoBonus,
      catchBonus: bonus.catchBonus,
    };
    this.boostDrain = 0.5 * bonus.drainMult;
    this.shift = shift; // { target, timeLimit, ... }
    this.cb = callbacks;
    this.timeLimit = shift.timeLimit ?? null;

    this.session = {
      ammo: this.vehicle.ammo,
      maxAmmo: this.vehicle.ammo,
      stamina: 1,
      score: 0,
      stars: 5,
      delivered: 0,
      perfect: 0,
      missed: 0,
      basePay: 0,
      tips: 0,
      penalties: 0,
      time: 0,
      combo: 0, // consecutive flawless deliveries
      bestCombo: 0,
      powerups: {}, // id -> seconds remaining
    };

    this.world.build(
      this.vehicle,
      shift.speedScale ?? 1,
      shift.deliverSide ?? null,
      shift.hazards ?? null,
      shift.invertSteer ?? false,
      shift.trains ?? false
    );
    this.input.enable();
    this.input.onThrow = (vec) => this._throw(vec);

    this.running = true;
    this.paused = false;
    this.knockdownTimer = 0;
    this.clock.start();
    this._lastHud = 0;
    this._loop();
    this._pushHud();
  }

  stop() {
    this.running = false;
    this.paused = false;
    this.input.disable();
  }

  pause() {
    if (this.running) this.paused = true;
  }
  resume() {
    if (this.running && this.paused) {
      this.paused = false;
      this.clock.getDelta(); // discard the paused interval so dt doesn't spike
    }
  }
  togglePause() {
    if (this.paused) this.resume();
    else this.pause();
    return this.paused;
  }

  dispose() {
    this.stop();
    window.removeEventListener('resize', this._onResize);
    this.input.dispose();
  }

  _throw(dir) {
    if (!this.running || this.paused || this.session.ammo <= 0) return;
    this.session.ammo--;
    // dir === null -> keyboard/tap directional throw; otherwise a swipe vector.
    if (dir) this.world.throwDelivery(dir, this.vehicle.power);
    else this.world.throwAuto(Math.sign(this.input.steerAxis()));
    this.audio?.throw();
    this._pushHud();
  }

  _registerHit(result, at) {
    const s = this.session;
    const atScreen = at ? this.worldToScreen(at) : null;
    if (result === 'perfect' || result === 'bonus') {
      s.delivered++;
      s.perfect++;
      s.combo++;
      s.bestCombo = Math.max(s.bestCombo, s.combo);
      const bonus = result === 'bonus';
      const cashMult = s.powerups.cash > 0 ? 2 : 1; // Double Tips power-up
      // Combo bonus: +15% per consecutive flawless delivery, capped at 2.5x.
      const comboMult = Math.min(1 + (s.combo - 1) * 0.15, 2.5);
      const tip = (bonus ? 12 : 5) * cashMult * comboMult;
      const base = 3 * cashMult;
      s.tips += tip;
      s.basePay += base;
      s.score += base + tip;
      this.audio?.deliver(bonus);
      const total = (base + tip).toFixed(2);
      const tag =
        s.combo >= 2 ? ` 🔥x${s.combo}` : cashMult > 1 ? ' x2' : '';
      this.cb.onEvent?.({
        type: 'tip',
        text: bonus ? `MAILBOX! +$${total}${tag}` : `+$${total} TIP!${tag}`,
        atScreen,
      });
    } else if (result === 'window') {
      s.combo = 0; // broke the streak
      s.penalties += 15;
      s.score = Math.max(0, s.score - 15);
      this._loseStar(1);
      this.audio?.crash();
      this.cb.onEvent?.({ type: 'penalty', text: '-$15 PROPERTY DAMAGE', shake: true });
    }
    this._pushHud();
  }

  _registerHazard(kind, label) {
    // Speed bump: a harmless jolt — just a thud and a little shake, no penalty.
    if (kind === 'bump') {
      this.audio?.thud();
      this.cb.onEvent?.({ type: 'tip', text: 'BUMP!', world: true });
      return;
    }
    // Shield: absorb this hit (even a fatal one) and pop.
    if (this.session.powerups.shield > 0) {
      delete this.session.powerups.shield;
      this.audio?.restock();
      this.cb.onEvent?.({ type: 'tip', text: '🛡️ BLOCKED!', shake: true });
      this._pushHud();
      return;
    }
    const d = HAZARD_DAMAGE[kind] || { stars: 0.5, cost: 6 };
    const s = this.session;
    s.combo = 0; // taking a hit breaks the flawless streak
    s.penalties += d.cost;
    s.score = Math.max(0, s.score - d.cost);
    s.stamina = Math.max(0, s.stamina - 0.3); // taking damage saps your energy
    this.audio?.hit();
    if (d.fatal) {
      s.stars = 0;
      this.audio?.crash();
      this.cb.onEvent?.({ type: 'penalty', text: `${d.label} -$${d.cost}`, shake: true });
      this._pushHud();
      this._end(false);
      return;
    }
    if (d.knockdown) {
      this._knockdown(d);
      return;
    }
    this.cb.onEvent?.({ type: 'penalty', text: `${d.label || label || 'HIT'} -$${d.cost}`, shake: true });
    this._loseStar(d.stars);
    this._pushHud();
  }

  // Knocked off the bike: lose a star + cash, energy wiped, then a brief stun
  // before remounting. A fatal star loss ends the shift instead.
  _knockdown(d) {
    const s = this.session;
    s.stamina = 0;
    this.audio?.crash();
    this.cb.onEvent?.({ type: 'penalty', text: `${d.label} -$${d.cost}`, shake: true });
    this._loseStar(d.stars);
    if (!this.running) return; // that star loss deactivated us
    this.knockdownTimer = KNOCKDOWN_TIME;
    this.cb.onHud?.({ ...this._hudState(), knockedDown: true });
  }

  _registerMiss() {
    const s = this.session;
    s.combo = 0; // a slipped order breaks the streak
    s.missed++;
    s.penalties += MISS_PENALTY;
    s.score = Math.max(0, s.score - MISS_PENALTY);
    this.cb.onEvent?.({ type: 'penalty', text: `MISSED ORDER -$${MISS_PENALTY}` });
    this._pushHud();
  }

  _activatePowerup(id) {
    const def = POWERUPS[id];
    if (!def) return;
    this.session.powerups[id] = def.duration; // refresh/extend on re-grab
    if (id === 'energy') this.session.stamina = 1;
    this.audio?.restock();
    this.cb.onEvent?.({ type: 'tip', text: `${def.icon} ${def.name.toUpperCase()}!`, world: true });
    this._pushHud();
  }

  _loseStar(amount) {
    this.session.stars = Math.max(0, this.session.stars - amount);
    if (this.session.stars <= 0) this._end(false);
  }

  _end(success) {
    if (!this.running) return;
    this.stop();
    const s = this.session;
    const net = s.basePay + s.tips - s.penalties;
    this.cb.onComplete?.({ success, ...s, net });
  }

  _loop = () => {
    if (!this.running) return;
    requestAnimationFrame(this._loop);
    // While paused, hold the frame (no sim, no clock advance) but keep drawing.
    if (this.paused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const dt = Math.min(this.clock.getDelta(), 0.05);

    // Knocked off the bike: freeze the sim, tip the rider over, then remount.
    if (this.knockdownTimer > 0) {
      this.knockdownTimer -= dt;
      const w = this.world;
      const downed = this.knockdownTimer > 0;
      w.player.rotation.z = THREE.MathUtils.lerp(w.player.rotation.z, downed ? 1.2 : 0, 0.18);
      if (!downed) {
        w.player.rotation.z = 0;
        this._pushHud();
      }
      const p = w.player.position;
      this.camera.position.set(16, 20, p.z + 16);
      this.camera.lookAt(0, 0, p.z);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // Tick down active power-ups; announce when one wears off.
    const pu = this.session.powerups;
    for (const id in pu) {
      pu[id] -= dt;
      if (pu[id] <= 0) {
        delete pu[id];
        this.cb.onEvent?.({ type: 'tip', text: `${POWERUPS[id].name} over` });
      }
    }
    const energyActive = pu.energy > 0;

    const steer = this.input.steerAxis(); // -1..1
    const boosting = this.input.boost && (this.session.stamina > 0.02 || energyActive);

    // Energy meter: spent fast on boost, recharges slowly, also drained by
    // taking damage (see _registerHazard) — so you only get so many boosts.
    this.session.stamina = boosting
      ? Math.max(0, this.session.stamina - dt * this.boostDrain)
      : Math.min(1, this.session.stamina + dt * 0.16);
    // Energy Drink: unlimited boost — keep the meter pinned full while active.
    if (energyActive) this.session.stamina = 1;

    const events = this.world.update(dt, {
      vehicle: this.vehicle,
      steer,
      boost: boosting,
      brake: this.input.brake,
      shield: pu.shield > 0,
      magnet: pu.magnet > 0,
    });

    for (const ev of events) {
      if (ev.type === 'delivery') this._registerHit(ev.result, ev.at);
      else if (ev.type === 'hazard') {
        // Star Power: plow straight through hazards for a small bonus.
        if (this.session.powerups.star > 0) {
          this.session.score += 3;
          this.audio?.deliver(false);
          this.cb.onEvent?.({ type: 'tip', text: 'SMASH! ⭐' });
        } else {
          this._registerHazard(ev.kind, ev.label);
        }
      } else if (ev.type === 'powerup') this._activatePowerup(ev.id);
      else if (ev.type === 'trainwarn') {
        this.audio?.trainHorn();
        this.cb.onEvent?.({ type: 'penalty', text: '🚆 TRAIN! BRAKE (↓)' });
      } else if (ev.type === 'missed') this._registerMiss();
      else if (ev.type === 'reload') {
        this.session.ammo = this.session.maxAmmo;
        this.audio?.restock();
        this.cb.onEvent?.({ type: 'tip', text: 'RESTOCKED 🍔', world: true });
        this._pushHud();
      }
    }

    // Camera follows the player DOWN the street (z) but not laterally (x).
    // Panning with the rider's steering made world-fixed objects — including a
    // delivery already in mid-air — appear to slide sideways, which read as the
    // throw curving. Locking x keeps thrown items steady (and is more
    // Paperboy-like: the rider moves within a fixed-width view).
    const p = this.world.player.position;
    const camX = 0;
    this.camera.position.set(camX + 16, 20, p.z + 16);
    this.camera.lookAt(camX, 0, p.z);

    // Win condition: hit the delivery target for the shift.
    if (this.session.delivered >= this.shift.target) return this._end(true);

    // Time limit: run out before the target and the shift fails.
    if (this.timeLimit != null) {
      this.session.time += dt;
      if (this.session.time >= this.timeLimit) return this._end(false);
    }

    this.renderer.render(this.scene, this.camera);

    // Throttle HUD pushes for stamina to ~15fps to avoid DOM thrash.
    this._lastHud += dt;
    if (this._lastHud > 0.066) {
      this._lastHud = 0;
      this.cb.onHud?.(this._hudState());
    }
  };

  _hudState() {
    const s = this.session;
    return {
      ammo: s.ammo,
      stamina: s.stamina,
      score: s.score,
      stars: s.stars,
      delivered: s.delivered,
      target: this.shift.target,
      penalties: s.penalties,
      combo: s.combo,
      timeLeft: this.timeLimit != null ? Math.max(0, this.timeLimit - s.time) : null,
      powerups: Object.entries(s.powerups).map(([id, remaining]) => ({
        id,
        name: POWERUPS[id].name,
        icon: POWERUPS[id].icon,
        remaining,
        duration: POWERUPS[id].duration,
      })),
    };
  }

  _pushHud() {
    this.cb.onHud?.(this._hudState());
  }

  // Project a world position to screen pixels (for floating combat text).
  worldToScreen(vec3) {
    const v = vec3.clone().project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  get porchScreenPos() {
    const t = this.world.lastTargetPorch;
    return t ? this.worldToScreen(t) : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  }
}

// Vertical dusk gradient used as the scene background: deep indigo overhead
// fading to a warm sunset glow at the horizon.
function makeSkyGradient() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#0a0e24'); // zenith
  g.addColorStop(0.55, '#3a2c52'); // mid sky
  g.addColorStop(0.8, '#a8557a'); // dusk band
  g.addColorStop(1.0, '#ff9a5a'); // horizon glow
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
