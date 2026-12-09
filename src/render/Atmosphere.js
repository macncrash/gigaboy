// Lights, sky and fog. apply(preset) sets the mood from src/render/presets.js;
// update(dt, focus, camera) keeps the sun's shadow map centred on the action
// and the sky animated.
import * as THREE from 'three';
import { preset as getPreset } from './presets.js';
import { Sky } from './Sky.js';
import { ShadowRig } from './ShadowRig.js';

export class Atmosphere {
  constructor(scene, quality, renderer) {
    this.scene = scene;
    this.quality = quality;
    this.renderer = renderer;
    this.hemi = new THREE.HemisphereLight();
    this.sun = new THREE.DirectionalLight();
    this.rig = new ShadowRig(this.sun, { size: quality.shadowMapSize, radius: 40, depth: 220 });
    this.sun.castShadow = quality.shadows;
    this.sky = new Sky();
    scene.add(this.hemi, this.sun, this.sun.target, this.sky.mesh);
    this._focus = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this.preset = null;
    this.name = null;
  }

  apply(name = 'golden_morning') {
    const p = getPreset(name);
    this.preset = p;
    this.name = name;
    this.hemi.color.set(p.hemi.sky);
    this.hemi.groundColor.set(p.hemi.ground);
    this.hemi.intensity = p.hemi.intensity;
    this.sun.color.set(p.sun.color);
    this.sun.intensity = p.sun.intensity;
    this.rig.setDirection(new THREE.Vector3(...p.sun.dir));
    this.sky.apply(p);
    // Orthographic (iso) views cannot show the dome; the flat colour is what
    // shows through there and at the far edge of the ground.
    this.scene.background = new THREE.Color(p.fog.color);
    this.scene.fog = new THREE.Fog(p.fog.color, p.fog.near, p.fog.far);
    if (this.renderer) this.renderer.three.toneMappingExposure = p.exposure ?? 1;
    this.rig.update(this._focus);
  }

  /** 0..1: how much lamps, windows and headlights should glow in this mood. */
  get emit() {
    return this.preset?.emit ?? 0;
  }

  // focus: the rider's position. The shadow map is centred ahead of a chase
  // camera (that is where the screen is) and on the rider in the iso view.
  update(dt, focus, camera) {
    const chase = !!camera?.isPerspectiveCamera;
    this.sky.mesh.visible = chase;
    this.sky.update(dt);
    const radius = chase ? 44 : 34;
    if (this.rig.radius !== radius) this.rig.configure({ radius });
    this._focus.set(0, 0, focus.z - (chase ? 30 : 4));
    this.rig.update(this._focus);
  }

  reset() {
    this._focus.set(0, 0, 0);
    this.rig.update(this._focus);
  }

  dispose() {
    for (const o of [this.hemi, this.sun, this.sun.target, this.sky.mesh]) this.scene.remove(o);
    this.sun.shadow.map?.dispose();
    this.sky.dispose();
    this.scene.background = null;
    this.scene.fog = null;
  }
}
