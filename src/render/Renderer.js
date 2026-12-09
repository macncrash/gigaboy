// WebGLRenderer setup, resize and render. Settings come from the Quality tier
// ('high' = today's look).
import * as THREE from 'three';

export class Renderer {
  constructor(canvas, quality) {
    this.quality = quality;
    this.three = new THREE.WebGLRenderer({ canvas, antialias: quality.antialias });
    this.three.setPixelRatio(quality.pixelRatio());
    this.three.shadowMap.enabled = quality.shadows;
    this.three.shadowMap.type = THREE.PCFSoftShadowMap;
    // Khronos PBR Neutral keeps the palette's hues; exposure comes from the mood preset.
    this.three.toneMapping = THREE.NeutralToneMapping;
    this.three.toneMappingExposure = 1.0;
  }

  get domElement() {
    return this.three.domElement;
  }

  get info() {
    return this.three.info;
  }

  resize(w, h) {
    this.three.setSize(w, h);
  }

  render(scene, camera) {
    this.three.render(scene, camera);
  }

  dispose() {
    this.three.dispose();
  }
}
