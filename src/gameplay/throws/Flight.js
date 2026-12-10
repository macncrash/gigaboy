// Flight: the thrown orders you can see. An item appears in the courier's
// hand at the throw clip's release frame, eases onto the committed path,
// tumbles through the air with a short trail, and then:
//   - on a porch deck: squashes, settles upright and stays there
//   - into a mailbox: drops into the slot (the flag pops up — Throws)
//   - anywhere else: bounces and tumbles across lawn / road and stays
// Settled items are dropped once they are well behind the rider.
//
// Gameplay (what the throw hit) is decided by Throws through `onLand`; this
// file is presentation only. Visual variety uses hashRand, never the gameplay
// RNG, so deterministic runs are unaffected.
import * as THREE from 'three';
import { hashRand } from '../../core/Rng.js';
import { disposeObject3D } from '../../engine/dispose.js';
import { paletteColor } from '../../render/MaterialLibrary.js';
import { GRAVITY, ITEM_R, RELEASE_T, Trajectory, groundY } from './ballistics.js';
import { visualAt } from './AimGuide.js';

// Items are ~0.34 m: from the chase camera that is a speck, so in the air
// they fly ~1.55x their settled size (and shrink back as they land).
const FLIGHT_SCALE = 2.0;
const REST_SCALE = 1.3;
const SLIDE_MAX = 0.3; // m a parcel may slide on the deck (stays well inside the catch radius)
const SLIDE_FRICTION = 9; // 1/s
const MAX_REST = 10;
const REST_BEHIND = 28; // m behind the rider before a settled item is dropped
const TRAIL = 64;
const TRAIL_LIFE = 0.3; // s: a short ribbon the eye can follow to the porch
const TRAIL_R = 0.1; // m

const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

export class Flight {
  constructor(root, scene, assets) {
    this.root = root;
    this.assets = assets;
    this.scene = scene;
    this.items = []; // in the air or bouncing
    this.resting = [];
    this.model = 'proj_bag';
    this._serial = 0;

    this.trail = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(TRAIL_R, 1),
      new THREE.MeshBasicMaterial({ color: paletteColor('trim.cream'), transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }),
      TRAIL
    );
    this.trail.frustumCulled = false;
    this.trail.count = 0;
    this.trail.renderOrder = 15;
    this.trail.name = 'r4_trail';
    scene.add(this.trail);
    this._puffs = Array.from({ length: TRAIL }, () => ({ p: new THREE.Vector3(), age: 1e9, size: 1 }));
    this._puffNext = 0;
  }

  /**
   * A throw committed at the press. `hand(out) -> Vector3|null` is asked at
   * the release frame for where the item leaves the courier's hand.
   * onLand(item) -> { kind: 'deck'|'mailbox'|'bounce', mailbox?: Vector3, facadeX? }
   */
  launch({ traj, hit, side, hand, onLand }) {
    const n = this._serial++;
    const item = {
      traj: new Trajectory(),
      // hit.deck is a pooled entry (Throws reuses it every solve): copy it.
      hit: { t: hit.t, point: hit.point.clone(), surfaceY: hit.surfaceY, deck: hit.deck ? { lot: hit.deck.lot, c: hit.deck.c } : null, riser: hit.riser },
      side,
      hand,
      onLand,
      t: 0,
      mesh: null,
      handOffset: new THREE.Vector3(),
      hasHand: false,
      state: 'wind',
      vel: new THREE.Vector3(),
      spin: 9 + hashRand(n * 7.1) * 5,
      wobble: (hashRand(n * 3.3) - 0.5) * 4,
      yaw: hashRand(n * 1.7) * Math.PI * 2,
      squash: 0,
      bounces: 0,
      facadeX: 99,
      mailbox: null,
      seed: n,
    };
    item.traj.s.copy(traj.s);
    item.traj.v.copy(traj.v);
    this.items.push(item);
    return item;
  }

  _spawnMesh(item) {
    const mesh = this.assets.instance(this.model);
    mesh.scale.setScalar(FLIGHT_SCALE);
    mesh.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
    this.root.add(mesh);
    item.mesh = mesh;
    // Where does it leave the hand? Ease from there onto the committed path.
    const h = item.hand?.(_v);
    if (h) {
      item.traj.at(RELEASE_T, item.handOffset);
      item.handOffset.subVectors(h, item.handOffset);
      item.hasHand = true;
    }
  }

  _puff(p) {
    const f = this._puffs[this._puffNext];
    this._puffNext = (this._puffNext + 1) % TRAIL;
    f.p.copy(p);
    f.age = 0;
  }

  update(dt, riderZ) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      if (it.state === 'wind') {
        if (it.t < RELEASE_T) continue;
        this._spawnMesh(it);
        it.state = 'flight';
      }
      const m = it.mesh;
      if (it.state === 'flight') {
        const t = Math.min(it.t, it.hit.t);
        visualAt(it.traj, it.hasHand, it.handOffset, t, m.position);
        m.rotation.z -= it.side * it.spin * dt;
        m.rotation.y += it.wobble * dt;
        if (t < it.hit.t - 0.02) this._puff(m.position);
        if (it.t >= it.hit.t) this._land(it);
      } else if (it.state === 'slide') {
        const v = it.vel;
        const step = Math.min(v.length() * dt, SLIDE_MAX - it.slid);
        if (step > 1e-4) {
          m.position.addScaledVector(v, step / v.length());
          it.slid += step;
          m.rotation.y += it.side * step * 1.4;
        }
        v.multiplyScalar(Math.exp(-SLIDE_FRICTION * dt));
        if (v.lengthSq() < 0.04 || it.slid >= SLIDE_MAX - 1e-3) it.state = 'rest';
      } else if (it.state === 'bounce') {
        this._bounce(it, dt);
      } else if (it.state === 'mailbox') {
        // Drop into the slot and vanish.
        const k = Math.min(1, (it.t - it.hit.t) / 0.22);
        m.position.lerp(it.mailbox, Math.min(1, dt * 14));
        m.scale.setScalar(REST_SCALE * (1 - k));
        if (k >= 1) {
          this._drop(m);
          this.items.splice(i, 1);
          continue;
        }
      }
      if (it.state === 'rest') {
        this.items.splice(i, 1);
        this._rest(it);
      }
    }
    // Squash and settle the ones that just came to rest.
    for (let i = this.resting.length - 1; i >= 0; i--) {
      const r = this.resting[i];
      if (r.squash < 1) {
        r.squash = Math.min(1, r.squash + dt / 0.22);
        const k = r.squash;
        const sq = Math.sin(k * Math.PI) * (1 - k * 0.3);
        r.mesh.scale.set(REST_SCALE * (1 + 0.28 * sq), REST_SCALE * (1 - 0.38 * sq), REST_SCALE * (1 + 0.28 * sq));
        r.mesh.quaternion.slerp(r.target, Math.min(1, dt * 16));
      }
      if (r.mesh.position.z > riderZ + REST_BEHIND || this.resting.length > MAX_REST) {
        this._drop(r.mesh);
        this.resting.splice(i, 1);
      }
    }
    this._updateTrail(dt);
  }

  _land(it) {
    const m = it.mesh;
    m.position.copy(it.hit.point);
    m.scale.setScalar(REST_SCALE); // back to its settled size on contact
    const how = it.onLand?.(it) || { kind: 'bounce' };
    if (how.facadeX) it.facadeX = how.facadeX;
    if (how.kind === 'deck') {
      // Land with weight: keep a little of the travel and scrub it off across
      // the deck (a short, bounded slide) before the parcel squashes to rest.
      it.state = 'slide';
      it.traj.vel(it.hit.t, it.vel);
      it.vel.y = 0;
      it.vel.multiplyScalar(0.35);
      it.slid = 0;
    } else if (how.kind === 'mailbox' && how.mailbox) {
      it.state = 'mailbox';
      it.mailbox = how.mailbox.clone();
    } else {
      it.state = 'bounce';
      it.traj.vel(it.hit.t, it.vel);
      this._kick(it);
    }
  }

  // Lose energy on each contact; slide and tumble.
  _kick(it) {
    it.bounces++;
    it.vel.y = Math.abs(it.vel.y) * 0.32;
    it.vel.x *= 0.5;
    it.vel.z *= 0.5;
    it.spin *= 0.6;
  }

  _bounce(it, dt) {
    const m = it.mesh;
    const v = it.vel;
    v.y -= GRAVITY * dt;
    m.position.addScaledVector(v, dt);
    // The house front stops it.
    if (Math.abs(m.position.x) > it.facadeX) {
      m.position.x = Math.sign(m.position.x) * it.facadeX;
      v.x *= -0.35;
    }
    m.rotation.z -= Math.sign(v.x || it.side) * it.spin * dt;
    const floor = groundY(m.position.x) + ITEM_R;
    if (m.position.y <= floor) {
      m.position.y = floor;
      if (Math.abs(v.y) < 1.2 || it.bounces > 3) {
        // Slide to a stop.
        v.y = 0;
        const f = Math.exp(-dt * 7);
        v.x *= f;
        v.z *= f;
        it.spin *= f;
        if (v.lengthSq() < 0.05) it.state = 'rest';
      } else this._kick(it);
    }
  }

  // Lay it down (upright on a porch; misses sometimes end on their side) and
  // squash it once.
  _rest(it) {
    const m = it.mesh;
    const size = this.assets.info?.(this.model)?.size || [0.3, 0.34, 0.3];
    const onSide = it.bounces > 0 && hashRand(it.seed * 9.1) < 0.45;
    const base = it.bounces === 0 ? it.hit.surfaceY : groundY(m.position.x);
    m.position.y = base + 0.5 * REST_SCALE * (onSide ? Math.min(size[0], size[2]) : size[1]);
    _e.set(0, it.yaw, onSide ? Math.PI / 2 : 0);
    this.resting.push({ mesh: m, squash: 0, target: new THREE.Quaternion().setFromEuler(_e) });
  }

  _updateTrail(dt) {
    let n = 0;
    for (const f of this._puffs) {
      f.age += dt;
      if (f.age >= TRAIL_LIFE) continue;
      const k = 1 - f.age / TRAIL_LIFE;
      _s.setScalar(0.25 + k * 0.95);
      _m.compose(f.p, _q.identity(), _s);
      this.trail.setMatrixAt(n++, _m);
    }
    this.trail.count = n;
    if (n) this.trail.instanceMatrix.needsUpdate = true;
  }

  _drop(mesh) {
    this.root.remove(mesh);
    disposeObject3D(mesh);
  }

  /** Anything in flight (for the harness: settle a throw instantly). */
  get busy() {
    return this.items.length > 0;
  }

  clear() {
    for (const it of this.items) if (it.mesh) this._drop(it.mesh);
    for (const r of this.resting) this._drop(r.mesh);
    this.items = [];
    this.resting = [];
    for (const f of this._puffs) f.age = 1e9;
    this.trail.count = 0;
  }

  dispose() {
    this.clear();
    this.scene.remove(this.trail);
    this.trail.geometry.dispose();
    this.trail.material.dispose();
    this.trail.dispose();
  }
}
