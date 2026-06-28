import * as THREE from 'three';
import { getVehicle } from '../data/vehicles.js';
import { upgradeBonuses } from '../data/upgrades.js';
import { Input } from './Input.js';
import { World } from './World.js';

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
      rangeBonus: bonus.rangeBonus,
    };
    this.boostDrain = 0.5 * bonus.drainMult;
    this.shift = shift; // { target, label }
    this.cb = callbacks;

    this.session = {
      ammo: this.vehicle.ammo,
      maxAmmo: this.vehicle.ammo,
      stamina: 1,
      score: 0,
      stars: 5,
      delivered: 0,
      perfect: 0,
      basePay: 0,
      tips: 0,
      penalties: 0,
    };

    this.world.build(this.vehicle, shift.speedScale ?? 1, shift.deliverSide ?? null, shift.hazards ?? null);
    this.input.enable();
    this.input.onThrow = (vec) => this._throw(vec);

    this.running = true;
    this.clock.start();
    this._lastHud = 0;
    this._loop();
    this._pushHud();
  }

  stop() {
    this.running = false;
    this.input.disable();
  }

  dispose() {
    this.stop();
    window.removeEventListener('resize', this._onResize);
    this.input.dispose();
  }

  _throw(dir) {
    if (!this.running || this.session.ammo <= 0) return;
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
      const bonus = result === 'bonus';
      const tip = bonus ? 12 : 5; // mailbox bullseye pays extra
      s.tips += tip;
      s.basePay += 3;
      s.score += 3 + tip;
      this.audio?.deliver(bonus);
      this.cb.onEvent?.({
        type: 'tip',
        text: bonus ? `MAILBOX! +$${(3 + tip).toFixed(2)}` : `+$${(3 + tip).toFixed(2)} TIP!`,
        atScreen,
      });
    } else if (result === 'window') {
      s.penalties += 15;
      s.score = Math.max(0, s.score - 15);
      this._loseStar(1);
      this.audio?.crash();
      this.cb.onEvent?.({ type: 'penalty', text: '-$15 PROPERTY DAMAGE', shake: true });
    }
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
    const dt = Math.min(this.clock.getDelta(), 0.05);

    const steer = this.input.steerAxis(); // -1..1
    const boosting = this.input.boost && this.session.stamina > 0.02;

    // Stamina drains while boosting, recharges otherwise.
    this.session.stamina = boosting
      ? Math.max(0, this.session.stamina - dt * this.boostDrain)
      : Math.min(1, this.session.stamina + dt * 0.25);

    const events = this.world.update(dt, {
      vehicle: this.vehicle,
      steer,
      boost: boosting,
    });

    for (const ev of events) {
      if (ev.type === 'delivery') this._registerHit(ev.result, ev.at);
      else if (ev.type === 'hazard') {
        this._loseStar(0.5);
        this.audio?.hit();
        this.cb.onEvent?.({ type: 'penalty', text: ev.label ?? 'HIT!', shake: true });
        this._pushHud();
      } else if (ev.type === 'reload') {
        this.session.ammo = this.session.maxAmmo;
        this.audio?.restock();
        this.cb.onEvent?.({ type: 'tip', text: 'RESTOCKED 🍔', world: true });
        this._pushHud();
      }
    }

    // Camera follows the player down the street.
    const p = this.world.player.position;
    this.camera.position.set(p.x + 16, 20, p.z + 16);
    this.camera.lookAt(p.x, 0, p.z);

    // Win condition: hit the delivery target for the shift.
    if (this.session.delivered >= this.shift.target) this._end(true);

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
