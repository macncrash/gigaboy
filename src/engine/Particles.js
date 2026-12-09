// Minimal pooled particle emitter on one InstancedMesh per effect type.
// Game-agnostic: emit(type, position, count) and update(dt). Only 'dust' for
// now (soft grey puffs that rise, grow and fade by shrinking).
import * as THREE from 'three';

const TYPES = {
  dust: { color: 0xb9b2a6, size: 0.18, life: 0.7, speed: 1.4, rise: 0.9, grow: 2.2, drag: 3 },
};

export class Particles {
  constructor(root, { max = 128, quality = 1 } = {}) {
    this.root = root;
    this.max = Math.max(8, Math.floor(max * quality));
    this.pools = new Map();
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
  }

  _pool(type) {
    let p = this.pools.get(type);
    if (p) return p;
    const def = TYPES[type];
    if (!def) throw new Error(`unknown particle type: ${type}`);
    const mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color: def.color, roughness: 1, flatShading: true }),
      this.max
    );
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.root.add(mesh);
    p = { def, mesh, parts: [] };
    this.pools.set(type, p);
    return p;
  }

  emit(type, at, count = 6) {
    const p = this._pool(type);
    const { def } = p;
    for (let i = 0; i < count; i++) {
      if (p.parts.length >= this.max) p.parts.shift();
      const a = Math.random() * Math.PI * 2;
      const v = def.speed * (0.4 + Math.random() * 0.6);
      p.parts.push({
        pos: new THREE.Vector3(at.x, Math.max(0.05, at.y), at.z),
        vel: new THREE.Vector3(Math.cos(a) * v, def.rise * (0.5 + Math.random()), Math.sin(a) * v),
        age: 0,
        life: def.life * (0.7 + Math.random() * 0.6),
      });
    }
  }

  update(dt) {
    for (const p of this.pools.values()) {
      const { def, mesh, parts } = p;
      let n = 0;
      for (let i = parts.length - 1; i >= 0; i--) {
        const q = parts[i];
        q.age += dt;
        if (q.age >= q.life) {
          parts.splice(i, 1);
          continue;
        }
        q.vel.multiplyScalar(Math.exp(-def.drag * dt));
        q.pos.addScaledVector(q.vel, dt);
        const k = q.age / q.life;
        const s = def.size * (1 + def.grow * k) * (1 - k);
        this._m.compose(q.pos, this._q, this._s.set(s, s, s));
        mesh.setMatrixAt(n++, this._m);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  reset() {
    for (const p of this.pools.values()) {
      p.parts.length = 0;
      p.mesh.count = 0;
    }
  }

  dispose() {
    for (const p of this.pools.values()) {
      this.root.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      p.mesh.dispose();
    }
    this.pools.clear();
  }
}
