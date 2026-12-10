// Water: hose streams and sprinkler jets, drawn as droplets along their
// ballistic arcs (one instanced draw call for all of them).
import * as THREE from 'three';
import { paletteColor } from '../../render/MaterialLibrary.js';

const MAX = 240;
const G = 9.8;
let geo = null;
let mat = null;

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _o = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();

export class Spray {
  constructor() {
    if (!geo) {
      geo = new THREE.IcosahedronGeometry(0.035, 0);
      geo.userData.gbShared = true;
      mat = new THREE.MeshBasicMaterial({ color: paletteColor('glass.day'), transparent: true, opacity: 0.55, depthWrite: false });
      mat.userData.gbShared = true;
    }
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.name = 'b2_spray';
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.userData.gbShared = true;
    this.t = 0;
    this._n = 0;
  }

  begin(dt) {
    this.t += dt;
    this._n = 0;
  }

  /** A jet from `origin` toward yaw (model frame: 0 = +Z), pitched up `pitch`, at `v` m/s. */
  jet(origin, yaw, pitch, v, n = 14, floorY = 0.14) {
    const vx = Math.sin(yaw) * Math.cos(pitch) * v;
    const vz = Math.cos(yaw) * Math.cos(pitch) * v;
    const vy = Math.sin(pitch) * v;
    // flight time until it falls back to floorY
    const h = origin.y - floorY;
    const T = (vy + Math.sqrt(vy * vy + 2 * G * Math.max(0, h))) / G;
    for (let i = 0; i < n && this._n < MAX; i++) {
      const k = (i / n + this.t * 1.7) % 1;
      const t = k * T;
      _p.set(origin.x + vx * t, origin.y + vy * t - 0.5 * G * t * t, origin.z + vz * t);
      const sc = 0.7 + k * 0.9;
      _s.set(sc, sc * 1.6, sc);
      this.mesh.setMatrixAt(this._n++, _m.compose(_p, _q.identity(), _s));
    }
  }

  /** A garden hose in a hand bone, aimed the way its holder faces, a little to the side. */
  hose(hand, yaw, side) {
    hand.getWorldPosition(_o);
    this.jet(_o, yaw + Math.sin(this.t * 0.9) * 0.35, 0.45, 4.2, 16);
  }

  end() {
    this.mesh.count = this._n;
    this.mesh.visible = this._n > 0;
    if (this._n) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
