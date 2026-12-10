// Contact shadows for the neighbourhood's people and animals: one instanced
// soft disc per body, one draw call for all of them (bodies cast no shadow
// map — see Body.js).
import * as THREE from 'three';

const MAX = 48;
let geo = null;
let mat = null;

function resources() {
  if (geo) return;
  geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  geo.userData.gbShared = true;
  const N = 32;
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = (x + 0.5) / N - 0.5;
      const dy = (y + 0.5) / N - 0.5;
      const r = Math.min(1, Math.hypot(dx, dy) * 2);
      const a = Math.pow(1 - r, 1.6);
      const i = (y * N + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 0;
      data[i + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, N, N);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  tex.userData.gbShared = true;
  mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.userData.gbShared = true;
}

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();

export class Shadows {
  constructor() {
    resources();
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.name = 'b2_shadows';
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 1;
    this.mesh.userData.gbShared = true; // geometry/material are module-level
    this._n = 0;
  }

  begin() {
    this._n = 0;
  }

  /** A soft disc w x l m under (x, y, z), turned `yaw`. */
  add(x, y, z, w, l, yaw = 0) {
    if (this._n >= MAX) return;
    _p.set(x, y + 0.025, z);
    _q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
    _s.set(w, 1, l);
    this.mesh.setMatrixAt(this._n++, _m.compose(_p, _q, _s));
  }

  end() {
    this.mesh.count = this._n;
    this.mesh.visible = this._n > 0;
    if (this._n) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
