// Lights, sky and fog. apply(preset) sets the mood; update(dt, focus) keeps the
// sun (and its shadow camera) centred on the action so shadows never run out.
import * as THREE from 'three';

// Today's single look. Later packages add more presets (and a `preset` field
// per level).
export const PRESETS = {
  dusk: {
    hemi: { sky: 0xffb27a, ground: 0x2a1d4a, intensity: 0.85 },
    sun: { color: 0xffd9a0, intensity: 1.25, offset: [14, 16, 8] },
    rim: { color: 0x6a7cff, intensity: 0.35, position: [-12, 8, -6] },
    sky: [
      [0.0, '#0a0e24'], // zenith
      [0.55, '#3a2c52'], // mid sky
      [0.8, '#a8557a'], // dusk band
      [1.0, '#ff9a5a'], // horizon glow
    ],
    fog: { color: 0x3a2c52, near: 30, far: 70 },
  },
};

const SHADOW_HALF = 34;

// Vertical gradient used as the scene background.
function makeSkyGradient(stops) {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [t, col] of stops) g.addColorStop(t, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Atmosphere {
  constructor(scene, quality) {
    this.scene = scene;
    this.quality = quality;
    // Hemisphere fill (warm sky / cool ground bounce) gives instant depth.
    this.hemi = new THREE.HemisphereLight();
    scene.add(this.hemi);
    // Low warm key light for long sunset shadows.
    this.sun = new THREE.DirectionalLight();
    this.sun.castShadow = quality.shadows;
    this.sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    const cam = this.sun.shadow.camera;
    cam.left = -SHADOW_HALF;
    cam.right = SHADOW_HALF;
    cam.top = SHADOW_HALF;
    cam.bottom = -SHADOW_HALF;
    this.sun.shadow.bias = -0.0004;
    scene.add(this.sun);
    scene.add(this.sun.target);
    // A faint cool rim from the opposite side so shadowed faces aren't black.
    this.rim = new THREE.DirectionalLight();
    scene.add(this.rim);
    this._focus = new THREE.Vector3();
  }

  apply(name = 'dusk') {
    const p = PRESETS[name] || PRESETS.dusk;
    this.preset = p;
    this.hemi.color.set(p.hemi.sky);
    this.hemi.groundColor.set(p.hemi.ground);
    this.hemi.intensity = p.hemi.intensity;
    this.sun.color.set(p.sun.color);
    this.sun.intensity = p.sun.intensity;
    this.rim.color.set(p.rim.color);
    this.rim.intensity = p.rim.intensity;
    this.rim.position.set(...p.rim.position);
    this.scene.background?.dispose?.();
    this.scene.background = makeSkyGradient(p.sky);
    this.scene.fog = new THREE.Fog(p.fog.color, p.fog.near, p.fog.far);
    this.update(0, this._focus);
  }

  // Follow the action along the street. The focus is snapped to whole shadow
  // texels so the shadow map doesn't shimmer as it slides.
  update(dt, focus) {
    const texel = (SHADOW_HALF * 2) / this.sun.shadow.mapSize.x;
    const fz = Math.round(focus.z / texel) * texel;
    const [ox, oy, oz] = this.preset.sun.offset;
    this._focus.set(0, 0, fz);
    this.sun.position.set(ox, oy, fz + oz);
    this.sun.target.position.set(0, 0, fz);
    this.sun.target.updateMatrixWorld();
  }

  reset() {
    this._focus.set(0, 0, 0);
    if (this.preset) this.update(0, this._focus);
  }

  dispose() {
    for (const l of [this.hemi, this.sun, this.sun.target, this.rim]) this.scene.remove(l);
    this.sun.shadow.map?.dispose();
    this.scene.background?.dispose?.();
    this.scene.background = null;
    this.scene.fog = null;
  }
}
