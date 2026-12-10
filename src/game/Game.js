// Game: the composition root and frame loop. It wires the systems together and
// runs them in a fixed order each frame; the rules live in gameplay/, the
// world in world/, presentation in render/ fx/ audio/ ui/.
import * as THREE from 'three';
import { getVehicle } from '../data/vehicles.js';
import { upgradeBonuses } from '../data/upgrades.js';
import { EventBus } from '../core/EventBus.js';
import { EV } from '../core/events.js';
import { Time } from '../core/Time.js';
import { Quality } from '../core/Quality.js';
import { Particles } from '../engine/Particles.js';
import { Renderer } from '../render/Renderer.js';
import { Atmosphere } from '../render/Atmosphere.js';
import { CameraDirector } from '../render/camera/CameraDirector.js';
import { Street } from '../world/Street.js';
import { Rider } from '../world/Rider.js';
import { Session } from '../gameplay/Session.js';
import { Throws } from '../gameplay/Throws.js';
import { Hazards } from '../gameplay/Hazards.js';
import { Pickups } from '../gameplay/Pickups.js';
import { Trains } from '../gameplay/Trains.js';
import { FxDirector } from '../fx/FxDirector.js';
import { Input } from './Input.js';
import { Ambient } from '../world/ambient/Ambient.js'; // B2

const HUD_INTERVAL = 0.066; // throttle per-frame HUD pushes to ~15 fps

export class Game {
  constructor(canvas, { assets }) {
    this.canvas = canvas;
    this.assets = assets;
    this.bus = new EventBus();
    this.time = new Time();
    this.quality = new Quality('high');
    this.renderer = new Renderer(canvas, this.quality);
    this.scene = new THREE.Scene();
    this.root = new THREE.Group(); // everything per-shift lives under here
    this.scene.add(this.root);
    this.atmosphere = new Atmosphere(this.scene, this.quality, this.renderer);
    this.atmosphere.apply('golden_morning');
    this.cameras = new CameraDirector(this.renderer, { bus: this.bus });
    this.input = new Input(canvas, { bus: this.bus });
    this.clock = new THREE.Clock();

    const { scene, root, bus, time } = this;
    this.session = new Session(bus);
    this.rider = new Rider(root, assets);
    this.street = new Street(root, assets);
    this.street.scenery.setQuality?.(this.quality); // production builds have no window.__game for Scenery to read
    this.ctx = { root, assets, bus, time, rider: this.rider, street: this.street, level: null, world: this };
    const deps = { scene, root, assets, bus, session: this.session, rider: this.rider, street: this.street };
    this.throws = new Throws(deps);
    this.cameras.watch({ street: this.street, throws: this.throws }); // keeps porches and the aim marker clear of occluders
    this.hazards = new Hazards(this.ctx, this.session);
    this.pickups = new Pickups(deps, this.session);
    this.trains = new Trains(deps, this.session);
    this.fx = new FxDirector(bus, { canvas, particles: new Particles(root, { quality: this.quality.particles }), time: this.time, cameras: this.cameras });
    this.ambient = new Ambient(this); // B2: the living neighbourhood (builds itself on shift:start)

    this.street.onMissed = (lot) => this.session.orderMissed(lot);
    bus.on(EV.THROW, (e) => this.rider.playThrow(e.side));
    bus.on(EV.SHIFT_END, (e) => this._onShiftEnd(e));
    bus.onAny(() => (this._hudDirty = true));

    this.running = false;
    this.paused = false;
    this.hold = false; // an external driver (the harness) owns the clock
    this.attract = null; // B5: title-screen scene (game/Attract.js), set by ui/flow; stopped before every shift
    this._reduceMotion = false;
    this.cb = {};
    this._raf = 0;
    this._onResize = this._resize.bind(this);
    window.addEventListener('resize', this._onResize);
    this._resize();
  }

  /** The active THREE camera. */
  get camera() {
    return this.cameras.camera;
  }

  _resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.resize(w, h);
    this.cameras.resize(w, h);
  }

  // callbacks: { onHud(state), onComplete(result) }
  /** Settings > Reduce motion: less camera shake, no speed streaks. */
  get reduceMotion() {
    return this._reduceMotion;
  }

  set reduceMotion(on) {
    this._reduceMotion = !!on;
    if (this.fx) this.fx.reduceMotion = !!on;
  }

  start(vehicleId, shift, upgrades, callbacks = {}) {
    const base = getVehicle(vehicleId);
    const bonus = upgradeBonuses(upgrades);
    // Fold owned upgrades into an effective vehicle (ammo + bags, catch radius
    // + arm). Battery scales boost drain.
    this.vehicle = { ...base, ammo: base.ammo + bonus.ammoBonus, catchBonus: bonus.catchBonus };
    this.shift = shift;
    this.level = shift;
    this.ctx.level = shift;
    this.cb = callbacks;

    this.attract?.stop(); // B5: the menu's attract scene never runs alongside a shift
    this.reset();
    this.atmosphere.apply(shift.preset);
    this.session.begin({ vehicle: this.vehicle, shift, boostDrain: 0.5 * bonus.drainMult, rider: this.rider, street: this.street });
    this.street.build(shift);
    this.rider.build(this.vehicle, shift.speedScale ?? 1);
    this.rider.setHeadlight(this.atmosphere.emit > 0.5);
    this.throws.begin(this.vehicle, { deliverSide: shift.deliverSide ?? null, invertSteer: shift.invertSteer });
    this.hazards.begin(shift.hazards ?? null);
    this.pickups.begin();
    this.trains.begin(shift.trains);
    this.cameras.reset(this.rider);
    this.atmosphere.update(0, this.rider.position, this.camera);

    this.input.enable();
    this.input.onThrow = () => this._throw();
    this.running = true;
    this.paused = false;
    this.bus.emit(EV.SHIFT_START, { level: shift, vehicle: this.vehicle });
    this.clock.start();
    this._lastHud = 0;
    cancelAnimationFrame(this._raf);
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

  // Return every system to a clean state, disposing per-shift resources.
  reset() {
    this.throws.reset();
    this.hazards.reset();
    this.pickups.reset();
    this.trains.reset();
    this.street.reset();
    this.rider.reset();
    this.fx.reset();
    this.ambient.reset(); // B2
    this.time.reset();
    this.session.reset();
  }

  dispose() {
    this.attract?.dispose(); // B5
    this.stop();
    cancelAnimationFrame(this._raf);
    window.removeEventListener('resize', this._onResize);
    this.input.dispose();
    for (const s of [this.throws, this.hazards, this.pickups, this.trains, this.street, this.rider, this.fx, this.session, this.ambient])
      s.dispose();
    this.atmosphere.dispose();
    this.cameras.dispose();
    this.bus.clear();
    this.renderer.dispose();
  }

  _throw() {
    if (!this.running || this.paused) return;
    this.throws.tryThrow(Math.sign(this.input.steerAxis()));
    this._flushHud();
  }

  _onShiftEnd(e) {
    if (!this.running) return;
    this.stop();
    this.cb.onComplete?.(e.result);
  }

  _loop = () => {
    if (!this.running) return;
    this._raf = requestAnimationFrame(this._loop);
    const raw = this.clock.getDelta();
    if (this.hold) return this.render();
    this.frame(raw);
  };

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  // One frame of simulation + presentation. `raw` is the unclamped delta.
  frame(raw, { render = true } = {}) {
    const dt = this.time.tick(raw);
    // While paused, hold the frame (no sim) but keep drawing.
    if (this.paused) {
      if (render) this.render();
      return;
    }
    const { rider, session } = this;

    // Knocked off the bike: freeze the sim, tip the rider over, then remount.
    if (rider.down) {
      if (rider.tickDown(dt)) this.bus.emit(EV.RIDER_REMOUNT, {});
      this.throws.present?.(dt); // orders already in the air keep flying and land
      this._present(dt);
      if (render) this.render();
      this._flushHud();
      return;
    }

    session.tickPowerups(dt);
    const steer = this.input.steerAxis(); // -1..1 (also refreshes boost/brake)
    const boost = session.tickStamina(dt, this.input.boost);
    this._simulate(dt, steer, boost, this.input.brake);
    this._present(dt);

    if (session.checkTarget()) return;
    if (session.tickTime(dt)) return;

    if (render) this.render();
    this._lastHud += dt;
    if (this._lastHud > HUD_INTERVAL) {
      this._lastHud = 0;
      this._hudDirty = true;
    }
    this._flushHud();
  }

  // The world step, in the order the systems depend on each other.
  _simulate(dt, rawSteer, boost, brake) {
    const pu = this.session.powerups;
    // Mirrored-controls levels flip steering for everything downstream
    // (movement, handlebars, throw side, aim marker).
    const steer = this.level.invertSteer ? -rawSteer : rawSteer;
    const slowFactor = this.hazards.slowFactor(this.rider.position); // Karen zones
    this.rider.update(dt, { steer, boost, brake, slowFactor, shield: pu.shield > 0 });
    this.street.update(this.rider.position.z, dt);
    this.throws.update(dt, steer);
    this.hazards.update(dt);
    this.pickups.update(dt, { magnet: pu.magnet > 0 });
    this.trains.update(dt);
  }

  _present(dt) {
    this.cameras.update(this.time.realDt, this.rider, this.fx);
    this.atmosphere.update(dt, this.rider.position, this.camera);
    const flash = this.atmosphere.rain?.flash ?? 0;
    if (flash > 0.05 && !this._flashing) this.bus.emit(EV.LIGHTNING, { power: flash });
    this._flashing = flash > 0.02;
    this.fx.update(dt);
    this.ambient.update(dt); // B2
  }

  _hudState() {
    return this.session.hudState();
  }

  _pushHud() {
    this._hudDirty = false;
    this.cb.onHud?.(this._hudState());
  }

  _flushHud() {
    if (this._hudDirty) this._pushHud();
  }

  /** Project a world position to screen pixels (null if behind the camera). */
  worldToScreen(vec3) {
    return this.cameras.worldToScreen(vec3);
  }

  /** Screen position of the aim marker (for "world" floating text). */
  get porchScreenPos() {
    const t = this.throws.lastTargetPorch;
    return (t && this.worldToScreen(t)) || { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  }
}
