// Keeps one directional shadow map centred on a moving focus point. The focus
// is snapped to whole shadow texels in light space, so shadow edges do not
// shimmer as the camera travels.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

export class ShadowRig {
  constructor(light, { size = 2048, radius = 40, depth = 160 } = {}) {
    this.light = light;
    this.right = new THREE.Vector3();
    this.up = new THREE.Vector3();
    this.dir = new THREE.Vector3(0, 1, 0);
    this.focus = new THREE.Vector3();
    light.castShadow = true;
    light.shadow.bias = -0.0005;
    light.shadow.normalBias = 0.03;
    this.configure({ size, radius, depth });
  }

  configure({ size = this.size, radius = this.radius, depth = this.depth }) {
    this.size = size; this.radius = radius; this.depth = depth;
    const s = this.light.shadow;
    if (s.mapSize.x !== size) { s.mapSize.set(size, size); s.map?.dispose(); s.map = null; }
    Object.assign(s.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 1, far: depth });
    s.camera.updateProjectionMatrix();
  }

  // dir: unit vector from the scene toward the sun
  setDirection(dir) {
    this.dir.copy(dir).normalize();
    this.right.crossVectors(UP, this.dir).normalize();
    this.up.crossVectors(this.dir, this.right).normalize();
  }

  update(focus) {
    const texel = (this.radius * 2) / this.size;
    const x = focus.dot(this.right), y = focus.dot(this.up);
    this.focus.copy(focus)
      .addScaledVector(this.right, Math.round(x / texel) * texel - x)
      .addScaledVector(this.up, Math.round(y / texel) * texel - y);
    this.light.target.position.copy(this.focus);
    this.light.position.copy(this.focus).addScaledVector(this.dir, this.depth / 2);
    this.light.target.updateMatrixWorld();
  }
}
