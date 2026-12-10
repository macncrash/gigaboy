// Birds: little flocks pecking on lawns and the sidewalk that burst into the
// air as the courier comes by. All birds share three instanced meshes (body,
// left wing, right wing) = three draw calls; their wings follow the model's
// own node clips (`perch`, `flap`, `glide`), sampled on a few unrendered
// template birds at different phases so a flock does not flap in lock-step.
import * as THREE from 'three';
import { KERB_H } from '../layout.js';

const MAX = 48;
const PHASES = 3;
const SCATTER_DZ = 15; // m ahead of the rider: off they go
const _m = new THREE.Matrix4();
const _b = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3(1, 1, 1);

export class Birds {
  constructor(assets) {
    this.ok = false;
    this.flocks = [];
    this.n = 0;
    if (!assets?.has?.('fx_bird')) return;
    const clips = assets.clips('fx_bird');
    this.templates = {};
    this.parts = null;
    for (const name of ['perch', 'flap', 'glide']) {
      const clip = clips.find((c) => c.name === name);
      this.templates[name] = [];
      for (let i = 0; i < PHASES; i++) {
        const obj = assets.instance('fx_bird');
        const mixer = new THREE.AnimationMixer(obj);
        if (clip) {
          const a = mixer.clipAction(clip);
          a.play();
          a.time = (i / PHASES) * clip.duration;
          mixer.update(0);
        }
        const meshes = [];
        obj.traverse((o) => {
          if (o.isMesh) meshes.push(o);
        });
        this.templates[name].push({ obj, mixer, meshes });
        if (!this.parts) this.parts = meshes.map((m) => ({ geometry: m.geometry, material: m.material }));
      }
    }
    if (!this.parts?.length) return;
    this.meshes = this.parts.map((p, i) => {
      const im = new THREE.InstancedMesh(p.geometry, p.material, MAX);
      im.name = `b2_birds_${i}`;
      im.frustumCulled = false;
      im.count = 0;
      im.castShadow = false;
      im.userData.gbShared = true;
      return im;
    });
    this.ok = true;
  }

  attach(group) {
    if (this.ok) for (const m of this.meshes) group.add(m);
  }

  clear() {
    this.flocks.length = 0;
  }

  /** A flock of n birds around (x, z) on the ground (y). */
  add(x, z, n, rng, y = KERB_H, side = Math.sign(x) || 1) {
    if (!this.ok) return null;
    const birds = [];
    for (let i = 0; i < n; i++) {
      birds.push({
        x: x + (rng.random() - 0.5) * 1.6,
        y,
        z: z + (rng.random() - 0.5) * 2.6,
        yaw: rng.random() * Math.PI * 2,
        vy: 0,
        vx: 0,
        vz: 0,
        delay: 0.05 + rng.random() * 0.35,
        phase: rng.int(PHASES),
        hop: rng.random() * 3,
        pitch: 0,
        y0: y,
      });
    }
    const f = { x, z, side, birds, up: false, t: 0, said: false, dead: false, rng };
    this.flocks.push(f);
    return f;
  }

  update(dt, A) {
    if (!this.ok) return;
    for (const t of Object.values(this.templates)) for (const p of t) {
      p.mixer.update(dt);
      p.obj.updateMatrixWorld(true);
    }
    let n = 0;
    for (let i = this.flocks.length - 1; i >= 0; i--) {
      const f = this.flocks[i];
      const dz = f.z - A.riderZ;
      if (dz > 30 || f.dead) {
        this.flocks.splice(i, 1);
        continue;
      }
      if (!f.up && dz < 0 && dz > -SCATTER_DZ) {
        f.up = true;
        A.emit('birds', f, { kind: 'scatter', n: f.birds.length, x: f.x, z: f.z });
      }
      if (f.up) f.t += dt;
      let alive = 0;
      for (const b of f.birds) {
        let tpl = 'perch';
        if (f.up && f.t > b.delay) {
          if (b.vy === 0 && b.y <= b.y0 + 0.01) {
            // Take off: up and away from the road, a little along the street.
            const away = f.side * (1.5 + f.rng.random() * 2);
            b.vx = away;
            b.vz = (f.rng.random() - 0.6) * 4;
            b.vy = 3 + f.rng.random() * 1.5;
            b.yaw = Math.atan2(b.vx, b.vz);
          }
          b.vy = Math.max(0.6, b.vy - dt * 0.8);
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.z += b.vz * dt;
          b.pitch = -0.35;
          tpl = b.y > b.y0 + 5 && (f.t * 3 + b.phase) % 2 > 1.2 ? 'glide' : 'flap';
        } else {
          // Pecking about: small turns and hops.
          b.hop -= dt;
          if (b.hop < 0) {
            b.hop = 0.6 + f.rng.random() * 2.2;
            b.yaw += (f.rng.random() - 0.5) * 2;
          }
          b.pitch = b.hop < 0.25 ? 0.45 : 0;
        }
        if (b.y > b.y0 + 25) continue;
        alive++;
        if (n >= MAX) continue;
        _e.set(b.pitch, b.yaw, 0, 'YXZ');
        _q.setFromEuler(_e);
        _p.set(b.x, b.y, b.z);
        _b.compose(_p, _q, _s);
        const T = this.templates[tpl][b.phase];
        for (let k = 0; k < this.meshes.length; k++) {
          _m.multiplyMatrices(_b, T.meshes[k].matrixWorld);
          this.meshes[k].setMatrixAt(n, _m);
        }
        n++;
      }
      if (!alive) f.dead = true;
    }
    for (const m of this.meshes) {
      m.count = n;
      m.visible = n > 0;
      if (n) m.instanceMatrix.needsUpdate = true;
    }
    this.n = n;
  }
}
