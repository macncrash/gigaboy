// Generic endless streamer — game-agnostic and reusable.
//
// As the player advances along -Z, this spawns items at a cadence ahead of them,
// ticks each item every frame, and culls items that fall behind (or are flagged
// `dead`, e.g. collected). The game supplies the spawn factory + cadence and
// reads `.items` to run its own collision (which stays game-specific). This
// captures the "stream stuff at me, recycle what's behind" pattern shared by
// pickups, power-ups, hazards, etc.
//
// item shape: { mesh: THREE.Object3D, update(dt): void, extra?: Object3D[],
//               dead?: boolean }

// Free the GPU resources of an object and its descendants. three.js does NOT
// release geometry/material buffers when you just remove an object from the
// scene — dispose() is required, or a continuously-streamed world leaks VRAM.
// (Materials keep their textures; we don't touch those, so shared/static
// textures created once are safe.)
export function disposeObject3D(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) m.dispose();
    }
  });
}

export class Spawner {
  // opts: { root, firstZ, cadence:()=>number, spawn:()=>item|null, cullMargin=12 }
  constructor({ root, firstZ, cadence, spawn, cullMargin = 12 }) {
    this.root = root;
    this.cadence = cadence;
    this._spawn = spawn;
    this.cullMargin = cullMargin;
    this.nextZ = firstZ;
    this.items = [];
  }

  update(dt, playerZ) {
    // Spawn ahead of the player when they cross the next spawn line.
    if (playerZ < this.nextZ) {
      const item = this._spawn();
      if (item) this.items.push(item);
      this.nextZ -= this.cadence();
    }
    // Tick + recycle.
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.update(dt);
      if (it.dead || it.mesh.position.z > playerZ + this.cullMargin) {
        this._remove(it);
        this.items.splice(i, 1);
      }
    }
  }

  clear() {
    for (const it of this.items) this._remove(it);
    this.items = [];
  }

  _remove(it) {
    this.root.remove(it.mesh);
    disposeObject3D(it.mesh);
    if (it.extra) for (const m of it.extra) {
      this.root.remove(m);
      disposeObject3D(m);
    }
  }
}
