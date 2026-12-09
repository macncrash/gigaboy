// WebGLRenderer setup, resize and render. Settings come from the Quality tier;
// the renderer follows tier changes (pixel ratio) and feeds the tier's
// automatic step-down with wall-clock frame times.
//
// It also owns the global occluder hook (camera/Occlusion.js): the shader
// chunks are patched here, before any material compiles, and
// `renderer.occlusion` is the per-frame writer the CameraDirector drives.
import * as THREE from 'three';
import { Occlusion } from './camera/Occlusion.js';

export class Renderer {
  constructor(canvas, quality) {
    this.quality = quality;
    this.occlusion = new Occlusion();
    this.three = new THREE.WebGLRenderer({ canvas, antialias: quality.antialias });
    this.three.setPixelRatio(quality.pixelRatio());
    this.three.shadowMap.enabled = quality.shadows;
    this.three.shadowMap.type = THREE.PCFSoftShadowMap;
    // Khronos PBR Neutral keeps the palette's hues; exposure comes from the mood preset.
    this.three.toneMapping = THREE.NeutralToneMapping;
    this.three.toneMappingExposure = 1.0;
    this._w = 0;
    this._h = 0;
    this._last = 0;
    this._offQuality = quality.onChange?.(() => this._applyQuality()) || null;
  }

  get domElement() {
    return this.three.domElement;
  }

  get info() {
    return this.three.info;
  }

  _applyQuality() {
    this.three.setPixelRatio(this.quality.pixelRatio());
    if (this._w && this._h) this.three.setSize(this._w, this._h);
  }

  resize(w, h) {
    this._w = w;
    this._h = h;
    // DPR can change when the window moves between screens.
    this.three.setPixelRatio(this.quality.pixelRatio());
    this.three.setSize(w, h);
  }

  render(scene, camera) {
    // Wall time between presented frames drives the automatic step-down.
    // Hidden tabs and harness single-frame renders show up as long gaps,
    // which Quality ignores.
    const now = performance.now();
    if (this._last && !(typeof document !== 'undefined' && document.hidden)) this.quality.sample?.(now - this._last);
    this._last = now;
    this.three.render(scene, camera);
  }

  dispose() {
    this._offQuality?.();
    this.occlusion.clear();
    this.three.dispose();
  }
}
