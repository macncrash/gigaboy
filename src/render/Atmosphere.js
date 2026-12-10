// Lights, sky, fog and the world beyond the street. apply(preset) sets the
// mood from src/render/presets.js; update(dt, focus, camera) keeps the shadow
// map over what the camera sees, the backdrop around the camera and the sky
// animated.
//
// Owns (and disposes) everything it adds to the scene: hemisphere fill, the
// sun (the only shadow caster), a rim/kicker light opposite the sun, the sky
// dome, the backdrop (atmosphere/Backdrop.js), the rain (Rain.js), the street
// light pools / wet road / lit windows (StreetLights.js) and the shared noise
// texture. Feature flags: rain, nightLights, backdropVariety (game/features.js).
// Fog: three's fog chunks are patched once, globally (atmosphere/fogChunks.js)
// into height-aware distance fog with sun in-scatter and cloud shadows.
import * as THREE from 'three';
import { preset as getPreset } from './presets.js';
import { Sky } from './Sky.js';
import { ShadowRig } from './ShadowRig.js';
import { Backdrop } from './atmosphere/Backdrop.js';
import { makeNoiseTexture } from './atmosphere/noise.js';
import { FOG_UNIFORM, installFog, resetFog, setFog } from './atmosphere/fogChunks.js';
import { Rain } from './Rain.js';
import { streetLights } from './StreetLights.js';
import { features } from '../game/features.js';

installFog();

// Shadowed region, metres. Chase: the street slice ahead of the camera (the
// lateral half-width follows the camera's horizontal FOV, so a phone in
// portrait gets sharper shadows). Iso: the whole orthographic view.
const CHASE_AHEAD = 80;
const CHASE_BEHIND = 4;
const CASTER_TOP = 14; // tallest casters that must stay in the map (trees, roofs)
const ISO_HALF_X = 36;
const ISO_AHEAD = 42;
const ISO_BEHIND = 30;
const CLOUD_STEPS = { high: 12, medium: 9, low: 6 };
const SHADOW_EVERY = 3; // shadow refresh interval (frames) after a runtime step-down to a no-shadow tier

const _half = new THREE.Vector3();
const _flashCol = new THREE.Color(0.75, 0.8, 1.0);
const _flashDir = new THREE.Vector3();
const _center = new THREE.Vector3();

export class Atmosphere {
  constructor(scene, quality, renderer) {
    this.scene = scene;
    this.quality = quality;
    this.renderer = renderer;
    this.hemi = new THREE.HemisphereLight();
    this.hemi.name = 'atmo_hemi';
    this.sun = new THREE.DirectionalLight();
    this.sun.name = 'atmo_sun';
    this.rig = new ShadowRig(this.sun, { size: quality.shadowMapSize, radius: 40, depth: 220 });
    this.sun.castShadow = !!quality.shadows;
    this._shadowSize = quality.shadowMapSize;
    // Kicker from the far side of the sun: edges of the rider, cars and bots
    // catch it against dark backgrounds at sunset and night.
    this.rim = new THREE.DirectionalLight();
    this.rim.name = 'atmo_rim';
    this.rim.castShadow = false;
    this.noise = makeNoiseTexture();
    this.sky = new Sky({ steps: CLOUD_STEPS[quality.tier] ?? 10, noise: this.noise });
    this.backdrop = new Backdrop(scene);
    this.rain = new Rain(scene, quality);
    this.lights = streetLights;
    this._tier = quality.tier;
    this._hemiBase = 1;
    this._isoLift = 0;
    scene.add(this.hemi, this.sun, this.sun.target, this.rim, this.rim.target, this.sky.mesh);
    this._focus = new THREE.Vector3();
    this._sunDir = new THREE.Vector3(0, 1, 0);
    this._mode = null;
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
    this._hemiBase = p.hemi.intensity;
    this.sun.color.set(p.sun.color);
    this.sun.intensity = p.sun.intensity;
    this._sunDir.set(...p.sun.dir).normalize();
    this.rig.setDirection(this._sunDir);
    const rim = p.rim ?? { color: '#ffffff', intensity: 0 };
    this.rim.color.set(rim.color);
    this.rim.intensity = rim.intensity;
    // opposite the sun in azimuth, from 35 degrees up
    const hx = -this._sunDir.x, hz = -this._sunDir.z;
    const hl = Math.hypot(hx, hz) || 1;
    this.rim.position.set((hx / hl) * 0.82, 0.57, (hz / hl) * 0.82);
    this.sky.apply(p);
    this.backdrop.apply(p, { variety: features.backdropVariety !== false, name });
    this.rain.apply(p, features.rain !== false);
    const wet = features.rain !== false ? (p.rain?.wet ?? 0) : 0;
    this._wet = wet;
    this._windows = p.windows ?? THREE.MathUtils.clamp((p.emit ?? 0) - 0.3, 0, 0.7) / 0.7;
    this.lights.enabled = features.nightLights !== false;
    this.lights.setPuddles(p.rain?.puddles ?? 0.5);
    // the wet road mirrors the low sky (linear)
    this.lights.setWetSky(new THREE.Color(p.sky.horizon).lerp(new THREE.Color(p.fog.color), 0.5), 0.9);
    setFog(p, this._sunDir);
    // Orthographic (iso) views never see the dome; the flat colour is only a
    // fallback behind everything.
    this.scene.background = new THREE.Color(p.fog.color);
    if (this.scene.fog?.isFog) {
      this.scene.fog.color.set(p.fog.color);
      this.scene.fog.near = p.fog.near;
      this.scene.fog.far = p.fog.far;
    } else this.scene.fog = new THREE.Fog(p.fog.color, p.fog.near, p.fog.far);
    if (this.renderer) this.renderer.three.toneMappingExposure = p.exposure ?? 1;
    this._mode = null; // refit the shadow region on the next update
    this.rig.update(this._focus);
  }

  /** 0..1: how much lamps, windows and headlights should glow in this mood. */
  get emit() {
    return this.preset?.emit ?? 0;
  }

  // Runtime tier changes must not recompile shaders: toggling castShadow
  // changes every lit program's shadow defines (a multi-second stall on a
  // phone, exactly when the game is already struggling). So castShadow is
  // fixed by the tier the game STARTS at; a later step-down to a no-shadow
  // tier keeps the (now small) map and refreshes it every SHADOW_EVERY frames
  // instead of every frame.
  _syncQuality() {
    const q = this.quality;
    if (this._castFixed === undefined) {
      this._castFixed = !!q.shadows;
      this.sun.castShadow = this._castFixed;
    }
    if (q.tier !== this._tier) {
      this._tier = q.tier;
      this.sky.setSteps(CLOUD_STEPS[q.tier] ?? 10);
    }
    const throttle = this._castFixed && !q.shadows;
    if (throttle !== this._throttle) {
      this._throttle = throttle;
      this.sun.shadow.autoUpdate = !throttle;
      this.sun.shadow.needsUpdate = true;
      this._shadowTick = 0;
    }
    if (throttle && ++this._shadowTick >= SHADOW_EVERY) {
      this._shadowTick = 0;
      this.sun.shadow.needsUpdate = true;
    }
    if (q.shadowMapSize !== this._shadowSize) {
      this._shadowSize = q.shadowMapSize;
      this.rig.configure({ size: q.shadowMapSize });
      this._mode = null;
    }
  }

  // focus: the rider's position. The shadow map covers the street slice ahead
  // of a chase camera (that is where the screen is) and the iso view around
  // the rider.
  update(dt, focus, camera) {
    const chase = !!camera?.isPerspectiveCamera;
    this._syncQuality();
    this.sky.mesh.visible = chase;
    this.sky.update(dt);
    FOG_UNIFORM.value.cloudTime = this.sky.time * 3.0;
    this.backdrop.update(dt, camera);

    // rain, lightning, street light
    this.rain.update(dt, camera, focus);
    const flash = this.rain.flash;
    if (flash > 0 || this._flashOn) {
      this._flashOn = flash > 0;
      _flashDir.set(0.35, 0.3, -0.88).normalize();
      this.sky.setFlash(flash, _flashDir);
      this.backdrop.setFlash(flash, _flashCol);
    }
    // iso at night: a little more moonlight so the rider and porches read from above
    const night = (this.preset?.emit ?? 0) > 0.8 && !chase;
    this._isoLift += ((night ? 1 : 0) - this._isoLift) * Math.min(1, dt * 4 + (dt === 0 ? 1 : 0));
    this.hemi.intensity = this._hemiBase * (1 + 0.35 * this._isoLift) + flash * 2.2;
    if (this.renderer) this.renderer.three.toneMappingExposure = (this.preset?.exposure ?? 1) * (1 + 0.12 * this._isoLift);
    this.lights.update({
      scene: this.scene, camera, focus, emit: this.emit, wet: this._wet ?? 0, dt, tier: this.quality.tier,
      windows: this._windows ?? 0,
    });

    if (chase) {
      // lateral half-width: what the camera can see 2/3 of the way out, kept
      // within the houses and yards; constant unless FOV/aspect change
      const hfov = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect);
      const hx = THREE.MathUtils.clamp(Math.ceil(Math.tan(hfov) * CHASE_AHEAD * 0.6), 22, 30);
      _half.set(hx, CASTER_TOP / 2, (CHASE_AHEAD + CHASE_BEHIND) / 2);
      _center.set(0, CASTER_TOP / 2, camera.position.z + CHASE_BEHIND - _half.z);
    } else {
      if (camera) {
        // view depth of the rider; the haze ramps in over the far part of the view
        const d = camera.position.distanceTo(focus);
        FOG_UNIFORM.value.isoNear = d - 4;
        FOG_UNIFORM.value.isoFar = d + 18;
      }
      _half.set(ISO_HALF_X, CASTER_TOP / 2, (ISO_AHEAD + ISO_BEHIND) / 2);
      _center.set(0, CASTER_TOP / 2, focus.z + ISO_BEHIND - _half.z);
    }
    this._focus.copy(_center);
    this.rig.fitBox(_center, _half);
  }

  reset() {
    this._focus.set(0, 0, 0);
    this.rig.update(this._focus);
  }

  dispose() {
    for (const o of [this.hemi, this.sun, this.sun.target, this.rim, this.rim.target, this.sky.mesh]) this.scene.remove(o);
    this.sun.shadow.map?.dispose();
    this.sun.dispose();
    this.rim.dispose();
    this.sky.dispose();
    this.backdrop.dispose();
    this.rain.dispose();
    this.lights.dispose();
    this.noise.dispose();
    resetFog();
    this.scene.background = null;
    this.scene.fog = null;
  }
}
