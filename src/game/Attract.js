// Attract scene: the live street behind the title screen and the menus.
//
// It borrows the Game's own systems while no shift is running — the street
// (built for the level the player is about to ride), the atmosphere (that
// level's mood), the renderer and the rider (the player's courier, cruising
// slowly) — adds a little oncoming traffic, and films it with its own slow
// camera, cutting between a handful of shots. It also draws the loadout's
// "showroom" (each courier on their bike, turning slowly) into card-sized
// cards (rendered with the same WebGL context, copied into 2D canvases).
//
//   const attract = new Attract(game)
//   attract.start(level, vehicleId)   build (or rebuild) and run; no-op during a shift
//   attract.setVehicle(id)            swap the courier
//   attract.frame(fx, fy)             lens shift: put the subject fx·W right / fy·H down of centre
//   attract.showroom([{ el: canvas, vehicleId }] | null)   live turntables drawn into those 2D canvases
//   attract.reduceMotion = true       one steady shot, no cuts, no turntable spin
//   attract.onCut = () => {}          called on every camera cut (the UI dips to paper)
//   attract.stop()                    stop and release everything it built (idempotent)
//
// Lifecycle: Game.start() calls stop() before it builds a shift, so the scene
// costs nothing in play; stop() resets the street and rider it built and
// disposes its cars and showroom, so the smoke leak gate stays flat.
import * as THREE from 'three';
import { getVehicle } from '../data/vehicles.js';
import { Rider } from '../world/Rider.js';
import { removeAndDispose } from '../engine/dispose.js';
import { features } from './features.js';

const RIDE_SPEED = 0.55; // speedScale for the cruising courier (L1 rides at 0.5)
const START_AT = 55; // m: start a little way down the street so houses stand behind the rider
const KEEP_BEHIND = 45; // m: stream/cull as if the rider were this far back (keeps houses behind for back-looking shots)
const RESTART_AFTER = 1400; // m: rebuild the street before numbers get large
const LANE_X = 1.5;
const CAR_LANE = -2.0;
const CAR_NAMES = ['veh_sedan', 'veh_minivan', 'veh_prius', 'veh_van_parcel', 'veh_hatch', 'veh_pickup_old'];
const SHOW_BG = 0xf0e4c8; // palette siding.cream: the paper behind the showroom bikes

const _look = new THREE.Vector3();
const _col = new THREE.Color();

// Camera shots: (rider position p, shot time t, 0..1 k, shot state s) -> writes pos/look.
const SHOTS = [
  {
    name: 'follow',
    dur: 9,
    pose(p, t, k, s, pos, look) {
      pos.set(p.x - 1.5 + 2.2 * k, 2.3 - 0.3 * k, p.z + 6.8 - 1.2 * k);
      look.set(p.x - 0.3, 1.2, p.z - 13);
    },
  },
  {
    name: 'porch',
    dur: 7,
    begin(p, s) {
      s.z0 = p.z - 34;
    },
    pose(p, t, k, s, pos, look) {
      pos.set(5.3, 1.25 + 0.35 * k, s.z0 + 3 * k);
      look.set(p.x, 1.05, p.z - 1.5);
    },
  },
  {
    name: 'lead',
    dur: 8,
    pose(p, t, k, s, pos, look) {
      pos.set(p.x - 1.5 + 0.8 * k, 1.45, p.z - 6.4 - 0.8 * k);
      look.set(p.x + 0.3, 1.15, p.z + 3);
    },
  },
  {
    name: 'crane',
    dur: 8,
    pose(p, t, k, s, pos, look) {
      pos.set(-2.8 + 1.6 * k, 8.5 - 2.5 * k, p.z + 11 - 2 * k);
      look.set(1.2, 0.4, p.z - 24);
    },
  },
];

export class Attract {
  constructor(game) {
    this.game = game;
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 220);
    this.running = false;
    this.level = null;
    this.vehicleId = null;
    this.reduceMotion = false;
    this.onCut = null;
    this._fx = 0;
    this._fy = 0;
    this._raf = 0;
    this._last = 0;
    this._t = 0;
    this._shot = 0;
    this._shotT = 0;
    this._shotState = {};
    this._cars = [];
    this._show = null;
    this._savedMissed = undefined;
    this._pos = new THREE.Vector3();
    this._look = new THREE.Vector3();
    this._onResize = () => this._resize();
    window.addEventListener('resize', this._onResize);
    this._resize();
  }

  get enabled() {
    return features.gazette !== false;
  }

  /** Build the street for `level` with `vehicleId`'s courier and run. */
  start(level, vehicleId = 'ebike') {
    const g = this.game;
    if (!this.enabled || g.running || !level) return false;
    const same = this.running && this.level === level && this.vehicleId === vehicleId;
    if (same) return true;
    if (this.running && this.level === level) {
      this.setVehicle(vehicleId);
      return true;
    }
    this._release();
    this.level = level;
    this.vehicleId = vehicleId;
    this._build();
    this.running = true;
    this._last = performance.now();
    cancelAnimationFrame(this._raf);
    this._raf = requestAnimationFrame(this._loop);
    return true;
  }

  setVehicle(id) {
    if (!this.running || id === this.vehicleId) return;
    this.vehicleId = id;
    const g = this.game;
    const z = g.rider.object ? g.rider.position.z : -START_AT;
    const x = g.rider.object ? g.rider.position.x : LANE_X;
    g.rider.build(getVehicle(id), RIDE_SPEED);
    g.rider.position.set(x, 0, z);
    g.rider.distance = -z;
    g.rider.setHeadlight(g.atmosphere.emit > 0.5);
  }

  /** Lens shift so the subject sits clear of the menu: fractions of the view. */
  frame(fx = 0, fy = 0) {
    this._fx = fx;
    this._fy = fy;
    this._resize();
  }

  stop() {
    if (!this.running && !this._show) return;
    cancelAnimationFrame(this._raf);
    this._raf = 0;
    this._release();
    this.running = false;
  }

  dispose() {
    this.stop();
    window.removeEventListener('resize', this._onResize);
  }

  // ---- build / release ------------------------------------------------------

  _build() {
    const g = this.game;
    const level = this.level;
    g.reset(); // whatever the last shift left behind (street, rider, hazards ...)
    g.atmosphere.apply(level.preset);
    this._savedMissed = g.street.onMissed;
    g.street.onMissed = null; // nobody is delivering: missed orders are not news
    g.street.build(level);
    g.rider.build(getVehicle(this.vehicleId), RIDE_SPEED);
    g.rider.teleport(START_AT);
    g.rider.position.x = LANE_X;
    g.rider.setHeadlight(g.atmosphere.emit > 0.5);
    g.street.update(g.rider.position.z + KEEP_BEHIND, 0);
    this._t = 0;
    this._shot = 0;
    this._shotT = 0;
    this._shotState = {};
    SHOTS[0].begin?.(g.rider.position, this._shotState);
    // Oncoming traffic, spaced out ahead.
    const names = CAR_NAMES.filter((n) => g.assets.has?.(n));
    const pick = names.length ? names : ['veh_sedan', 'veh_minivan'];
    for (let i = 0; i < 3; i++) {
      const name = pick[(i * 2 + level.target) % pick.length];
      let obj;
      try {
        obj = g.assets.instance(name);
      } catch {
        continue;
      }
      obj.traverse((o) => {
        if (o.isMesh) o.castShadow = true;
      });
      const nodes = obj.userData?.gb?.nodes || {};
      const wheels = ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'].map((k) => nodes[k]).filter(Boolean);
      obj.position.set(CAR_LANE, 0, g.rider.position.z - 70 - i * 85);
      g.root.add(obj);
      this._cars.push({ obj, wheels, speed: 8 + i * 1.3 });
    }
  }

  _release() {
    const g = this.game;
    this._disposeShowroom();
    for (const c of this._cars) removeAndDispose(c.obj);
    this._cars.length = 0;
    if (this._savedMissed !== undefined) {
      g.street.onMissed = this._savedMissed;
      this._savedMissed = undefined;
    }
    if (this.level && !g.running) {
      g.street.reset();
      g.rider.reset();
    }
  }

  _resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cam = this.camera;
    cam.aspect = w / h;
    // Narrow portrait views get a wider lens so the street still reads.
    cam.fov = cam.aspect < 0.8 ? 62 : cam.aspect < 1.2 ? 54 : 46;
    if (this._fx || this._fy) cam.setViewOffset(w, h, -this._fx * w, -this._fy * h, w, h);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }

  // ---- frame ----------------------------------------------------------------

  _loop = () => {
    if (!this.running && !this._show) return;
    this._raf = requestAnimationFrame(this._loop);
    const g = this.game;
    if (g.running) return this.stop(); // a shift took over without telling us
    if (typeof document !== 'undefined' && document.hidden) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - this._last) / 1000));
    this._last = now;
    this.tick(dt);
  };

  /** One frame (also callable by a harness with a fixed dt). */
  tick(dt) {
    const g = this.game;
    if (!this.running || !g.rider.object) return;
    this._t += dt;
    const p = g.rider.position;
    // Cruise in the right lane with a lazy weave.
    const tx = LANE_X + Math.sin(this._t * 0.27) * 0.55;
    const steer = THREE.MathUtils.clamp((tx - p.x) * 1.4, -0.35, 0.35);
    g.rider.update(dt, { steer });
    if (-p.z > RESTART_AFTER) {
      const lvl = this.level;
      this.level = null; // force a rebuild
      this._release();
      this.level = lvl;
      this._build();
      this.onCut?.();
    }
    g.street.update(p.z + KEEP_BEHIND, dt);
    for (const c of this._cars) {
      c.obj.position.z += c.speed * dt;
      for (const w of c.wheels) w.rotation.x += (c.speed * dt) / 0.33;
      if (c.obj.position.z > p.z + 30) c.obj.position.z = p.z - 170 - ((this._t * 37) % 60);
    }
    this._camera(dt, p);
    if (this._show) this._renderShowroom(dt); // first: the street render below paints over its corner
    g.atmosphere.update(dt, p, this.camera);
    g.renderer.occlusion?.clear();
    g.renderer.render(g.scene, this.camera);
  }

  _camera(dt, p) {
    const steady = this.reduceMotion;
    let shot = SHOTS[steady ? 0 : this._shot];
    this._shotT += dt;
    if (!steady && this._shotT >= shot.dur) {
      this._shot = (this._shot + 1) % SHOTS.length;
      this._shotT = 0;
      this._shotState = {};
      shot = SHOTS[this._shot];
      shot.begin?.(p, this._shotState);
      this.onCut?.();
    }
    const k = steady ? 0.5 : Math.min(1, this._shotT / shot.dur);
    shot.pose(p, this._shotT, k, this._shotState, this._pos, this._look);
    const cam = this.camera;
    cam.position.copy(this._pos);
    cam.lookAt(this._look);
  }

  // ---- showroom (loadout cards) ---------------------------------------------

  /** list: [{ el: <canvas>, vehicleId }] — draw each courier into its canvas; null to stop. */
  showroom(list) {
    this._disposeShowroom();
    if (!list || !list.length || !this.enabled) return;
    const g = this.game;
    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xfff2dc, 0x6a5a48, 2.2);
    const key = new THREE.DirectionalLight(0xffffff, 2.6);
    key.position.set(3, 5, 4);
    const rim = new THREE.DirectionalLight(0xbfe6ff, 1.4);
    rim.position.set(-4, 3, -3);
    scene.add(hemi, key, rim);
    const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
    const items = list.map(({ el, vehicleId }, i) => {
      const group = new THREE.Group();
      scene.add(group);
      const rider = new Rider(group, g.assets);
      rider.build(getVehicle(vehicleId), 1);
      return { el, group, rider, spin: 0.6 + i * 0.9 };
    });
    this._show = { scene, cam, items, lights: [hemi, key, rim] };
    if (!this.running) {
      this._last = performance.now();
      cancelAnimationFrame(this._raf);
      this._raf = requestAnimationFrame(this._loop);
    }
  }

  _disposeShowroom() {
    const s = this._show;
    if (!s) return;
    for (const it of s.items) it.rider.dispose();
    for (const l of s.lights) l.dispose?.();
    this._show = null;
  }

  // Each courier is rendered into a corner of the main canvas and copied into
  // its card's own 2D canvas straight away (same task, so the drawing buffer
  // is still valid); the street render that follows paints over the corner.
  _renderShowroom(dt) {
    const s = this._show;
    const three = this.game.renderer.three;
    const pr = three.getPixelRatio();
    const bufW = three.domElement.width;
    const bufH = three.domElement.height;
    const exposure = three.toneMappingExposure;
    three.getClearColor(_col);
    const alpha = three.getClearAlpha();
    three.toneMappingExposure = 1;
    three.setScissorTest(true);
    three.setClearColor(SHOW_BG, 1);
    for (const it of s.items) {
      const c = it.el;
      const r = c.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > window.innerHeight) continue;
      // CSS size of the render, capped to what fits in the main canvas.
      const w = Math.min(Math.round(r.width), Math.floor(bufW / pr));
      const h = Math.min(Math.round(r.height), Math.floor(bufH / pr));
      const pw = Math.max(1, Math.round(w * pr));
      const ph = Math.max(1, Math.round(h * pr));
      if (c.width !== pw || c.height !== ph) {
        c.width = pw;
        c.height = ph;
        it.ctx = null;
      }
      it.ctx = it.ctx || c.getContext('2d');
      if (!it.ctx) continue;
      // Pedal in place, turning slowly on the spot.
      it.rider.update(dt, { steer: 0 });
      it.rider.position.set(0, 0, 0);
      if (!this.reduceMotion) it.spin += dt * 0.45;
      it.group.rotation.y = this.reduceMotion ? 2.3 : it.spin;
      for (const o of s.items) o.group.visible = o === it;
      three.setViewport(0, 0, w, h);
      three.setScissor(0, 0, w, h);
      three.clear(true, true, false);
      s.cam.aspect = w / h;
      // Fit a ~2.3 m tall x 2.5 m wide subject whatever the window's shape.
      const vfov = THREE.MathUtils.degToRad(s.cam.fov);
      const t = Math.tan(vfov / 2);
      const dist = Math.max(2.3 / 2 / t, 2.5 / 2 / (t * s.cam.aspect)) + 0.6;
      s.cam.position.set(0, 1.0 + dist * 0.2, dist);
      _look.set(0, 0.82, 0);
      s.cam.lookAt(_look);
      s.cam.updateProjectionMatrix();
      three.render(s.scene, s.cam);
      it.ctx.clearRect(0, 0, pw, ph);
      it.ctx.drawImage(three.domElement, 0, bufH - ph, pw, ph, 0, 0, pw, ph);
    }
    three.setScissorTest(false);
    three.setViewport(0, 0, bufW / pr, bufH / pr);
    three.setClearColor(_col, alpha);
    three.toneMappingExposure = exposure;
  }
}

export const ATTRACT_SHOTS = SHOTS.map((s) => s.name);
